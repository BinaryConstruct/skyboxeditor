import { expect, it } from 'vitest';
import { defaultLayer } from '../core/layers';
import { plan, packageSummary } from './plan';

it('preserves the draw order around extracted sources and flattens lens dependencies', () => {
  const gas = { ...defaultLayer('noise'), delivery: 'bake' };
  const star = { ...defaultLayer('points'), delivery: 'data' };
  const body = { ...defaultLayer('planet'), delivery: 'both' };
  const skip = { ...gas, delivery: 'omit' };
  expect(plan([gas, star, skip, gas, body]).segments.map((s) => s.mode)).toEqual([
    'bake',
    'data',
    'bake',
    'both',
  ]);
  expect(plan([gas, star, skip, defaultLayer('blackhole'), body]).segments).toEqual([
    { mode: 'bake', indices: [0, 1, 3] },
    { mode: 'both', indices: [4] },
  ]);
  expect(() => plan([skip])).toThrow();
  expect(() => plan([{ ...star, delivery: 'texture' }])).toThrow();
  expect(() => plan([gas, { ...star, sourceId: 'source-1' }])).toThrow();
});
it('preflights oversized and inseparable volume exports', () => {
  const cloud = { ...defaultLayer('volumetric'), sculpted: true };
  expect(packageSummary([cloud], 4096, 8, false).error).toContain('MiB');
  expect(packageSummary([cloud, defaultLayer('blackhole')], 512, 1, true).error).toContain('lens');
  expect(packageSummary([cloud], 512, 1, true).parts).toHaveLength(1);
});
