import * as T from 'three';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';

export function run({ maps, shader }) {
  const r = new T.WebGLRenderer({ preserveDrawingBuffer: true });
  const textures = maps.map((file) => {
    const bytes = Uint8Array.from(atob(file), (c) => c.charCodeAt(0));
    const { data, width, height } = new EXRLoader().setDataType(T.FloatType).parse(bytes.buffer);
    const t = new T.DataTexture(data, width, height, T.RGBAFormat, T.FloatType);
    t.flipY = true;
    t.wrapS = T.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  });
  const w = 1024,
    h = 512;
  r.setSize(w, h);
  const m = new T.ShaderMaterial({
    uniforms: { a: { value: textures[0] }, b: { value: textures[1] } },
    glslVersion: T.GLSL3,
    vertexShader: 'out vec2 coord;void main(){coord=uv;gl_Position=vec4(position,1.);}',
    fragmentShader:
      shader +
      `
      uniform sampler2D a,b;
      in vec2 coord;
      out vec4 color;
      void main(){
        float lon=(coord.x-.5)*6.28318530718, lat=(coord.y-.5)*3.14159265359;
        vec3 ray=vec3(sin(lon)*cos(lat),sin(lat),-cos(lon)*cos(lat));
        vec3 rgb=sampleDayCycle(a,b,ray,17.75,vec2(17.5,18.));
        color=vec4(sqrt(max(rgb,vec3(0.))),1.);
      }`,
  });
  const scene = new T.Scene(),
    geo = new T.PlaneGeometry(2, 2);
  scene.add(new T.Mesh(geo, m));
  r.render(scene, new T.Camera());
  const gl = r.getContext(),
    pixels = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  const [a, b] = textures.map((t) => t.image.data);
  let worst = 0,
    mean = 0;
  for (let i = 0; i < pixels.length; i++)
    if (i % 4 !== 3) {
      const d = Math.abs(Math.min(255, Math.round(Math.sqrt((a[i] + b[i]) * 0.5) * 255)) - pixels[i]);
      mean += d;
      worst = Math.max(worst, d);
    }
  mean /= w * h * 3;
  const images = { sunsetBlend: r.domElement.toDataURL() };
  textures.forEach((t) => t.dispose());
  geo.dispose();
  m.dispose();
  r.dispose();
  return { images, stats: { mean, worst }, pass: mean < 0.05 && worst <= 2 };
}
