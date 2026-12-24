import * as T from 'three';
import { stellarVertex, stellarFragment } from '../src/render/stellar';
import { generatePoints } from '../src/core/points';
import { defaultPointsLayer } from '../src/core/layers';

export function run() {
  const l = {
    ...defaultPointsLayer(),
    stellar: true,
    colorMode: 'blackbody',
    numPoints: 64,
    magnitudePower: 3,
    seed: 78,
    hdrMultiplier: 3,
  };
  const { colors } = generatePoints(l);
  const r = new T.WebGLRenderer();
  const n = 256,
    camera = new T.PerspectiveCamera(90, 1, 0.1, 10),
    scene = new T.Scene();
  const g = new T.BufferGeometry(),
    coords = [];
  for (let i = 0; i < 64; i++) coords.push(((i % 8) + 0.5) / 4 - 1, (Math.floor(i / 8) + 0.5) / 4 - 1, -1);
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
  g.setAttribute('aColor', new T.Float32BufferAttribute(colors, 4));
  g.setAttribute('aSize', new T.Float32BufferAttribute(new Float32Array(64).fill(1), 1));
  const m = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: stellarVertex,
    fragmentShader: stellarFragment,
    uniforms: { halo: { value: 0 }, spikes: { value: 0 }, sizeScale: { value: 1 } },
  });
  scene.add(new T.Points(g, m));
  const rt = new T.WebGLRenderTarget(n, n, { type: T.HalfFloatType });
  r.setRenderTarget(rt);
  const buf = new Uint16Array(n * n * 4);
  let worst = 0,
    drift = 0,
    lo = Infinity,
    hi = 0;
  const sums = [];
  for (let frame = 0; frame <= 24; frame++) {
    camera.rotation.y = (frame - 12) * 0.001;
    r.render(scene, camera);
    r.readRenderTargetPixels(rt, 0, 0, n, n, buf);
    const values = new Float64Array(64);
    for (let i = 0; i < n * n; i++) {
      const j = Math.floor(i / n / 32) * 8 + Math.floor((i % n) / 32);
      for (let c = 0; c < 3; c++) values[j] += T.DataUtils.fromHalfFloat(buf[i * 4 + c]);
    }
    let total = 0;
    values.forEach((value, i) => {
      const intrinsic = colors[4 * i] + colors[4 * i + 1] + colors[4 * i + 2];
      worst = Math.max(worst, Math.abs(value - intrinsic) / Math.max(0.001, intrinsic));
      lo = Math.min(lo, intrinsic);
      hi = Math.max(hi, intrinsic);
      total += value;
    });
    sums.push(total);
    drift = Math.max(drift, Math.abs(total / sums[0] - 1));
  }
  rt.dispose();
  g.dispose();
  m.dispose();
  r.dispose();
  return { stats: { worst, drift, lo, hi }, pass: hi > lo * 10 && worst < 0.005 && drift < 0.001 };
}
