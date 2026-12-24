// Compare the original and current renderer in one browser with alternating order.
import { build, preview } from 'vite';
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { relative } from 'node:path';

const timeout = setTimeout(() => process.exit(2), 270000);
const dirs = ['samples/old-build', 'samples/current-build'];
const baseline = 'd669b83';
const original = {
  name: 'baseline-source',
  enforce: 'pre',
  load(id) {
    const path = relative(process.cwd(), id).replaceAll('\\', '/');
    if (!/^src\/.+\.tsx?$/.test(path)) return;
    return execFileSync('git', ['show', baseline + ':' + path], { encoding: 'utf8' });
  },
};
const servers = [];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const [i, outDir] of dirs.entries()) {
    const options = { mode: 'verification', logLevel: 'error', build: { outDir, emptyOutDir: false } };
    await build({ ...options, plugins: i === 0 ? [original] : [] });
    servers.push(await preview({ ...options, preview: { host: '127.0.0.1', port: 4498+i } }));
  }
  for (const name of ['dusty-galactic-band','purple-nebula-complex','binary-haven','gargantua']) {
    const samples = [[],[]];
    for (const i of [0,1,1,0]) {
      const page = await browser.newPage({ viewport: { width: 1080, height: 540 } });
      await page.goto(servers[i].resolvedUrls.local[0]+'?preset='+name);
      await page.waitForFunction(()=>window.stack?.().length);
      const ms = await page.evaluate(async()=>{
        await sky.bakeExport(stack(),64,true);
        const t=performance.now();
        await sky.bakeExport(stack(),512,true);
        return performance.now()-t;
      });
      await page.close();
      samples[i].push(Math.round(ms));
    }
    const [before,after] = samples.map(([a,b])=>(a+b)/2);
    console.log(name,samples,((after/before-1)*100).toFixed(1)+'%');
  }
} finally {
  clearTimeout(timeout);
  await browser.close();
  for (const server of servers) server.httpServer.close();
}
