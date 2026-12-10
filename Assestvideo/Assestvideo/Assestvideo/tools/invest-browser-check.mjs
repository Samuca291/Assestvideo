// Optional real-browser check of the built app (not a project dependency): needs `npm i playwright-core` + `npx playwright-core install chromium-headless-shell`
// in a scratch folder, then: node invest-browser-check.mjs <folder that contains dist/index.html> <output folder>
import { chromium } from 'playwright-core';
const root = process.argv[2], out = process.argv[3];
const b = await chromium.launch({ args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1600, height: 1400 } });
const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('file://' + root + '/dist/index.html'); await p.waitForFunction(() => window.READY === true);
const cards = await p.$$eval('button[data-scene]', (els) => els.map((e) => e.dataset.scene));
await p.click('button[data-scene="cargo_port"]'); await p.waitForTimeout(200);
const locked = await p.evaluate(() => ({ END: window.END, EV: window.EV.map((e) => e.name) }));
await p.screenshot({ path: out + '/app-catalog-locked.png' });
const r = await p.evaluate(() => window.openScene('neighborhood_grocery', 'parallax', 1)); await p.waitForTimeout(200);
await p.getByText('dados de exemplo').click(); await p.waitForTimeout(100);
await p.evaluate(() => window.seek(0.6)); await p.waitForTimeout(150);
const a = await p.$eval('canvas[width="1920"]', (c) => c.toDataURL());
await p.evaluate(() => window.seek(3.5)); await p.waitForTimeout(150);
await p.evaluate(() => window.seek(0.6)); await p.waitForTimeout(150);
const a2 = await p.$eval('canvas[width="1920"]', (c) => c.toDataURL());
await p.evaluate(() => window.seek(3.5)); await p.waitForTimeout(150);
const par = await p.evaluate(() => ({ END: window.END, EV: window.EV.map((e) => `${e.name}@${e.t}`) }));
await p.screenshot({ path: out + '/app-catalog-parallax.png' });
await p.fill('input[aria-label="buscar cenário"]', 'câmbio'); await p.waitForTimeout(150);
const search = await p.$$eval('button[data-scene]', (els) => els.map((e) => e.dataset.scene));
const fs = await import('node:fs'); const result = { browser: 'chromium-headless-shell (playwright-core)', page: 'dist/index.html (single-file build)', cards, locked, openScene: r, seekSameFrameAfterScrubbing: a === a2, par, searchCambio: search, pageErrors: errs }; fs.writeFileSync(out + '/app-browser.json', JSON.stringify(result, null, 2)); console.log(JSON.stringify(result));
await b.close();
