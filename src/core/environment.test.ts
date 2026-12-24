import { readFileSync, readdirSync } from 'node:fs';
import { parseSceneScript } from './sceneScript';
import { variantLayers } from '../export/batch';
import { defaultPlanetLayer } from './layers';
import { it, expect } from 'vitest';
import { defaultPointsLayer } from './layers';
import { fromJsonString, toJsonString } from './io';
import { generatePoints } from './points';

it('keeps optical settings out of the intrinsic catalog and preserves the project version', () => {
  const star = defaultPointsLayer();
  expect(JSON.parse(toJsonString([star])).version).toBe(2);
  expect(JSON.parse(toJsonString([{ ...star, exposure: undefined }])).version).toBe(2);
  const field = { ...star, stellar: true, clusters: 0.4, sourceId: 'field' };
  expect(generatePoints(field)).toEqual(generatePoints({ ...field, halo: 1, spikes: 1 }));
  expect(generatePoints(field).positions).not.toEqual(generatePoints(star).positions);
  const project = toJsonString([field]);
  expect(JSON.parse(project).version).toBe(3);
  expect(fromJsonString(project).layers).toEqual([field]);
});

it('keeps locked landmarks and rerolls independently of draw order across ten seeds', () => {
  const planet = {
    ...defaultPlanetLayer(),
    dirLonDeg: 45,
    dirLatDeg: 89,
    fixedSeed: true,
    sourceId: 'anchor',
  };
  const field = { ...defaultPointsLayer(), sourceId: 'stars' };
  for (let i = 1; i <= 10; i++) {
    const [p, f] = variantLayers([planet, field], i);
    expect(p).toEqual(planet);
    expect(f.seed).not.toBe(field.seed);
    expect(f).toEqual(variantLayers([field, planet], i)[0]);
    expect(fromJsonString(toJsonString([p, f])).layers).toEqual([p, f]);
  }
});

it.each([
  [45, 0],
  [180, 0],
  [0, 90],
])('suppresses bright stars at %d,%d across seams', (quietLon, quietLat) => {
  const l = { ...defaultPointsLayer(), numPoints: 10000, roll: 23, quietLon, quietLat };
  const a = generatePoints(l),
    b = generatePoints({ ...l, quietRadius: 35 });
  expect(a.positions).toEqual(b.positions);
  expect(b.colors.filter((v, i) => i % 4 === 0 && a.colors[i] > 0.5 && v < 0.1).length).toBeGreaterThan(100);
});

it.each(readdirSync('presets').filter((n) => n.endsWith('.json')))(
  'round trips %s through Script',
  (file) => {
    const data = readFileSync('presets/' + file, 'utf8');
    const parsed = parseSceneScript(data);
    if (!parsed.ok) throw Error(parsed.error.message);
    const saved = toJsonString(parsed.layers);
    expect(fromJsonString(saved).layers).toEqual(parsed.layers);
  },
);
