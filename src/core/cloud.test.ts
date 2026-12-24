import { it, expect } from 'vitest';
import { defaultVolumetricLayer } from './layers';
import { densityGrid, litGrid } from './cloud';

it('moves the light without moving gas and preserves shadows', () => {
  const l = { ...defaultVolumetricLayer(), shape: 'pillars', lightX: -0.3 };
  const right = { ...l, lightX: 0.3 };
  expect(densityGrid(l)).toBe(densityGrid(right));
  const a = litGrid(l),
    b = litGrid(right),
    unshadowed = litGrid({ ...l, shadow: 0 });
  let changed = 0,
    dimmed = 0;
  for (let i = 1; i < a.length; i += 2) {
    if (a[i] !== b[i]) changed++;
    if (a[i] < unshadowed[i]) dimmed++;
  }
  expect(changed).toBeGreaterThan(1000);
  expect(dimmed).toBeGreaterThan(100);
});
