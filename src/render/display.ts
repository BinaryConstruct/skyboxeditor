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
      pitch: { value: new T.Vector2() },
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
      void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader: `
      #include <tonemapping_pars_fragment>
      uniform float gain, bloom, warmth;
      uniform vec2 pitch;
      ${
        cube
          ? `
        varying vec3 ray;
        uniform samplerCube source;
        vec3 sampleAt(vec2 offset) {
          vec3 n=normalize(ray);
          vec3 u=normalize(cross(abs(n.y)>.99?vec3(1,0,0):vec3(0,1,0),n));
          return textureCube(source,n+pitch.x*(offset.x*u+offset.y*cross(n,u))).rgb;
        }`
          : `
        varying vec2 coord;
        uniform sampler2D source;
        vec3 sampleAt(vec2 offset){return texture2D(source,coord+offset*pitch).rgb;}`
      }
      void main(){
        vec3 c=sampleAt(vec2(0.));
        if(bloom>0.) {
          vec3 glow=vec3(0.);
          for(int i=0;i<16;i++){
            float a=float(i)*2.39996;
            vec2 p=vec2(cos(a),sin(a))*exp2(float(i)*.19);
            glow+=max(vec3(0.),sampleAt(p)-.35);
          }
          c+=bloom*glow/16.;
        }
        c*=gain*vec3(1.+warmth,1.,1.-warmth);
        gl_FragColor=sRGBTransferOETF(vec4(AgXToneMapping(max(c,vec3(0.))),1.));
      }`,
  });
}

function configure(m: T.ShaderMaterial, layer: Layer, texture: T.Texture, x: number, y: number) {
  m.uniforms.source.value = texture;
  m.uniforms.gain.value = 2 ** T.MathUtils.clamp(layer.exposure ?? 0, -12, 12);
  m.uniforms.warmth.value = T.MathUtils.clamp(layer.warmth ?? 0, -1, 1);
  m.uniforms.bloom.value = layer.bloom ?? 0;
  m.uniforms.pitch.value.set(x, y);
}

export class Display {
  private target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false });
  private screen = new T.Mesh(new T.PlaneGeometry(2, 2), material(false));
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private scene = new T.Scene();
  constructor() {
    this.scene.add(this.screen);
  }
  draw(r: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, settings: Layer) {
    const { width, height } = r.domElement;
    this.target.setSize(width, height);
    r.setRenderTarget(this.target);
    try {
      r.render(scene, camera);
    } finally {
      r.setRenderTarget(null);
    }
    configure(this.screen.material, settings, this.target.texture, 1 / width, 1 / height);
    r.render(this.scene, this.camera);
  }
  dispose() {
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
  configure(mesh.material, settings, raw.texture, 2 / size, 2 / size);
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
