import { densityGrid, litGrid } from '../core/cloud';
import type { VolumetricLayer } from '../core/layers';

// Authoring coordinates are right-handed. PNG row 0 samples the highest Y cell.
export async function slices(
  layer: VolumetricLayer,
  index: number,
  signal: AbortSignal,
  add: (file: string, bytes: Uint8Array) => string,
  size: 64 | 128 = 64,
  encode?: (data: Float32Array, height: number, width: number) => Promise<Uint8Array>,
) {
  signal.throwIfAborted();
  const grid = densityGrid(layer, size);
  await new Promise((r) => setTimeout(r, 0));
  signal.throwIfAborted();
  const field = encode ? litGrid(layer, size) : null;
  const emission: string[] = [];
  const rgb = new Float32Array(size * size * 4);
  const images: string[] = [];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const frame = ctx.createImageData(size, size);
  const totals: number[] = [];
  const projection = new Uint32Array(size * size);
  let peak = 0;
  for (let z = 0; z < size; z++) {
    signal.throwIfAborted();
    let sum = 0;
    for (let i = 0; i < size * size; i++) {
      const value = grid[z * size * size + i];
      const p = ((size - 1 - Math.floor(i / size)) * size + (i % size)) * 4;
      frame.data.fill(value, p, p + 3);
      frame.data[p + 3] = 255;
      if (field) {
        // RGB radiance per unit optical path, before view-dependent absorption.
        // EXRExporter consumes bottom-up rows, matching the source grid.
        const light = field[(z * size * size + i) * 2 + 1] / 255;
        const u = Math.min(1, Math.max(0, (light - 0.08) / 0.57));
        const mix = u * u * (3 - 2 * u);
        const strength =
          (value / 255) *
          layer.density *
          (layer.emission ?? 1) *
          (layer.hdrMultiplier ?? 1) *
          (0.015 + light * light * 4);
        const rim = layer.outerColor,
          core = layer.innerColor;
        rgb[4 * i] = (rim.r + (core.r - rim.r) * mix) * strength;
        rgb[4 * i + 1] = (rim.g + (core.g - rim.g) * mix) * strength;
        rgb[4 * i + 2] = (rim.b + (core.b - rim.b) * mix) * strength;
        rgb[4 * i + 3] = 1;
      }
      sum += value;
      peak = Math.max(peak, value);
      projection[i] += value;
    }
    ctx.putImageData(frame, 0, 0);
    if (encode)
      emission.push(
        add('emission-' + index + '-' + String(z).padStart(3, '0') + '.exr', await encode(rgb, size, size)),
      );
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
    dimensions: [size, size, size],
    bounds: [
      [-1, -1, -1],
      [1, 1, 1],
    ],
    ...(encode
      ? {
          emission,
          emissionUnits: 'linear RGB per local unit, density included, integrate with transmittance',
        }
      : {}),
    tiltDegrees: layer.tilt ?? 0,
    absorption: layer.absorption,
    rollDegrees: layer.roll ?? 0,
    spacing: 2 / size,
    densityScale: layer.density,
    sampling: 'cell centers, linear R8, no sRGB, +X right, +Y up, increasing Z slices, zero outside bounds',
    purpose: encode
      ? 'Replace gas and dust together. Use the supplied emission or relight the density, never both.'
      : 'Base density only. Replace the aligned gas and dust together. Apply lighting and directional detail in the consumer.',
  };
}
