import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { defaultPlanetLayer, defaultPointsLayer, defaultVolumetricLayer, defaultNoiseLayer } from './layers';
import { fromJsonString, toJsonString } from './io';
import { applyLayout, compose, direction } from './composition';
import { hours, sun } from './atmosphere';
import { variantLayers } from '../export/batch';
import { packageSummary } from '../export/plan';
import { densityGrid, litGrid } from './cloud';

describe('portable skies', () => {
  it.each(readdirSync('presets').filter((f) => f.endsWith('.json')))('reopens and varies %s', (name) => {
    const { layers } = fromJsonString(readFileSync('presets/' + name, 'utf8'));
    const variant = variantLayers(layers, 2);
    const restored = fromJsonString(toJsonString(variant));
    expect(restored.warnings).toEqual([]);
    expect(restored.layers).toEqual(variant);
    expect(variantLayers(restored.layers, 3)).toEqual(variantLayers(variant, 3));
  });
  it('keeps a continuous unit sun path with a dark night', () => {
    for (const h of hours) expect(Math.hypot(...sun(h, 32).direction)).toBeCloseTo(1, 10);
    expect(sun(6).direction[0]).toBeCloseTo(1);
    expect(sun(18).direction[0]).toBeCloseTo(-1);
    expect(sun(0).relativeIntensity).toBe(0);
    expect(sun(12).relativeIntensity).toBe(1);
    expect(sun(24).direction[0]).toBeCloseTo(sun(0).direction[0]);
  });
  it('rejects oversized and inseparable cycles before baking', () => {
    const sky = { ...defaultNoiseLayer(), atmosphere: 'earth' };
    expect(packageSummary([sky], 512, 1, false, false, true).error).toBeUndefined();
    expect(packageSummary([sky], 2048, 1, false, false, true).error).toMatch(/MiB/);
    expect(packageSummary([{ ...sky, delivery: 'bake' }], 512, 1, false, false, true).error).toMatch(/Layer/);
  });
  it('arranges around locked landmarks and quiet cones across seeds and stack order', () => {
    const fixed = { ...defaultPlanetLayer(), sourceId: 'locked', locked: true, dirLonDeg: 90 };
    const obj = { ...defaultPlanetLayer(), sourceId: 'move' };
    const layout = { tilt: 25, roll: 30, quietLon: 0, quietLat: 0, quietRadius: 45 };
    const scene = applyLayout(
      [fixed, obj, defaultPointsLayer(), { ...defaultVolumetricLayer(), sculpted: true }],
      layout,
      true,
    );
    expect(scene[0]).toEqual(fixed);
    for (const l of scene.slice(2)) expect(l).toMatchObject(layout);
    for (let i = 0; i < 10; i++) {
      const result = variantLayers(scene, i);
      const p = result[1];
      if (p.type !== 'planet') throw Error('expected landmark');
      expect(result[0]).toMatchObject({ dirLonDeg: 90, dirLatDeg: fixed.dirLatDeg });
      const v = direction({ ...p, quietLon: p.dirLonDeg, quietLat: p.dirLatDeg });
      expect(-v[2]).toBeLessThan(Math.cos(Math.PI / 4));
      expect(v[0]).toBeLessThan(0.92);
      expect(variantLayers([...scene].reverse(), i).reverse()).toEqual(result);
      expect(variantLayers(scene, i, 'distant')).toEqual(scene);
    }
    expect(fromJsonString(toJsonString(scene)).layers).toEqual(scene);
  });
  it('keeps position locks independent of seed locks', () => {
    const obj = { ...defaultPlanetLayer(), autoPlace: true, locked: true };
    const variant = variantLayers([obj], 1)[0];
    expect(variant).toMatchObject({ dirLonDeg: obj.dirLonDeg, dirLatDeg: obj.dirLatDeg });
    expect(variant.seed).not.toBe(obj.seed);
  });
  it('prevents black day cycles from mask blending', () => {
    const mask = {
      ...defaultNoiseLayer(),
      atmosphere: 'earth',
      sourceBlendFactor: 'zero' as const,
      destBlendFactor: 'src_colour' as const,
    };
    expect(packageSummary([mask], 512, 1, false, false, true).error).toMatch(/blend/);
  });
  it('rotates around local X before world Z', () => {
    const p = new Float32Array([0, 0, -1]);
    compose({ ...defaultPointsLayer(), tilt: 90, roll: 90 }, p, new Float32Array(4));
    expect(p[0]).toBeCloseTo(-1);
  });
  it('adds independent shadowed lights without changing the density', () => {
    const gas = {
      ...defaultVolumetricLayer(),
      sculpted: true,
      lightZ: -0.4,
      fillPower: 0.8,
      fillX: -0.4,
      fillY: 0.4,
      fillZ: -0.65,
    };
    const key = litGrid({ ...gas, fillPower: 0 }),
      fill = litGrid({ ...gas, keyPower: 0 }),
      both = litGrid(gas);
    expect(densityGrid({ ...gas, fillPower: 0 })).toBe(densityGrid(gas));
    let diff = 0,
      brighter = 0;
    for (let i = 1; i < both.length; i += 2) {
      diff = Math.max(diff, Math.abs(both[i] - Math.min(255, key[i] + fill[i])));
      if (both[i] > key[i]) brighter++;
    }
    expect(diff).toBeLessThanOrEqual(1);
    expect(brighter).toBeGreaterThan(100);
    expect(fromJsonString(toJsonString([gas])).layers).toEqual([gas]);
  });
});
