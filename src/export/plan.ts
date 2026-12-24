import type { Layer } from '../core/layers';

export type Mode = 'bake' | 'layer' | 'texture' | 'both' | 'data' | 'omit';
export function choices(l: Layer): Mode[] {
  const result: Mode[] = ['bake', 'omit'];
  if (l.type !== 'blackhole') result.push('layer');
  if (
    ['sun', 'planet', 'sprite', 'galaxy'].includes(l.type) &&
    !(l.type === 'sprite' && l.texture.toLowerCase().endsWith('.exr'))
  )
    result.push('texture', 'both');
  if (['galaxy', 'points', 'billboards'].includes(l.type)) result.push('data');
  return result;
}

export function delivery(l: Layer): Mode {
  if (l.delivery && choices(l).includes(l.delivery as Mode)) return l.delivery as Mode;
  if (l.type === 'blackhole') return 'bake';
  if (l.type === 'galaxy') return 'layer';
  if (l.type === 'sprite' && l.texture.toLowerCase().endsWith('.exr')) return 'layer';
  if (choices(l).includes('both')) return 'both';
  return l.depthGroup === 'distant' && l.type !== 'points' ? 'bake' : 'layer';
}

export interface Segment {
  mode: Mode;
  indices: number[];
}
export function plan(layers: Layer[]) {
  const ids = new Set<string>();
  const sources = layers.map((l, i) => {
    const id = l.sourceId || 'source-' + (i + 1);
    if (ids.has(id)) throw new Error('Duplicate source ID ' + id);
    ids.add(id);
    if (l.delivery && !choices(l).includes(l.delivery as Mode))
      throw new Error('Unsupported export for ' + l.name);
    return { id, mode: l.visible === false ? 'omit' : delivery(l) };
  });
  let cutoff = -1;
  layers.forEach((l, i) => {
    if (sources[i].mode === 'omit') return;
    if (l.type === 'blackhole' || ['dest_colour', 'one_minus_dest_colour'].includes(l.destBlendFactor))
      cutoff = i;
  });
  const segments: Segment[] = [];
  sources.forEach(({ mode }, i) => {
    if (mode === 'omit') return;
    if (i <= cutoff) mode = 'bake';
    const prev = segments.at(-1);
    if (mode === 'bake' && prev?.mode === 'bake') prev.indices.push(i);
    else segments.push({ mode, indices: [i] });
  });
  if (!segments.length) throw new Error('Select at least one visible source.');
  return { sources, segments, cutoff };
}

export function estimateMiB(layers: Layer[], size: number, count: number) {
  const selected = layers.filter((l) => l.visible !== false && delivery(l) !== 'omit');
  const stars = selected.reduce(
    (n, l) =>
      n +
      ('numPoints' in l
        ? l.numPoints
        : 'numStars' in l
          ? l.numStars
          : 'numBillboards' in l
            ? l.numBillboards
            : 0),
    0,
  );
  // Half-float panoramas, reference, lighting, uncompressed catalog and local artwork.
  const archive =
    (size * size * (40 + selected.length * 32) +
      stars * 220 +
      selected.filter((l) => choices(l).includes('texture')).length * 8 * 1024 ** 2) *
    count;
  return Math.ceil(archive / 1024 ** 2);
}

export function packageSummary(layers: Layer[], size: number, count: number, volumes: boolean) {
  try {
    const { segments, cutoff, sources } = plan(layers);
    const estimated = estimateMiB(layers, size, count);
    if (estimated > 480)
      return {
        error:
          'Estimated ' +
          estimated +
          ' MiB exceeds 480 MiB. Reduce the resolution, layer count, or variations.',
      };
    if (
      volumes &&
      layers.some(
        (l, i) =>
          l.type === 'volumetric' &&
          l.sculpted &&
          sources[i].mode !== 'omit' &&
          (i <= cutoff || sources[i].mode === 'bake'),
      )
    )
      return {
        error:
          'Export sculpted gas as an independent layer to include density slices. Move it above any lens or disable slices.',
      };
    return {
      estimated,
      parts: segments.map(({ indices, mode }, i) => ({
        label: 'part-' + String(i + 1).padStart(3, '0'),
        names: indices.map((i) => layers[i].name).join(' + '),
        mode,
      })),
    };
  } catch (error) {
    return { error: String(error) };
  }
}
