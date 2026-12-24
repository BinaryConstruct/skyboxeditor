import type { Layer, LayerCommon } from './layers';

export function direction(l: LayerCommon) {
  const lon = ((l.quietLon ?? 0) * Math.PI) / 180,
    lat = ((l.quietLat ?? 0) * Math.PI) / 180;
  return [Math.sin(lon) * Math.cos(lat), Math.sin(lat), -Math.cos(lon) * Math.cos(lat)] as const;
}
export function cone(l: LayerCommon) {
  const angle = (Math.min(170, Math.max(0, l.quietRadius ?? 0)) * Math.PI) / 180;
  return [Math.cos(angle), Math.cos(angle * 0.65)] as const;
}
export function compose(l: LayerCommon, positions: Float32Array, colors: Float32Array) {
  if (!l.roll && !l.quietRadius) return;
  const roll = ((l.roll ?? 0) * Math.PI) / 180,
    c = Math.cos(roll),
    s = Math.sin(roll);
  const [dx, dy, dz] = direction(l),
    [edge, center] = cone(l);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i],
      y = positions[i + 1];
    positions[i] = x * c - y * s;
    positions[i + 1] = x * s + y * c;
    if (center <= edge) continue;
    const dot = positions[i] * dx + positions[i + 1] * dy + positions[i + 2] * dz;
    const t = Math.min(1, Math.max(0, (dot - edge) / (center - edge)));
    const weight = 1 - 0.98 * t * t * (3 - 2 * t);
    for (let k = 0; k < 3; k++) colors[(i / 3) * 4 + k] *= weight;
  }
}

export function uniqueId(layers: Layer[], prefix: string) {
  const used = new Set(layers.map((l) => l.sourceId));
  let i = 1;
  while (used.has(prefix + '-' + i)) i++;
  return prefix + '-' + i;
}
