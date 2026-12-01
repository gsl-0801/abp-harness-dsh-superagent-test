// Baseline capture: the requested page before this change (the file did not exist).
// Opens file:///.../focus-timer.html in headless Chrome and captures what the
// browser shows at 1280x800, matching the "after" capture.
import { launch, sleep } from './cdp.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const missing = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-')), 'focus-timer.html');
const url = 'file:///' + missing.replace(/\\/g, '/');
const out = path.resolve(process.argv[2] || 'evidence/shots-timer/before-focus-timer-404.png');

const browser = await launch();
const page = browser.page;
await page.viewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
await page.goto(url);
await sleep(400);
await page.shot(null, out, 300);
console.log('baseline page title:', await page.evaluate('document.title'));
console.log('baseline body text:', JSON.stringify((await page.evaluate('document.body.innerText')).slice(0, 200)));
console.log('baseline shot:', out);
await browser.close();
process.exit(0);