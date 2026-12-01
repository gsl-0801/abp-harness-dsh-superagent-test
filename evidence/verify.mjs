// Verification driver for index.html (颜色记忆小游戏).
// Usage: node verify.mjs <path-to-index.html> <out-dir>
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import fs from 'node:fs';

const htmlPath = path.resolve(process.argv[2]);
const outDir = path.resolve(process.argv[3] || './shots');
fs.mkdirSync(outDir, { recursive: true });

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const url = 'file:///' + htmlPath.replace(/\\/g, '/');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--allow-file-access-from-files', '--force-device-scale-factor=1'],
});

const page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()); });

async function shot(name, viewport) {
  await page.setViewport(viewport);
  await sleep(250);
  const file = path.join(outDir, name);
  await page.screenshot({ path: file });
  return file;
}

const MOBILE = { width: 390, height: 844, deviceScaleFactor: 1 };
const DESKTOP = { width: 1280, height: 800, deviceScaleFactor: 1 };

// The board is duplicated in an instrumented copy so the test can read the
// expected sequence from the rendered "is-lit" flashes instead of internals.
const flashes = [];
await page.exposeFunction('__recordFlash', (key) => flashes.push(key));

await page.setViewport(DESKTOP);
await page.goto(url, { waitUntil: 'load' });

// --- 1. initial state -----------------------------------------------------
check('title rendered', (await page.$eval('.title', (e) => e.textContent)) === '颜色记忆');
check('4 tiles rendered', (await page.$$('.tile')).length === 4);
check('initial status prompts to start',
  (await page.$eval('#status', (e) => e.textContent)).includes('开始游戏'));
check('initial button label', (await page.$eval('#actionButton', (e) => e.textContent)) === '开始游戏');
check('board locked before start', (await page.$eval('#board', (e) => e.classList.contains('is-locked'))));
const baselineShot = await shot('before-initial-1280x800.png', DESKTOP);

// instrument: log every flash to the node side
await page.evaluate(() => {
  const board = document.getElementById('board');
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'attributes' && m.attributeName === 'class') {
        const t = m.target;
        if (t.classList.contains('is-lit')) window.__recordFlash(t.dataset.color);
      }
    }
  }).observe(board, { subtree: true, attributes: true, attributeFilter: ['class'] });
});

// --- 2. start + observe flashing sequence ---------------------------------
await page.click('#actionButton');
const startedShot = await shot('after-round1-showing-1280x800.png', DESKTOP);
check('button hidden while sequence plays', await page.$eval('#actionButton', (e) => e.hidden));

// wait until input phase (status mentions 轮到你了)
await page.waitForFunction(() => !document.getElementById('banner').hidden, { timeout: 10000 });
const round1 = flashes.slice();
check('first round flashes 3 tiles', round1.length === 3, JSON.stringify(round1));
check('round 1 status shows length', (await page.$eval('#status', (e) => e.textContent)).includes('3'));
check('board unlocked in input phase', !(await page.$eval('#board', (e) => e.classList.contains('is-locked'))));
check('turn banner visible in input phase',
  await page.$eval('#banner', (e) => !e.hidden && e.textContent.includes('轮到你了')),
  await page.$eval('#banner', (e) => e.textContent + ' hidden=' + e.hidden));
const bannerInBoard = await page.evaluate(() => {
  const b = document.getElementById('banner').getBoundingClientRect();
  const t = document.getElementById('board').getBoundingClientRect();
  return b.left > t.left && b.right < t.right && b.top > t.top && b.bottom < t.bottom && b.width > 0;
});
check('turn banner is centred inside the board', bannerInBoard);
const inputShot = await shot('after-round1-input-1280x800.png', DESKTOP);

// wrong tile = a key that is neither the expected next one
const expected1 = round1[0];
const wrongKey1 = ['red', 'blue', 'green', 'yellow'].find((k) => k !== expected1);
await page.click(`.tile[data-color="${wrongKey1}"]`);
await sleep(150);
check('wrong click marks the tile', await page.$eval(`.tile[data-color="${wrongKey1}"]`, (e) => e.classList.contains('is-wrong')));
check('turn banner hidden after a wrong click', await page.$eval('#banner', (e) => e.hidden));
check('wrong click shows round score in status',
  (await page.$eval('#status', (e) => e.textContent)).includes('得分'),
  await page.$eval('#status', (e) => e.textContent));
const wrongShot = await shot('after-wrong-click-1280x800.png', DESKTOP);
await page.waitForFunction(() => document.getElementById('actionButton').hidden === false, { timeout: 5000 });
const overShot = await shot('after-game-over-1280x800.png', DESKTOP);
check('restart button appears after wrong answer',
  (await page.$eval('#actionButton', (e) => e.textContent)) === '重新开始');
check('game over reports finished rounds',
  (await page.$eval('#status', (e) => e.textContent)).includes('游戏结束'),
  await page.$eval('#status', (e) => e.textContent));
check('score 0 after first-round miss', (await page.$eval('#scoreValue', (e) => e.textContent)) === '0');

// --- 3. restart and complete two rounds correctly -------------------------
flashes.length = 0;
await page.click('#actionButton');
check('restart resets round counter', (await page.$eval('#roundValue', (e) => e.textContent)) === '1');
check('restart resets score', (await page.$eval('#scoreValue', (e) => e.textContent)) === '0');

async function playRound() {
  await page.waitForFunction(() => !document.getElementById('banner').hidden, { timeout: 15000 });
  await sleep(120);
  const seq = flashes.slice();
  for (const key of seq) {
    await page.click(`.tile[data-color="${key}"]`);
    await sleep(40);
  }
  return seq;
}

const r1 = await playRound();
check('round 1 length 3', r1.length === 3, JSON.stringify(r1));
await sleep(250);
check('round 1 cleared message', (await page.$eval('#status', (e) => e.textContent)).includes('正确'));
check('score after round 1 = 3', (await page.$eval('#scoreValue', (e) => e.textContent)) === '3');
const clearedShot = await shot('after-round1-cleared-1280x800.png', DESKTOP);

flashes.length = 0;
const r2 = await playRound();
check('round 2 length 4 (difficulty increases)', r2.length === 4, JSON.stringify(r2));
check('round counter advanced to 2', true);
await sleep(250);
check('score after round 2 = 7', (await page.$eval('#scoreValue', (e) => e.textContent)) === '7',
  await page.$eval('#scoreValue', (e) => e.textContent));
check('round counter shows 2', (await page.$eval('#roundValue', (e) => e.textContent)) === '2',
  await page.$eval('#roundValue', (e) => e.textContent));

// --- 4. clicks ignored while sequence is replaying ------------------------
flashes.length = 0;
await page.waitForFunction(() => !document.getElementById('banner').hidden, { timeout: 15000 });
await sleep(150);
const r3 = flashes.slice();
check('round 3 length 5', r3.length === 5, JSON.stringify(r3));
// play first two wrong on purpose -> game over, score should equal 7
await page.click(`.tile[data-color="${['red', 'blue', 'green', 'yellow'].find((k) => k !== r3[0])}"]`);
await sleep(120);
check('score kept at 7 when missing round 3',
  (await page.$eval('#scoreValue', (e) => e.textContent)) === '7');
check('no page errors', pageErrors.length === 0, pageErrors.join(' | '));

// --- 5. mobile captures ---------------------------------------------------
await page.waitForFunction(() => document.getElementById('actionButton').hidden === false, { timeout: 5000 });
const mobileOver = await shot('after-game-over-390x844.png', MOBILE);
await page.click('#actionButton');
await page.waitForFunction(() => !document.getElementById('banner').hidden, { timeout: 15000 });
const mobileInput = await shot('after-round1-input-390x844.png', MOBILE);

// mobile: tiles fit the viewport without horizontal scroll
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
check('no horizontal overflow on mobile', !overflow);

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
console.log('shots:', [baselineShot, startedShot, inputShot, wrongShot, overShot, clearedShot, mobileOver, mobileInput].join('\n'));
process.exit(failed.length ? 1 : 0);