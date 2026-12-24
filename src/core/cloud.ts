import type { VolumetricLayer } from './layers';
import { PerlinNoise } from './perlin';

export const GRID = 64;
const saturate = (x: number) => Math.min(1, Math.max(0, x));
const cache = new Map<string, Uint8Array>();

// Cell centers span the cube [-1,1]^3. Raw density is independent of illumination.
export function densityGrid(l: VolumetricLayer, size = GRID) {
  const key = JSON.stringify([
    size,
    l.seed,
    l.scale,
    l.warpStrength,
    l.shape,
    l.stretch,
    l.erosion,
    l.shelfAmount,
  ]);
  const hit = cache.get(key);
  if (hit) return hit;
  const n = new PerlinNoise(l.seed);
  const data = new Uint8Array(size ** 3);
  const stretch = l.stretch ?? 2;
  for (let i = 0; i < data.length; i++) {
    const x = (((i % size) + 0.5) * 2) / size - 1;
    const y = (((Math.floor(i / size) % size) + 0.5) * 2) / size - 1;
    const z = ((Math.floor(i / size ** 2) + 0.5) * 2) / size - 1;
    const radius = Math.sqrt(x * x + y * y + z * z);
    if (radius > 0.99 || radius < 0.24) continue;
    const warp = n.fbm(x * 2, y * 2, z * 2, 3) * l.warpStrength;
    const u = x + warp * 0.18,
      v = y + warp * 0.25;
    const d = Math.hypot(u, v, z + 0.65);
    const shape =
      l.shape === 'band'
        ? Math.exp(-Math.abs(v) * stretch * 3)
        : l.shape === 'shell'
          ? Math.exp(-Math.abs(d - 0.34) * 36) * saturate((Math.hypot(u, v) - 0.22) * 12)
          : l.shape === 'pillars'
            ? saturate(1.25 - d * 1.7) * saturate((d - 0.12) * 9)
            : saturate(1.1 - d * 1.45);
    const a = u * l.scale,
      b = v * l.scale,
      c = z * l.scale;
    const f = n.fbm(a * stretch, b, c, 4);
    const ridge = 1 - Math.abs(n.noise(a * stretch * 2 + warp, b * 1.6, c * 2));
    const structure = saturate(0.54 + f * 1.4 + (ridge - 0.7) * (l.erosion ?? 0.7) - l.shelfAmount);
    data[i] = Math.round(
      255 * saturate(shape * structure) * saturate((radius - 0.24) * 10) * saturate((0.99 - radius) * 10),
    );
  }
  if (cache.size >= 4) cache.delete(cache.keys().next().value!);
  cache.set(key, data);
  return data;
}

// Cache illumination at voxel centers so additional view samples don't launch shadow marches.
export function litGrid(l: VolumetricLayer, size = GRID) {
  const density = densityGrid(l, size);
  const data = new Uint8Array(density.length * 2);
  const lights = [
    [l.lightX ?? 0.2, l.lightY ?? 0.12, l.lightZ ?? -0.6, l.keyPower ?? 1],
    [l.fillX ?? -0.35, l.fillY ?? -0.18, l.fillZ ?? -0.55, l.fillPower ?? 0],
  ]
    .filter((v) => v[3] > 0)
    .map(([x, y, z, power]) => ({ p: [x, y, z].map((v) => saturate(v * 0.5 + 0.5) * (size - 1)), power }));
  for (let i = 0; i < density.length; i++) {
    if (!density[i]) continue;
    const x = i % size,
      y = Math.floor(i / size) % size,
      z = Math.floor(i / size ** 2);
    let value = 0;
    for (const { p, power } of lights) {
      const dx = p[0] - x,
        dy = p[1] - y,
        dz = p[2] - z;
      const distance = (Math.hypot(dx, dy, dz) * 2) / size;
      let depth = 0;
      for (let step = 1; step <= 12; step++) {
        const t = step / 12;
        const idx = Math.round(x + dx * t) + size * (Math.round(y + dy * t) + size * Math.round(z + dz * t));
        depth += density[idx] / 255;
      }
      value += (power * Math.exp((-depth * distance * (l.shadow ?? 4)) / 12)) / (1 + distance * distance * 9);
    }
    data[i * 2] = density[i];
    data[i * 2 + 1] = Math.round(255 * saturate(value));
  }
  return data;
}
