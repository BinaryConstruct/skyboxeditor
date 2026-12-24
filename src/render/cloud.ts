import { direction, cone } from '../core/composition';
import { MsvcRng } from '../core/rng';
import * as T from 'three';
import type { VolumetricLayer } from '../core/layers';
import { GRID, litGrid } from '../core/cloud';
import { SKY_VERT, SKY_FRAG } from './noiseGlsl';
import { applyBlend } from './blend';

const march = `
precision highp sampler3D;
uniform sampler3D field,grain;
uniform float erosion,roll,tilt;
uniform vec3 quiet;
uniform vec2 limits;
vec3 turbulence(vec3 p){
  vec3 q=p*.14;
  vec3 offset=vec3(0.);
  float amplitude=.12;
  for(int i=0;i<6;i++){
    vec3 n=texture(grain,q+offset*.3).rgb-.5;
    offset+=amplitude*n;
    q=q.yzx*2.03;
    amplitude*=.55;
  }
  return offset;
}
uniform vec3 rim,core;
uniform float density,absorption,power;
uniform int steps;
uniform bool dust;
in vec3 vDir;
out vec4 fragColor;
void main(){
  vec3 ray=normalize(vDir);
  float weight=limits.y>limits.x?1.-.98*smoothstep(limits.x,limits.y,dot(ray,quiet)):1.;
  ray.xy=mat2(cos(roll),-sin(roll),sin(roll),cos(roll))*ray.xy;
  ray.yz=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*ray.yz;
  vec3 delta=turbulence(ray)*erosion;
  ray=normalize(ray+delta);
  float lace=texture(grain,ray*.65+delta).r*.5+texture(grain,ray*2.8).g*.18;
  vec3 light=vec3(0.),through=vec3(1.);
  float dt=.76/float(steps);
  for(int i=0;i<steps;i++){
    vec3 p=ray*(.24+(float(i)+.5)*dt);
    vec2 cell=texture(field,.5+.5*p).rg;
    if(cell.x<.001) continue;
    float column=max(0.,cell.x*(1.+(lace-.35)*erosion*2.)-.035*erosion)*density*dt*weight;
    vec3 tau=column*absorption*vec3(.72,1.,1.44);
    vec3 t=exp(-tau);
    if(!dust){
      vec3 emit=mix(rim,core,smoothstep(.08,.65,cell.y));
      vec3 integral=mix(vec3(column),(1.-t)*column/max(tau,vec3(.00001)),step(.0001,tau));
      light+=through*emit*integral*(.015+cell.y*cell.y*4.)*power;
    }
    through*=t;
    if(through.r<.001) break;
  }
  fragColor=vec4(dust?through:light,1.);
}`;

export function buildCloud(
  renderer: T.WebGLRenderer,
  l: VolumetricLayer,
  index: number,
  radius: number,
  pass: 'both' | 'emission' | 'transmission' = 'both',
  final = false,
) {
  const field = new T.Data3DTexture(litGrid(l), GRID, GRID, GRID);
  field.format = T.RGFormat;
  field.minFilter = field.magFilter = T.LinearFilter;
  field.needsUpdate = true;
  const rng = new MsvcRng(l.seed + 131);
  const grain = new T.Data3DTexture(
    Uint8Array.from({ length: 32 ** 3 * 4 }, () => rng.unit() * 255),
    32,
    32,
    32,
  );
  grain.wrapS = grain.wrapT = grain.wrapR = T.RepeatWrapping;
  grain.minFilter = grain.magFilter = T.LinearFilter;
  grain.needsUpdate = true;
  const group = new T.Group();
  const scene = new T.Scene();
  const geo = new T.BoxGeometry(2, 2, 2);
  const color = (c: typeof l.innerColor) => new T.Vector3(c.r, c.g, c.b);
  const shader = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: SKY_VERT,
    fragmentShader: march,
    side: T.BackSide,
    uniforms: {
      tilt: { value: ((l.tilt ?? 0) * Math.PI) / 180 },
      roll: { value: ((l.roll ?? 0) * Math.PI) / 180 },
      quiet: { value: new T.Vector3(...direction(l)) },
      limits: { value: new T.Vector2(...cone(l)) },
      grain: { value: grain },
      erosion: { value: l.erosion ?? 0.7 },
      field: { value: field },
      steps: { value: Math.max(8, Math.min(final ? 96 : 32, l.steps)) },
      density: { value: l.density },
      absorption: { value: l.absorption },
      power: { value: (l.emission ?? 1) * (l.hdrMultiplier ?? 1) },
      rim: { value: color(l.outerColor) },
      core: { value: color(l.innerColor) },
      dust: { value: false },
    },
  });
  scene.add(new T.Mesh(geo, shader));
  const resources: { dispose(): void }[] = [geo];
  const dispose = () => resources.forEach((r) => r.dispose());
  try {
    for (const dust of [true, false]) {
      if (dust ? pass === 'emission' : pass === 'transmission') continue;
      const size = Math.max(8, Math.min(final ? 2048 : 512, l.previewTextureSize));
      const cube = new T.WebGLCubeRenderTarget(size, { type: T.HalfFloatType, depthBuffer: false });
      resources.push(cube);
      shader.uniforms.dust.value = dust;
      new T.CubeCamera(0.1, 4, cube).update(renderer, scene);
      const m = new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: T.BackSide,
        uniforms: { cubeMap: { value: cube.texture } },
      });
      resources.push(m);
      applyBlend(m, dust && pass === 'both' ? 'zero' : 'one', dust && pass === 'both' ? 'src_colour' : 'one');
      const mesh = new T.Mesh(geo, m);
      mesh.scale.setScalar(radius);
      mesh.renderOrder = index + (dust ? 0 : 0.001);
      group.add(mesh);
    }
    return { group, dispose };
  } catch (e) {
    dispose();
    throw e;
  } finally {
    grain.dispose();
    field.dispose();
    shader.dispose();
  }
}
