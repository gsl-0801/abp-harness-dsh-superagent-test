// Verification driver for index.html (色彩序列挑战). No test framework needed.
//
// Usage:
//   node verify.mjs <path-to-index.html> <out-dir> [--baseline]
//
//   --baseline  captures only the untouched starting screen (before-initial-*.png)
//   default     runs the full check suite and captures the changed states
//
// The driver plays the real page in headless Chrome: it waits for the rendered
// state of every step (never for internal page state), clicks tiles like a
// player, reloads the page to prove the best score persists, and clears it with
// the button.
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import fs from 'node:fs';

const htmlPath = path.resolve(process.argv[2]);
const outDir = path.resolve(process.argv[3] || './shots');
fs.mkdirSync(outDir, { recursive: true });

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const url = 'file:///' + htmlPath.replace(/\\/g, '/');
const baselineMode = process.argv.includes('--baseline');

const DESKTOP = { width: 1280, height: 800, deviceScaleFactor: 1 };
const MOBILE = { width: 390, height: 844, deviceScaleFactor: 1 };
const COLORS = ['red', 'blue', 'green', 'yellow'];
const BEST_KEY = 'color-memory.best';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--allow-file-access-from-files', '--force-device-scale-factor=1'],
});
const page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}

async function shot(name, viewport) {
  await page.setViewport(viewport);
  await sleep(250);
  const file = path.join(outDir, name);
  await page.screenshot({ path: file });
  return file;
}

const text = (sel) => page.$eval(sel, (e) => e.textContent);
const bestValue = () => text('#bestValue');
const noteValue = () => text('#bestNote');
const isIdle = () => page.$eval('#actionButton', (e) => e.dataset.action === 'start' && !e.hidden);

/** Wait for the player's turn: the round counter is shown and "轮到你了" is up. */
async function waitForTurn(timeout = 20000) {
  await page.waitForFunction(
    () => /^按顺序点击（0\//.test(document.getElementById('status').textContent) &&
      !document.getElementById('banner').hidden,
    { timeout, polling: 50 });
  await sleep(120); // the final tile has dimmed by now
}

/** Wait until the round is over and the restart button is back. */
async function waitForGameOver(timeout = 10000) {
  await page.waitForFunction(
    () => document.getElementById('status').textContent.startsWith('游戏结束') &&
      document.getElementById('actionButton').textContent === '重新开始',
    { timeout, polling: 50 });
}

/**
 * Click one tile of the given colour from the page, so the click handler runs
 * in the same task as the DOM update.
 */
async function clickTile(key) {
  await page.evaluate((k) => document.querySelector(`.tile[data-color="${k}"]`).click(), key);
}

/**
 * Start a game and stop once it is the player's turn. The page exposes the
 * colours it lit in window.__shown (see litTile in index.html), so the test
 * plays exactly what the player saw.
 */
async function startAndWaitForTurn() {
  await page.evaluate(() => { window.__shown = []; });
  await page.click('#actionButton');
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('看好了'), { timeout: 5000, polling: 50 });
  await waitForTurn();
  return page.evaluate(() => window.__shown.slice());
}

/** Wait for the round-cleared message. */
async function waitForCleared() {
  await page.waitForFunction(() => document.getElementById('status').textContent.startsWith('✓'), { timeout: 3000, polling: 50 });
}

await page.setViewport(DESKTOP);
await page.goto(url, { waitUntil: 'load' });

// --- 0. baseline ----------------------------------------------------------
if (baselineMode) {
  check('baseline: idle button', await isIdle());
  check('baseline: instructions banner hidden', await page.$eval('#banner', (e) => e.hidden));
  const baselineShot = await shot('before-initial-1280x800.png', DESKTOP);
  await browser.close();
  const failed0 = results.filter((r) => !r.ok).length;
  console.log('baseline ' + (results.length - failed0) + '/' + results.length + ' checks passed');
  console.log('shots:', baselineShot);
  process.exit(failed0 ? 1 : 0);
}

// --- 1. initial state -----------------------------------------------------
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'load' });
check('title rendered', (await text('.title')) === '色彩序列挑战', await text('.title'));
check('document title matches', (await page.title()) === '色彩序列挑战', await page.title());
check('4 tiles rendered', (await page.$$('.tile')).length === 4);
check('initial button label', (await text('#actionButton')) === '开始挑战', await text('#actionButton'));
check('board locked before start', await page.$eval('#board', (e) => e.classList.contains('is-locked')));
check('no best score in a fresh profile', (await bestValue()) === '--');
check('clear-best disabled with no record', await page.$eval('#clearBestButton', (e) => e.disabled));

// --- 2. first round: display, input window and a wrong answer -------------
const turnSeq = await startAndWaitForTurn();
const startedShot = await shot('after-round1-showing-1280x800.png', DESKTOP);
const turn = await page.evaluate(() => ({
  status: document.getElementById('status').textContent,
  lit: document.querySelectorAll('.tile.is-lit').length,
  locked: document.getElementById('board').classList.contains('is-locked'),
  banner: document.getElementById('banner').textContent,
}));
check('input phase reached with round 1 length 3', turn.status.startsWith('按顺序点击（0/3）'), turn.status);
check('no tile left lit in the input phase', turn.lit === 0, 'lit=' + turn.lit);
check('board unlocked in the input phase', !turn.locked);
check('"轮到你了" banner shown', turn.banner.includes('轮到你了'));
check('first round showed 3 flashes', turnSeq.length === 3, JSON.stringify(turnSeq));
const bannerInside = await page.evaluate(() => {
  const b = document.getElementById('banner').getBoundingClientRect();
  const t = document.getElementById('board').getBoundingClientRect();
  return b.width > 0 && b.left > t.left && b.right < t.right && b.top > t.top && b.bottom < t.bottom;
});
check('"轮到你了" banner centred inside the board', bannerInside);
const inputShot = await shot('after-round1-input-1280x800.png', DESKTOP);

// one correct click, then a wrong one
await clickTile(turnSeq[0]);
await page.waitForFunction(() => /（1\/3）/.test(document.getElementById('status').textContent), { timeout: 3000, polling: 50 });
check('correct click advances the progress counter', true);
await clickTile(COLORS.find((k) => k !== turnSeq[1]));
await page.waitForFunction(() => document.getElementById('status').textContent.startsWith('✗'), { timeout: 3000, polling: 50 });
check('wrong click shows the round score', (await text('#status')).includes('本轮得分 0'), await text('#status'));
check('wrong tile highlighted', (await page.evaluate(() => document.querySelectorAll('.tile.is-wrong').length)) === 1);
const wrongShot = await shot('after-wrong-click-1280x800.png', DESKTOP);
await waitForGameOver();
check('game over shown', (await text('#status')).startsWith('游戏结束'), await text('#status'));
check('restart button shown', (await text('#actionButton')) === '重新开始');
check('score stays 0 after a first-round miss', (await text('#scoreValue')) === '0');
check('zero score does not create a best score', (await bestValue()) === '--', await bestValue());
const overShot = await shot('after-game-over-1280x800.png', DESKTOP);

// --- 3. difficulty grows: play round 1 and 2 correctly --------------------
const r1 = await startAndWaitForTurn();
check('round 1 played with 3 colours', r1.length === 3, JSON.stringify(r1));
for (const key of r1) { await clickTile(key); await sleep(45); }
await waitForCleared();
check('round 1 cleared', true);
check('score after round 1 = 3', (await text('#scoreValue')) === '3', await text('#scoreValue'));
const clearedShot = await shot('after-round1-cleared-1280x800.png', DESKTOP);

await page.evaluate(() => { window.__shown = []; });
await waitForTurn();
const r2 = await page.evaluate(() => window.__shown.slice());
check('round 2 grows to 4 colours', r2.length === 4, JSON.stringify(r2));
check('round 2 keeps the earlier colours as a prefix',
  JSON.stringify(r2.slice(0, 3)) === JSON.stringify(r1), JSON.stringify(r2));
check('button stays hidden during play', await page.$eval('#actionButton', (e) => e.hidden));
for (const key of r2) { await clickTile(key); await sleep(45); }
await waitForCleared();
check('score after round 2 = 7', (await text('#scoreValue')) === '7', await text('#scoreValue'));
check('best score still empty while playing', (await bestValue()) === '--', await bestValue());

// mobile capture of the play screen right after a cleared round
const mobileInput = await shot('after-round2-cleared-390x844.png', MOBILE);
await page.setViewport(DESKTOP);

// --- 4. high score: recorded on game over ---------------------------------
await page.evaluate(() => { window.__shown = []; });
await waitForTurn();
const r3 = await page.evaluate(() => window.__shown.slice());
check('round 3 grows to 5 colours', r3.length === 5, JSON.stringify(r3));
await clickTile(COLORS.find((k) => k !== r3[0]));
await waitForGameOver();
check('finishing with 7 points records the best score', (await bestValue()) === '7', await bestValue());
check('new record note shown', (await noteValue()).includes('新纪录'), await noteValue());
check('clear-best enabled once a record exists', !(await page.$eval('#clearBestButton', (e) => e.disabled)));
check('final score kept on screen', (await text('#scoreValue')) === '7', await text('#scoreValue'));
const bestShot = await shot('after-game-over-best-1280x800.png', DESKTOP);
const mobileBest = await shot('after-best-record-390x844.png', MOBILE);
await page.setViewport(DESKTOP);

// --- 5. a lower score does not overwrite the record -----------------------
await page.reload({ waitUntil: 'load' });
check('best score survives a page reload', (await bestValue()) === '7', await bestValue());
check('stored value readable', (await page.evaluate((k) => localStorage.getItem(k), BEST_KEY)) === '7');
check('reloaded page is idle', await isIdle());
const s1 = await startAndWaitForTurn();
await clickTile(COLORS.find((k) => k !== s1[0]));
await waitForGameOver();
check('a lower score keeps the earlier best', (await bestValue()) === '7', await bestValue());
check('no new-record note for a lower score', !(await noteValue()).includes('新纪录'), await noteValue());

// --- 6. clear best --------------------------------------------------------
await page.click('#clearBestButton');
check('clear button empties the best score', (await bestValue()) === '--', await bestValue());
check('clear leaves a note', (await noteValue()).includes('已清除'), await noteValue());
check('clear removes the stored value',
  (await page.evaluate((k) => localStorage.getItem(k), BEST_KEY)) === null);
check('clear button disabled again', await page.$eval('#clearBestButton', (e) => e.disabled));
const clearedBestShot = await shot('after-clear-best-1280x800.png', DESKTOP);
await page.reload({ waitUntil: 'load' });
check('cleared best stays cleared after reload', (await bestValue()) === '--', await bestValue());

// --- 7. health ------------------------------------------------------------
check('no page errors', pageErrors.length === 0, pageErrors.join(' | '));
await page.setViewport(MOBILE);
const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
check('no horizontal overflow on mobile', !mobileOverflow);

await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
console.log('shots:', [startedShot, inputShot, wrongShot, overShot, clearedShot, bestShot, clearedBestShot, mobileInput, mobileBest].join('\n'));
process.exit(failed ? 1 : 0);