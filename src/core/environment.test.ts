import { it, expect } from 'vitest';
import { defaultPointsLayer } from './layers';
import { fromJsonString, toJsonString } from './io';
import { generatePoints } from './points';

it('keeps optical settings out of the intrinsic catalog and preserves the project version', () => {
  const star = defaultPointsLayer();
  expect(JSON.parse(toJsonString([star])).version).toBe(2);
  const field = {...star, stellar:true, clusters:.4, sourceId:'field'};
  expect(generatePoints(field)).toEqual(generatePoints({...field, halo:1, spikes:1}));
  expect(generatePoints(field).positions).not.toEqual(generatePoints(star).positions);
  const project = toJsonString([field]);
  expect(JSON.parse(project).version).toBe(3);
  expect(fromJsonString(project).layers).toEqual([field]);
});
