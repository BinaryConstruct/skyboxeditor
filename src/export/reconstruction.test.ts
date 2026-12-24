import { expect, it } from 'vitest';

// One-channel linear fixture. Top row is north, longitude zero is -Z.
const files = {
  'base.json': '[1,2,3,4,5,6,7,8]',
  'dust.json': '[1,1,0.5,1,1,1,1,1]',
  'local.json': '[[9,0.5],[10,1]]',
  'aligned.json': '[[0,0],[0,0],[9,0.5],[0,0],[0,0],[0,0],[10,1],[0,0]]',
  'manifest.json': '{"width":4,"height":2,"lon":45,"lat":0,"pivot":[0.5,0.5],"size":[1,2]}',
};
function read(source: typeof files, local: boolean) {
  const { width, height, lon, lat, pivot, size } = JSON.parse(source['manifest.json']);
  const x0 = width * (lon / 360 + 0.5) - pivot[0] * size[0];
  const y0 = height * (0.5 - lat / 180) - pivot[1] * size[1];
  const pixels = JSON.parse(source[local ? 'local.json' : 'aligned.json']);
  const dust = JSON.parse(source['dust.json']);
  return JSON.parse(source['base.json']).map((value: number, i: number) => {
    const x = (i % width) - x0,
      y = Math.floor(i / width) - y0;
    const [light, a] = local
      ? x >= 0 && x < size[0] && y >= 0 && y < size[1]
        ? pixels[y * size[0] + x]
        : [0, 0]
      : pixels[i];
    return (light * a + value * (1 - a)) * dust[i];
  });
}

it('reconstructs a half-covered northern pixel behind dust from either representation', () => {
  for (const local of [false, true]) expect(read(files, local)).toEqual([1, 2, 3, 4, 5, 6, 10, 8]);
});
