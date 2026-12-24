import { densityGrid, GRID } from '../core/cloud';
import type { VolumetricLayer } from '../core/layers';

// Authoring coordinates are right-handed. PNG row 0 samples the highest Y cell.
export async function slices(
  layer: VolumetricLayer,
  index: number,
  signal: AbortSignal,
  add: (file: string, bytes: Uint8Array) => string,
) {
  const grid = densityGrid(layer);
  const images: string[] = [];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = GRID;
  const ctx = canvas.getContext('2d')!;
  const frame = ctx.createImageData(GRID, GRID);
  const totals: number[] = [];
  const projection = new Uint32Array(GRID * GRID);
  let peak = 0;
  for (let z = 0; z < GRID; z++) {
    signal.throwIfAborted();
    let sum = 0;
    for (let i = 0; i < GRID * GRID; i++) {
      const value = grid[z * GRID * GRID + i];
      const p = ((GRID - 1 - Math.floor(i / GRID)) * GRID + (i % GRID)) * 4;
      frame.data.fill(value, p, p + 3);
      frame.data[p + 3] = 255;
      sum += value;
      peak = Math.max(peak, value);
      projection[i] += value;
    }
    ctx.putImageData(frame, 0, 0);
    // 64² thumbnails fit synchronously. Yield per block instead of waiting a frame per slice.
    const png = Uint8Array.from(atob(canvas.toDataURL().split(',')[1]), (c) => c.charCodeAt(0));
    if (z % 8 === 7) await new Promise((r) => setTimeout(r, 0));
    images.push(add('volume-' + index + '-' + String(z).padStart(3, '0') + '.png', png));
    totals.push(sum);
  }
  return {
    layer: index,
    images,
    totals,
    peak,
    projection: Array.from(projection),
    dimensions: [GRID, GRID, GRID],
    bounds: [
      [-1, -1, -1],
      [1, 1, 1],
    ],
    rollDegrees: layer.roll ?? 0,
    spacing: 2 / GRID,
    densityScale: layer.density,
    sampling: 'cell centers, linear R8, no sRGB, +X right, +Y up, increasing Z slices, zero outside bounds',
    purpose:
      'Base density only. Replace the aligned gas and dust together. Apply lighting and directional detail in the consumer.',
  };
}
