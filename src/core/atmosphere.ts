import type { Layer, NoiseLayer } from './layers';

export const hours = [0, 4, 5.5, 6, 6.5, 8, 10, 12, 14, 16, 17.5, 18, 18.5, 20];
export function isSky(l: Layer): l is NoiseLayer {
  return l.type === 'noise' && !!l.atmosphere && l.atmosphere !== 'off';
}

// Unit direction toward the sun. The local day is 24 hours with a 55° culmination.
export function sun(hour: number, heading = 0) {
  const a = ((hour - 12) * Math.PI) / 12,
    b = (heading * Math.PI) / 180;
  const x = -Math.sin(a),
    z = -Math.cos(a) * Math.cos((55 * Math.PI) / 180);
  const direction = [
    x * Math.cos(b) - z * Math.sin(b),
    Math.cos(a) * Math.sin((55 * Math.PI) / 180),
    z * Math.cos(b) + x * Math.sin(b),
  ];
  const t = Math.min(1, Math.max(0, (direction[1] + 0.005) / 0.12));
  return { direction, relativeIntensity: t * t * (3 - 2 * t) };
}

// Ready to include in a shader after the engine supplies the two frame textures.
export const cycleShader = `// Right-handed Y-up unit view ray. Bind linear textures with repeat U and clamp V.
// Select the surrounding frame hours in environment.json. Use hour 24 for the
// final interval's second endpoint, with the hour 0 texture and sun direction.
vec3 sampleDayCycle(sampler2D a, sampler2D b, vec3 ray, float hour, vec2 interval) {
  float longitude=dot(ray.xz,ray.xz)>1e-12?atan(ray.x,-ray.z):0.;
  vec2 uv=vec2(.5+longitude/6.28318530718,.5-asin(clamp(ray.y,-1.,1.))/3.14159265359);
  float t=clamp((hour-interval.x)/(interval.y-interval.x),0.,1.);
  return mix(texture(a,uv).rgb,texture(b,uv).rgb,t);
}
// Use the negative of this vector for the direction of incoming light.
vec3 directionToSun(float hour, float headingDegrees) {
  float a=(hour-12.)*3.14159265359/12., b=radians(headingDegrees);
  float x=-sin(a), z=-cos(a)*cos(radians(55.));
  return vec3(x*cos(b)-z*sin(b),cos(a)*sin(radians(55.)),z*cos(b)+x*sin(b));
}
`;
