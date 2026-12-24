import * as T from 'three';
import { Display, displayCube } from '../src/render/display';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { encodeRadianceHdr, halfBufferToFloat } from '../src/export/hdr';
import { floatToPngBlob } from '../src/export/exporter';

import { stellarVertex, stellarFragment } from '../src/render/stellar';
const n = 256;

function zoomHalo(r, view) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(10, 1, 0.1, 10);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([0, 0, -1], 3));
  g.setAttribute('aColor', new T.Float32BufferAttribute([64, 64, 64, 1], 4));
  g.setAttribute('aSize', new T.Float32BufferAttribute([1], 1));
  const m = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: stellarVertex,
    fragmentShader: stellarFragment,
    uniforms: { halo: { value: 0 }, spikes: { value: 0 }, sizeScale: { value: 1 } },
  });
  scene.add(new T.Points(g, m));
  view.draw(r, scene, camera, { bloom: 1 });
  const gl = r.getContext(),
    pixels = new Uint8Array(n * n * 4);
  gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  let radius = 0;
  for (let i = 0; i < n * n; i++)
    if (pixels[4 * i] > 10)
      radius = Math.max(
        radius,
        Math.max(Math.abs((i % n) + 0.5 - n / 2), Math.abs(Math.floor(i / n) + 0.5 - n / 2)),
      );
  // A star two pixels beyond the viewport must still cast light on the border.
  g.attributes.position.setX(0, Math.tan(Math.PI / 36) * (1 + 4 / n));
  g.attributes.position.needsUpdate = true;
  view.draw(r, scene, camera, { bloom: 1 });
  gl.readPixels(n - 1, 0, 1, n, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  const border = pixels.slice(0, 4 * n).some((v, i) => i % 4 === 0 && v > 10);
  if (!border) throw Error('Clipped off-screen halo');
  g.dispose();
  m.dispose();
  return radius;
}
async function png(pixels) {
  const image = await createImageBitmap(await floatToPngBlob(pixels, n, n));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  image.close();
  return { bytes: ctx.getImageData(0, 0, n, n).data, url: canvas.toDataURL() };
}
export async function run() {
  const levels = [0, 0.00001, 0.002, 0.18, 1, 4, 16, 128];
  const rgba = new Float32Array(levels.flatMap((v) => [v, 0.25 * v, 0, 1]));
  const hdr = new HDRLoader()
    .setDataType(T.FloatType)
    .parse(await encodeRadianceHdr(rgba, 8, 1).arrayBuffer());
  const hdrError = Math.max(...levels.map((v, i) => Math.abs(hdr.data[4 * i] - v) / Math.max(v, 0.00001)));
  const r = new T.WebGLRenderer({ alpha: false, preserveDrawingBuffer: true });
  r.outputColorSpace = T.LinearSRGBColorSpace;
  r.setSize(n, n);
  const gl = r.getContext();
  const scene = new T.Scene();
  // Symmetric analytic highlights straddle all 12 edges and all 8 corners.
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader:
      'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 v;
 void main(){
 vec3 p=normalize(v),d=abs(p);
 float edge=max(max(d.x+d.y,d.x+d.z),d.y+d.z)*.70710678;
 float corner=dot(d,vec3(.577350269));
 float peak=exp(-max(0.,1.-max(edge,corner))*2600.);
 float center=exp(-max(0.,1.-dot(p,normalize(vec3(.48,-.2,-1.))))*1200.);
 gl_FragColor=vec4(vec3(.0005+abs(p.x)*.002,.0001,.0003)+vec3(6.,1.,.05)*peak+vec3(.1,1.,8.)*center,1.);
 }`,
  });
  const mesh = new T.Mesh(new T.BoxGeometry(2, 2, 2), mat);
  scene.add(mesh);
  const raw = new T.WebGLCubeRenderTarget(n, { type: T.HalfFloatType });
  const cam = new T.CubeCamera(0.1, 10, raw);
  cam.update(r, scene);
  const view = new Display();
  const stats = {},
    images = {};
  let original,
    changed = 0;
  for (const bloom of [0, 1]) {
    const settings = { exposure: 0, bloom, warmth: 0 };
    const graded = displayCube(r, raw, settings);
    const faces = [];
    let peak = 0,
      mean = 0,
      inner = 0,
      differ = 0;
    for (let i = 0; i < 6; i++) {
      const buf = new Uint16Array(n * n * 4);
      r.readRenderTargetPixels(graded, 0, 0, n, n, buf, i);
      const { bytes, url } = await png(halfBufferToFloat(buf));
      faces.push(bytes);
      if (!bloom && i === 5) original = bytes;
      if (bloom && i === 5) changed = bytes.filter((v, j) => v > original[j] + 3).length;
      const camera = cam.children[i];
      view.draw(r, scene, camera, settings);
      const preview = new Uint8Array(n * n * 4);
      gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, preview);
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++)
          for (let k = 0; k < 3; k++) {
            const delta = Math.abs(bytes[(y * n + x) * 4 + k] - preview[((n - y - 1) * n + x) * 4 + k]);
            mean += delta;
            peak = Math.max(peak, delta);
            if (delta > 1) differ++;
            if (Math.min(x, y, n - x - 1, n - y - 1) > 16) inner = Math.max(inner, delta);
          }
      if (i === 5 && bloom) {
        images.face = url;
        images.preview = r.domElement.toDataURL();
      }
    }
    // Group pixel centers mirrored across a boundary by their shared integer ray.
    const edges = new Map(),
      corners = new Map();
    for (let f = 0; f < 6; f++)
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const a = x === 0 || x === n - 1,
            b = y === 0 || y === n - 1;
          if (!a && !b) continue;
          const v = new T.Vector3(
            (2 * x + 1 - n) / (a ? n - 1 : n),
            (n - 2 * y - 1) / (b ? n - 1 : n),
            0,
          ).unproject(cam.children[f]);
          const key = v
            .multiplyScalar(n / Math.max(...v.toArray().map(Math.abs)))
            .toArray()
            .map(Math.round)
            .join(',');
          const map = a && b ? corners : edges;
          if (!map.has(key)) map.set(key, []);
          map.get(key).push(faces[f].slice(4 * (y * n + x), 4 * (y * n + x) + 3));
        }
    function measure(map, count) {
      let worst = 0;
      for (const group of map.values()) {
        if (group.length !== count) throw Error('Unmatched boundary');
        for (let c = 0; c < 3; c++) {
          const vals = group.map((p) => p[c]);
          worst = Math.max(worst, Math.max(...vals) - Math.min(...vals));
        }
      }
      return { samples: map.size, worst };
    }
    stats[bloom] = {
      edges: measure(edges, 2),
      corners: measure(corners, 3),
      peak,
      inner,
      mean: mean / (18 * n * n),
      differ,
    };
    graded.dispose();
  }
  const radius = zoomHalo(r, view);
  view.dispose();
  raw.dispose();
  mesh.geometry.dispose();
  mat.dispose();
  r.dispose();
  return {
    stats: { ...stats, changed, radius, hdrError },
    images,
    pass:
      hdrError < 0.01 &&
      radius > 1 &&
      radius <= 5.5 &&
      changed > 100 &&
      Object.values(stats).every((v) => v.edges.worst <= 2 && v.corners.worst <= 2 && v.peak <= 1),
  };
}
