// Build the test entry against the shipping modules without adding hooks to the app.
import { build } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
assert(process.argv.length > 2, 'Specify at least one check');
const timer = setTimeout(() => process.exit(2), 150000);
const browser = await chromium.launch({
  args: process.env.SOFTWARE
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--use-angle=d3d11'],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  mkdirSync('samples/checks', { recursive: true });
  for (const name of process.argv.slice(2)) {
    assert(/^[a-z-]+$/.test(name));
    const built = await build({
      configFile: false,
      logLevel: 'error',
      build: {
        write: false,
        minify: false,
        lib: { entry: 'scripts/' + name + '.js', name: 'checks', formats: ['iife'] },
      },
    });
    await page.goto('about:blank');
    await page.addScriptTag({ content: built[0].output[0].code });
    let fixture;
    if (name === 'blend') {
      const { unzipSync } = await import('fflate');
      const files = unzipSync(readFileSync('samples/cycle.zip'));
      const text = (key) => new TextDecoder().decode(files[key]);
      const { frames } = JSON.parse(text('environment.json')).dayCycles[0];
      fixture = {
        shader: text('day-cycle.glsl'),
        maps: [17.5, 18].map((h) =>
          Buffer.from(files[frames.find((f) => f.hour === h).path]).toString('base64'),
        ),
      };
    }
    if (name === 'volume-check') {
      const read = (file) => readFileSync('samples/mixed/' + file);
      const volume = JSON.parse(read('environment.json')).volumes[0];
      const layer = JSON.parse(read('project.json')).layers[volume.layer];
      fixture = {
        volume,
        layer,
        frames: volume.images.map((file) => {
          assert(/^volume-\d+-\d+\.png$/.test(file));
          return read(file).toString('base64');
        }),
      };
    }
    const { stats, images, pass } = await page.evaluate((data) => window.checks.run(data), fixture);
    console.log(name, JSON.stringify(stats), errors);
    for (const [file, data] of Object.entries(images ?? {}))
      writeFileSync('samples/checks/' + file + '.png', Buffer.from(data.split(',')[1], 'base64'));
    writeFileSync('samples/checks/' + name + '.json', JSON.stringify(stats, null, 2));
    if (!pass || errors.length) process.exitCode = 1;
  }
} finally {
  clearTimeout(timer);
  await browser.close();
}
