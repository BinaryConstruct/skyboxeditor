import { preview } from 'vite';
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { FloatType } from 'three';
import assert from 'node:assert/strict';
const server = await preview({ preview: { host: '127.0.0.1' } });
const browser = await chromium.launch({ args: ['--use-angle=d3d11'] });
const timer = setTimeout(() => process.exit(2), 135000);
try {
  const p = await browser.newPage();
  await p.goto(server.resolvedUrls.local[0] + '?preset=deep-interstellar');
  await p.waitForFunction(() => window.stack?.().length);
  const result = await p.evaluate(async () => {
    const as = (type, fields) => Object.assign(defaultLayer(type), fields);
    const galaxy = as('galaxy', { delivery: 'both', apparentSize: 0.24, dirLatDeg: 83, dust: 0.95 });
    const img = document.createElement('canvas');
    img.width = img.height = 32;
    img.getContext('2d').fillRect(5, 5, 22, 22);
    const id = addSpriteAsset(
      'test.png',
      Uint8Array.from(atob(img.toDataURL().split(',')[1]), (c) => c.charCodeAt(0)),
      'image/png',
      true,
    ).id;
    const sprite = as('sprite', { texture: id, locked: true, delivery: 'both' });
    const mix = as('billboards', { texture: '', textureMix: ['proc:point', 'proc:halo'], numBillboards: 6 });
    const mask = as('noise', {
      sourceBlendFactor: 'zero',
      destBlendFactor: 'one_minus_src_colour',
      innerColor: { r: 2, g: 2, b: 2, a: 1 },
      outerColor: { r: 2, g: 2, b: 2, a: 1 },
    });
    const signal = new AbortController();
    const run = async (items, n = 1) =>
      new Uint8Array(
        await (await environmentPackage(sky, items, 128, n, signal.signal, () => {})).arrayBuffer(),
      );
    const all = await run([
      galaxy,
      sprite,
      mix,
      mask,
      as('sprite', {
        texture: 'proc:dust-blob',
        sourceBlendFactor: 'zero',
        destBlendFactor: 'one_minus_src_alpha',
        delivery: 'both',
      }),
      { ...sprite, texture: 'user:unused', delivery: 'omit' },
    ]);
    const opened = openProjectBundle(all);
    const a = await run([mix], 2),
      b = await run([mix], 2);
    const lens = await run([mix, as('blackhole', { apparentSize: 0.1 })]);
    let missing = false;
    try {
      await run([{ ...sprite, texture: 'user:missing.png' }]);
    } catch (e) {
      missing = e.message.includes('Missing');
    }
    const quad = (color) => {
      const ctx = img.getContext('2d');
      ctx.clearRect(0, 0, 32, 32);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(3, 3, 26, 26);
      const texture = addSpriteAsset(
        color + '.png',
        Uint8Array.from(atob(img.toDataURL().split(',')[1]), (c) => c.charCodeAt(0)),
        'image/png',
        true,
      ).id;
      return as('sprite', {
        texture,
        delivery: 'both',
        apparentSize: 0.45,
        sourceBlendFactor: 'src_alpha',
        destBlendFactor: 'one_minus_src_alpha',
      });
    };
    const overlap = await run([quad('red'), quad('blue')]);
    // Simulate a cancel click posted during the first raw face.
    const renderer = sky.renderer;
    const render = renderer.render;
    let faces = 0,
      interrupted = false;
    renderer.render = function (scene, camera) {
      const target = this.getRenderTarget();
      if (target?.isWebGLCubeRenderTarget && target.width === 128 && target.depthBuffer) {
        if (++faces === 1) setTimeout(() => signal.abort(), 0);
      }
      return render.call(this, scene, camera);
    };
    try {
      await run([mix]);
    } catch (e) {
      interrupted = e.name === 'AbortError';
    } finally {
      renderer.render = render;
    }
    signal.abort();
    let cancelled = false;
    try {
      await run([mix]);
    } catch (e) {
      cancelled = e.name === 'AbortError';
    }
    const recovered = new Uint8Array(
      await (
        await environmentPackage(sky, [mix], 128, 2, new AbortController().signal, () => {})
      ).arrayBuffer(),
    );
    return {
      recovered: recovered.length === a.length && recovered.every((v, i) => a[i] === v),
      overlap: Array.from(overlap),
      bytes: Array.from(all),
      lens: Array.from(lens),
      missing,
      assets: opened.assets.map((a) => [a.fileName, a.occludes]),
      count: opened.layers.length,
      same: a.length === b.length && a.every((v, i) => v === b[i]),
      cancelled,
      faces,
      interrupted,
    };
  });
  const files = unzipSync(Uint8Array.from(result.bytes));
  const pair = unzipSync(Uint8Array.from(result.overlap));
  const channel = (name) =>
    new EXRLoader().setDataType(FloatType).parse(pair[name + '.exr'].slice().buffer).data;
  const ref = channel('reference'),
    red = channel('part-001-light'),
    blue = channel('part-002-light'),
    through = channel('part-002-through');
  let peak = 0,
    covered = 0,
    interior = 0,
    mean = 0;
  for (let i = 0; i < ref.length; i += 4) {
    if (Math.abs(ref[i] - 0.25) < 0.01 && Math.abs(ref[i + 2] - 0.5) < 0.01) covered++;
    for (let c = i; c < i + 3; c++) {
      const error = Math.abs(ref[c] - red[c] * through[c] - blue[c]);
      peak = Math.max(peak, error);
      mean += error;
      if (blue[i + 2] > 0.495 || blue[i + 2] < 0.005) interior = Math.max(interior, error);
    }
  }
  mean /= ref.length * 0.75;
  console.log({ peak, covered, interior, mean });
  // Filtering two coincident alpha ramps after blending differs from blending
  // filtered ramps by the variance of alpha, bounded by range^2 / 4.
  assert(covered > 20 && interior < 0.003 && peak < 0.064 && mean < 0.0001);
  console.log('Cancelled after faces', result.faces, result.interrupted);
  assert(result.recovered && result.interrupted && result.faces === 1);
  assert(result.same && result.cancelled && result.missing);
  const lens = JSON.parse(
    new TextDecoder().decode(unzipSync(Uint8Array.from(result.lens))['environment.json']),
  );
  assert.deepEqual(
    lens.recipe.map((p) => p.active),
    ['bake'],
  );
  assert.deepEqual(result.assets, [['test.png', true]]);
  assert.equal(result.count, 5);
  const decode = (name) => new EXRLoader().setDataType(FloatType).parse(files[name].slice().buffer).data;
  assert(decode('part-001-through.exr').some((v) => v < 0.98));
  assert(decode('part-004-through.exr')[0] < -0.99);
  assert(decode('part-005-through.exr').some((v) => v < 0.5));
  writeFileSync('samples/dust.png', files['part-005.png']);
  const light = Array.from(decode('part-001-local.exr'));
  const png = await p.evaluate((data) => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d'),
      im = g.createImageData(128, 128);
    data.forEach((v, i) => (im.data[i] = i % 4 === 3 ? 255 : 255 * Math.sqrt(v)));
    g.putImageData(im, 0, 0);
    return c.toDataURL().split(',')[1];
  }, light);
  writeFileSync('samples/galaxy.png', Buffer.from(png, 'base64'));
  console.log(
    'Galaxy, negative transmission, mixed textures, sprite roundtrip, cancellation, deterministic batch passed',
  );
} finally {
  clearTimeout(timer);
  await browser.close();
  server.httpServer.close();
}
