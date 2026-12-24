// An integer-radius tent sums to one across pixel centers for any subpixel phase.
export const stellarVertex = `
in float aSize;
in vec4 aColor;
uniform float sizeScale, halo, spikes;
out vec3 flux;
out float span, radius, bright;
void main(){
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  flux = aColor.rgb;
  radius = clamp(floor(aSize * sizeScale + .5),1.,12.);
  bright = smoothstep(.7, 2.2, max(max(flux.r,flux.g),flux.b));
  span = 2.*radius+2.;
  if(bright>0. && halo+spikes>0.) span=max(span,20.);
  gl_PointSize=span;
}`;
export const stellarFragment = `
in vec3 flux;
in float span, radius, bright;
uniform float halo, spikes;
out vec4 fragColor;
void main(){
  vec2 p=abs(gl_PointCoord-.5)*span;
  vec2 k=max(vec2(0.),1.-p/radius)/radius;
  float d=length(p);
  float glow=halo*.08*exp(-d*.62);
  float ray=spikes*.16*exp(-min(p.x,p.y)*5.-d*.32)*bright;
  float profile=k.x*k.y+bright*(glow+ray)*(1.-smoothstep(6.,9.,d));
  fragColor=vec4(flux*profile,profile);
}`;
