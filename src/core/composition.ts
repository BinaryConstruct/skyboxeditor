import { MsvcRng } from './rng';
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
  if (!l.roll && !l.tilt && !l.quietRadius) return;
  const tilt = ((l.tilt ?? 0) * Math.PI) / 180,
    ct = Math.cos(tilt),
    st = Math.sin(tilt);
  const roll = ((l.roll ?? 0) * Math.PI) / 180,
    c = Math.cos(roll),
    s = Math.sin(roll);
  const [dx, dy, dz] = direction(l),
    [edge, center] = cone(l);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i],
      y = positions[i + 1] * ct - positions[i + 2] * st;
    positions[i + 2] = positions[i + 1] * st + positions[i + 2] * ct;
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

export type Layout = Required<Pick<LayerCommon, 'tilt' | 'roll' | 'quietLon' | 'quietLat' | 'quietRadius'>>;
const rad = Math.PI / 180;
type Landmark = Extract<Layer, { dirLonDeg: number }>;
function bearing(l: Landmark) {
  return direction({ ...l, quietLon: l.dirLonDeg, quietLat: l.dirLatDeg });
}
function separation(a: readonly number[], b: readonly number[]) {
  return Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
}
function radius(l: Landmark) {
  return Math.atan((l.apparentSize * Math.hypot(1, 'aspect' in l ? l.aspect : 1)) / 0.96);
}

// Resolve fixed positions first, then movable objects by stable ID. Preserve
// compositing order and reserve the full angular radius around each object.
export function arrange(layers: Layer[], group = 'all') {
  const result = layers.slice();
  const occupied: Landmark[] = [];
  const moving: { layer: Landmark; index: number }[] = [];
  layers.forEach((layer, index) => {
    if (!('dirLonDeg' in layer) || layer.visible === false) return;
    if (
      !layer.autoPlace ||
      layer.locked ||
      layer.fixedSeed ||
      (group !== 'all' && (layer.depthGroup ?? 'middle') !== group)
    )
      occupied.push(layer);
    else moving.push({ layer, index });
  });
  const id = (l: Landmark) => l.sourceId ?? l.name;
  moving.sort((a, b) => (id(a.layer) < id(b.layer) ? -1 : id(a.layer) > id(b.layer) ? 1 : 0));
  for (const { layer, index } of moving) {
    const rng = new MsvcRng(layer.seed ^ 0x31ef725);
    let best = -Infinity,
      chosen = layer;
    for (let i = 0; i < 96; i++) {
      const trial = {
        ...layer,
        dirLonDeg: rng.unit() * 360 - 180,
        dirLatDeg: Math.asin(2 * rng.unit() - 1) / rad,
      };
      const v = bearing(trial);
      let gap = layer.quietRadius ? separation(v, direction(layer)) - layer.quietRadius * rad : Math.PI;
      for (const other of occupied) gap = Math.min(gap, separation(v, bearing(other)) - radius(other));
      gap -= radius(layer);
      if (gap > best) {
        chosen = trial;
        best = gap;
      }
      if (gap > 4 * rad) break;
    }
    result[index] = chosen;
    occupied.push(chosen);
  }
  return result;
}

export function applyLayout(layers: Layer[], layout: Layout, move?: boolean) {
  return arrange(
    layers.map((l) => {
      if (l.locked || l.fixedSeed) return l;
      if (l.type === 'points') return { ...l, ...layout, bandAngleDeg: 90 };
      if (l.type === 'volumetric' && l.sculpted) return { ...l, ...layout };
      if ('dirLonDeg' in l)
        return {
          ...l,
          autoPlace: move ?? l.autoPlace,
          quietRadius: layout.quietRadius,
          quietLon: layout.quietLon,
          quietLat: layout.quietLat,
        };
      return l;
    }),
  );
}
