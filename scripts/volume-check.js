import * as T from 'three';
import { densityGrid, litGrid } from '../src/core/cloud';
import { slices } from '../src/export/volume';
import { buildCloud } from '../src/render/cloud';
import { defaultVolumetricLayer } from '../src/core/layers';

async function decode(frames) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d', { willReadFrequently: true }),
    grid = new Uint8Array(64 ** 3);
  for (const [z, frame] of frames.entries()) {
    const img = new Image();
    img.src = 'data:image/png;base64,' + frame;
    await img.decode();
    if (img.width !== 64 || img.height !== 64) throw Error('Bad slice');
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, 64, 64).data;
    for (let i = 0; i < 4096; i++) grid[z * 4096 + (63 - (i >> 6)) * 64 + (i % 64)] = data[4 * i];
  }
  return grid;
}

function project(grid, offset) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'),
    frame = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      let sum = 0;
      for (let z = 0; z < 64; z++) {
        const u = x + Math.round(offset * (z - 32));
        if (u >= 0 && u < 64) sum += grid[z * 4096 + y * 64 + u];
      }
      const i = ((63 - y) * 64 + x) * 4;
      frame.data.fill(sum / 9, i, i + 3);
      frame.data[i + 3] = 255;
    }
  g.putImageData(frame, 0, 0);
  return c.toDataURL();
}

function compareLight(layer, grid) {
  const start = performance.now(),
    cache = litGrid(layer),
    built = performance.now();
  const light = [layer.lightX ?? 0.2, layer.lightY ?? 0.12, -0.6].map((v) => 31.5 * (1 + v));
  let worst = 0,
    total = 0,
    cached = 0;
  const indices = [];
  for (let i = 0; i < grid.length; i++) if (grid[i]) indices.push(i);
  const t = performance.now();
  for (let pass = 0; pass < 8; pass++)
    for (const i of indices) {
      const x = i % 64,
        y = (i >> 6) % 64,
        z = i >> 12;
      const dx = light[0] - x,
        dy = light[1] - y,
        dz = light[2] - z,
        d = Math.hypot(dx, dy, dz) / 32;
      let depth = 0;
      for (let j = 1; j <= 12; j++) {
        const a = j / 12;
        depth += grid[Math.round(x + a * dx) + 64 * Math.round(y + a * dy) + 4096 * Math.round(z + a * dz)];
      }
      const value = Math.exp((-depth * d * (layer.shadow ?? 4)) / (255 * 12)) / (1 + 9 * d * d);
      total += value;
      if (!pass) worst = Math.max(worst, Math.abs(value - cache[2 * i + 1] / 255));
    }
  const t2 = performance.now();
  for (let pass = 0; pass < 8; pass++) for (const i of indices) cached += cache[2 * i + 1] / 255;
  return {
    samples: indices.length * 8,
    build: built - start,
    direct: t2 - t,
    lookup: performance.now() - t2,
    worst,
    total,
    cached,
  };
}

function attenuation(layer) {
  const r = new T.WebGLRenderer(),
    scene = new T.Scene(),
    target = new T.WebGLCubeRenderTarget(16, { type: T.HalfFloatType });
  const errors = [];
  for (const density of [0, 2, 32]) {
    const cloud = buildCloud(
      r,
      { ...layer, erosion: 0, absorption: 1, density, steps: 32, previewTextureSize: 16 },
      0,
      50,
      'transmission',
      true,
    );
    scene.add(cloud.group);
    new T.CubeCamera(0.1, 100, target).update(r, scene);
    const data = new Uint16Array(16 * 16 * 4);
    r.readRenderTargetPixels(target, 0, 0, 16, 16, data, 0);
    let worst = 0;
    for (let i = 0; i < data.length; i++)
      if (i % 4 !== 3)
        worst = Math.max(
          worst,
          Math.abs(
            T.DataUtils.fromHalfFloat(data[i]) -
              Math.exp(((-0.76 * 128) / 255) * density * [0.72, 1, 1.44][i % 4]),
          ),
        );
    errors.push(worst);
    scene.remove(cloud.group);
    cloud.dispose();
  }
  target.dispose();
  r.dispose();
  return errors;
}

export async function run({ volume, layer, frames }) {
  const fixture = { ...defaultVolumetricLayer(), seed: 48372, erosion: 0, sculpted: true };
  // Only mutate the isolated fixture's grid in this test page.
  const markers = densityGrid(fixture);
  markers.fill(0);
  markers[2 + 64 * 8 + 4096 * 31] = 73;
  markers[47 + 64 * 18 + 4096 * 4] = 219;
  markers[19 + 64 * 54 + 4096 * 60] = 158;
  const png = [];
  await slices(fixture, 0, new AbortController().signal, (name, data) => {
    png.push(btoa(String.fromCharCode(...data)));
    return name;
  });
  const axis = await decode(png);
  const matched = axis.every((v, i) => v === markers[i]);
  markers.fill(128);
  const errors = attenuation(fixture);
  const real = await decode(frames),
    grid = densityGrid(layer);
  const diff = real.reduce((n, v, i) => n + Number(v !== grid[i]), 0);
  const lighting = compareLight(layer, real);
  return {
    stats: { matched, errors, diff, lighting },
    images: { front: project(real, 0), offset: project(real, 0.35) },
    pass:
      matched &&
      errors.every((e) => e < 0.001) &&
      frames.length === 64 &&
      volume.spacing === 2 / 64 &&
      JSON.stringify(volume.bounds) === '[[-1,-1,-1],[1,1,1]]' &&
      !diff &&
      lighting.total > 0 &&
      lighting.cached > 0 &&
      lighting.worst <= 0.50001 / 255,
  };
}
