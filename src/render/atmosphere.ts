import * as T from 'three';
import { sun } from '../core/atmosphere';
import type { NoiseLayer } from '../core/layers';
import { applyBlend } from './blend';
import { SKY_VERT } from './noiseGlsl';

// Analytic sky with a curved weather shell. All noise uses world coordinates,
// including the terrain silhouettes and water reflection at the panorama wrap.
const fragment = `
in vec3 vDir;
out vec4 result;
uniform vec3 solar,zenith,horizon,sunset,ground;
uniform float haze,cover,seed,terrain,disk,power,gain;
uniform bool ocean;
float hash(vec3 p){
  p=fract(p*.1031);
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float noise3(vec3 p){
  vec3 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  vec3 e=vec3(0.,1.,0.);
  vec4 a=mix(vec4(hash(i),hash(i+e.yxx),hash(i+e.xyx),hash(i+e.yyx)),
             vec4(hash(i+e.xxy),hash(i+e.yxy),hash(i+e.xyy),hash(i+1.)),f.z);
  return mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y);
}
float fbm(vec3 p){
  float w=.51, v=0.;
  for(int i=0;i<6;i++){
    v+=w*noise3(p);
    p=p.yzx*2.07+vec3(3.4,1.8,7.2);
    w*=.5;
  }
  return v;
}
void main(){
  vec3 d=normalize(vDir);
  float y=max(0.,d.y), h=solar.y;
  float day=smoothstep(-.14,.32,h), twilight=exp(-abs(h+.015)*7.);
  float mu=max(0.,dot(d,solar));
  float path=exp(-y*(4.8-1.5*haze));
  vec3 night=vec3(.002,.004,.015)*(1.+path*3.);
  vec3 warm=mix(sunset,vec3(1.,.96,.86),smoothstep(.015,.45,h));
  vec3 base=mix(zenith,horizon,path)*(.72+.3*mu*mu);
  vec3 sky=mix(night,base,day);
  sky+=twilight*mix(vec3(.035,.026,.105),sunset*(.24+2.1*pow(mu,6.)),exp(-y*5.));
  float daylight=smoothstep(-.08,.065,h);
  sky+=warm*daylight*(.14*haze*pow(mu,8.)+.5*pow(mu,110.)+1.9*pow(mu,1500.));
  // Aerial haze scatters daylight, but the ridges occlude sky features.
  vec3 fog=sky;
  float angle=length(d-solar);
  float aa=max(fwidth(angle)*.5,.0002);
  sky+=disk*warm*daylight*32.*(1.-smoothstep(.009-aa,.009+aa,angle));
  vec3 p=d*(3.6/(sqrt(y*y+.048)+y))+vec3(seed,0.,2.);
  float cloud=fbm(p);
  float threshold=.82-.59*cover;
  float alpha=smoothstep(threshold-.09,threshold+.11,cloud)*smoothstep(.0,.08,cover)*smoothstep(.005,.14,y);
  float shadow=fbm(p+solar*.31);
  float edge=clamp(.55+3.5*(cloud-shadow)-1.6*(cloud-threshold),0.,1.);
  vec3 diffuse=mix(night*1.35,zenith*.29+horizon*.16,day);
  vec3 lit=diffuse+warm*(.12+day*2.1+twilight*.74)*(.2+.8*edge)*smoothstep(-.12,.04,h);
  lit+=warm*daylight*pow(mu,14.)*2.*(1.-alpha);
  // A fixed celestial field fades behind the same cloud mask at twilight.
  vec3 grid=d*95.+seed;
  float magnitude=hash(floor(grid));
  vec3 cell=floor(grid);
  vec3 offset=fract(grid)-.25-.5*vec3(hash(cell+17.),hash(cell+41.),hash(cell+81.));
  float star=exp(-115.*dot(offset,offset));
  sky+=vec3(.76,.85,1.)*star*pow(magnitude,9.)*smoothstep(.05,.31,y)*(1.-smoothstep(-.28,-.07,h));
  sky=mix(sky,lit,alpha);
  vec2 bearing=d.xz/max(.0001,length(d.xz));
  vec3 ridge=vec3(bearing*6.,seed);
  vec3 land=ground*(.009+day*.45+twilight*.075);
  for(int j=0;j<3;j++){
    float i=float(j);
    float line=terrain*(.28-i*.055)*max(0.,fbm(ridge+17.*i)-.29)-.012*i;
    float fade=max(.0003,fwidth(d.y-line)*.55);
    sky=mix(sky,mix(land,fog,.48-.18*i),1.-smoothstep(line-fade,line+fade,d.y));
  }
  if(d.y<0.){
    float grazing=exp(d.y*7.);
    vec2 uv=d.xz/(.032-d.y);
    float ripple=mix(.5,fbm(vec3(uv*vec2(9.,48.),seed)),smoothstep(.0,.095,-d.y));
    float dunes=fbm(vec3(uv*.72,seed));
    float wave=sin(uv.x*4.+uv.y*9.+dunes*12.);
    float sand=.66+.48*dunes+.29*wave+.13*ripple;
    float shine=pow(max(0.,dot(reflect(d,vec3(0.,1.,0.)),solar)),120.);
    vec3 water=mix(land*.48,fog*.42,grazing)*(.63+.6*ripple)+warm*daylight*shine*pow(ripple,5.)*15.;
    sky=ocean?water:land*mix(1.,sand,smoothstep(.01,.19,-d.y))+fog*.13*grazing;
  }
  result=vec4(pow(max(sky,vec3(0.)),vec3(power))*gain,1.);
}`;

export function buildAtmosphere(l: NoiseLayer, index: number, radius: number) {
  const [zenith, horizon, sunset, ground] =
    l.atmosphere === 'ochre'
      ? [
          [0.48, 0.14, 0.052],
          [1.48, 0.81, 0.43],
          [0.35, 0.62, 1.2],
          [0.52, 0.14, 0.058],
        ]
      : l.atmosphere === 'methane'
        ? [
            [0.012, 0.092, 0.21],
            [0.24, 1.08, 1.03],
            [0.28, 0.94, 0.81],
            [0.035, 0.17, 0.2],
          ]
        : [
            [0.036, 0.17, 0.61],
            [1.05, 1.45, 1.88],
            [1.5, 0.32, 0.065],
            [0.04, 0.105, 0.18],
          ];
  const uniforms = Object.fromEntries(
    Object.entries({
      zenith,
      horizon,
      sunset,
      ground,
      solar: sun(l.hour ?? 10, l.heading).direction,
      cover: l.clouds ?? 0.48,
      seed: (l.seed % 997) * 0.137,
      haze: l.haze ?? 0.65,
      terrain: l.terrain ?? 1,
      disk: l.sunDisk === false ? 0 : 1,
      ocean: l.atmosphere !== 'ochre',
      power: l.hdrPower ?? 1,
      gain: l.hdrMultiplier ?? 1,
    }).map(([k, value]) => [k, { value }]),
  );
  const material = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: SKY_VERT,
    fragmentShader: fragment,
    side: T.BackSide,
    uniforms,
  });
  applyBlend(material, l.sourceBlendFactor, l.destBlendFactor);
  const mesh = new T.Mesh(new T.BoxGeometry(radius * 2, radius * 2, radius * 2), material);
  mesh.renderOrder = index;
  const group = new T.Group();
  group.add(mesh);
  return {
    group,
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
