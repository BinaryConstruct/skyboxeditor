import * as T from 'three';
import type { Layer } from '../core/layers';

// Same transfer function for the live framebuffer and the export cube.
function material(cube: boolean) {
  return new T.ShaderMaterial({
    uniforms: {
      source: { value: null },
      gain: { value: 1 },
      bloom: { value: 0 },
      warmth: { value: 0 },
      pitch: { value: 0 },
      sky: { value: null },
      toWorld: { value: new T.Matrix4() },
      toClip: { value: new T.Matrix4() },
      zoomed: { value: false },
      crop: { value: new T.Vector2(1, 1) },
      toneMappingExposure: { value: 1 },
    },
    side: T.DoubleSide,
    depthTest: false,
    depthWrite: false,
    vertexShader: cube
      ? `
      varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `
      : `
      varying vec2 coord;
      varying vec3 ray;
      uniform mat4 toWorld;
      uniform vec2 crop;
      void main(){coord=.5+(uv-.5)*crop;gl_Position=vec4(position.xy,0.,1.);ray=(toWorld*gl_Position).xyz;}
    `,
    fragmentShader: `
      #include <tonemapping_pars_fragment>
      uniform float gain, bloom, warmth;
      uniform float pitch;
      uniform samplerCube sky;
      varying vec3 ray;
      ${cube ? '' : 'varying vec2 coord; uniform sampler2D source; uniform mat4 toClip; uniform bool zoomed;'}
      vec3 bright(vec3 p) {
        ${
          cube
            ? ''
            : `if(zoomed){
          vec4 q=toClip*vec4(p,0.);
          vec2 uv=.5+.5*q.xy/q.w;
          if(any(greaterThan(abs(uv-.5),vec2(.5)))) return vec3(0.);
          return max(vec3(0.),texture2D(source,uv).rgb-.35);
        }`
        }
        return max(vec3(0.),textureCube(sky,p).rgb-.35);
      }
      // A permutation-symmetric stencil avoids arbitrary tangent rotations at poles
      // and treats both sides of a cube boundary identically.
      vec3 ring(vec3 n,float r){
        vec3 sum=vec3(0.);
        for(int i=0;i<4;i++){
          vec2 d=r*vec2((i%2)==0?-1.:1.,i<2?-1.:1.);
          sum+=bright(n+vec3(d,0.));
          sum+=bright(n+vec3(0.,d));
          sum+=bright(n+vec3(d.x,0.,d.y));
        }
        return sum/12.;
      }
      void main(){
        vec3 n=normalize(ray);
        vec3 c=${cube ? 'textureCube(sky,n).rgb' : 'texture2D(source,coord).rgb'};
        if(bloom>0.) c+=bloom*mix(ring(n,pitch*1.25),ring(n,pitch*3.6),.32);
        c*=gain*vec3(1.+warmth,1.,1.-warmth);
        gl_FragColor=sRGBTransferOETF(vec4(AgXToneMapping(max(c,vec3(0.))),1.));
      }`,
  });
}

function configure(m: T.ShaderMaterial, layer: Layer, sky: T.WebGLCubeRenderTarget | null) {
  m.uniforms.sky.value = sky?.texture ?? null;
  m.uniforms.gain.value = 2 ** T.MathUtils.clamp(layer.exposure ?? 0, -12, 12);
  m.uniforms.warmth.value = T.MathUtils.clamp(layer.warmth ?? 0, -1, 1);
  m.uniforms.bloom.value = layer.bloom ?? 0;
  m.uniforms.pitch.value = sky ? 2 / sky.width : 0;
}

export class Display {
  private target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false });
  private sky: T.WebGLCubeRenderTarget | null = null;
  private key = '';
  private screen = new T.Mesh(new T.PlaneGeometry(2, 2), material(false));
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private scene = new T.Scene();
  constructor() {
    this.scene.add(this.screen);
  }
  draw(r: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, settings: Layer) {
    const { width, height } = r.domElement;
    const resolution = Math.max(16, Math.round(height * Math.abs(camera.projectionMatrix.elements[5])));
    const bloom = (settings.bloom ?? 0) > 0;
    // Preserve pixel scale and render past the visible border so off-screen
    // sources still illuminate the outermost filter taps at high magnification.
    const pad =
      bloom && resolution > 1024
        ? Math.min(64, Math.ceil(14 + 6 * ((width ** 2 + height ** 2) / resolution ** 2)))
        : 0;
    this.target.setSize(width + 2 * pad, height + 2 * pad);
    const crop = this.screen.material.uniforms.crop.value.set(
      width / this.target.width,
      height / this.target.height,
    );
    let capture = camera;
    if (pad) {
      camera.updateMatrixWorld();
      capture = camera.clone();
      camera.matrixWorld.decompose(capture.position, capture.quaternion, capture.scale);
      capture.projectionMatrix.premultiply(new T.Matrix4().makeScale(crop.x, crop.y, 1));
      capture.projectionMatrixInverse.copy(capture.projectionMatrix).invert();
    }
    r.setRenderTarget(this.target);
    try {
      r.render(scene, capture);
    } finally {
      r.setRenderTarget(null);
    }
    const m = this.screen.material;
    m.uniforms.source.value = this.target.texture;
    m.uniforms.zoomed.value = resolution > 1024;
    if (bloom) {
      m.uniforms.toWorld.value.extractRotation(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
      m.uniforms.toClip.value
        .copy(m.uniforms.toWorld.value)
        .invert()
        .premultiply(new T.Matrix4().makeScale(crop.x, crop.y, 1));
    }
    if (bloom && resolution <= 1024) {
      // The direct image stays at screen resolution. Reuse the surrounding
      // light field while panning. Rebuild for edits, zoom and async textures.
      const size = resolution;
      let key = '';
      scene.traverseVisible((obj) => {
        if (!(obj instanceof T.Mesh || obj instanceof T.Points || obj instanceof T.Line)) return;
        key +=
          '|' +
          obj.id +
          ',' +
          obj.matrixWorld.elements.join(',') +
          ',' +
          (obj.material.map?.id ?? 0) +
          ',' +
          (obj.material.map?.version ?? 0);
      });
      if (!this.sky || size !== this.sky.width || key !== this.key) {
        if (this.sky?.width !== size) {
          this.sky?.dispose();
          this.sky = new T.WebGLCubeRenderTarget(size, { type: T.HalfFloatType, depthBuffer: false });
        }
        new T.CubeCamera(0.01, 1000, this.sky).update(r, scene);
        this.key = key;
      }
    } else if (this.sky) {
      this.sky.dispose();
      this.sky = null;
    }
    configure(m, settings, this.sky);
    m.uniforms.pitch.value = 2 / resolution;
    r.render(this.scene, this.camera);
  }
  dispose() {
    this.sky?.dispose();
    this.target.dispose();
    this.screen.geometry.dispose();
    this.screen.material.dispose();
  }
}

export function displayCube(r: T.WebGLRenderer, raw: T.WebGLCubeRenderTarget, settings: Layer) {
  const size = raw.width;
  const target = new T.WebGLCubeRenderTarget(size, { type: T.HalfFloatType, depthBuffer: false });
  const mesh = new T.Mesh(new T.BoxGeometry(2, 2, 2), material(true));
  const scene = new T.Scene();
  scene.add(mesh);
  configure(mesh.material, settings, raw);
  try {
    new T.CubeCamera(0.1, 4, target).update(r, scene);
    return target;
  } catch (error) {
    target.dispose();
    throw error;
  } finally {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
}
