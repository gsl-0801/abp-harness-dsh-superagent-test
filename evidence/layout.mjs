// Layout/contrast probe for index.html: numeric checks in place of visual review.
import puppeteer from 'puppeteer-core';
import path from 'node:path';

const htmlPath = path.resolve(process.argv[2]);
const url = 'file:///' + htmlPath.replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = [];
const ok = (name, cond, detail = '') => { out.push(cond); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); };

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 800 }, { width: 320, height: 640 }]) {
  await page.setViewport({ ...vp, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: 'load' });
  const info = await page.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    const tiles = [...document.querySelectorAll('.tile')].map((t) => ({ ...t.getBoundingClientRect().toJSON(), bg: getComputedStyle(t).backgroundColor, op: getComputedStyle(t).opacity }));
    return {
      scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
      scrollH: document.documentElement.scrollHeight, innerH: window.innerHeight,
      card: r('.card').toJSON(), board: r('.board').toJSON(), btn: r('#actionButton').toJSON(),
      status: document.getElementById('status').textContent,
      btnColor: getComputedStyle(document.getElementById('actionButton')).backgroundColor,
      tileCount: tiles.length, tileW: tiles[0].width, tileH: tiles[0].height, tileOp: tiles[0].op,
      colors: tiles.map((t) => t.bg),
      bestRow: r('#bestRow').toJSON(), bestLabel: document.getElementById('bestValue').textContent,
      clearDisabled: document.getElementById('clearBestButton').disabled,
      statCount: document.querySelectorAll('.stat').length,
      fontFamily: getComputedStyle(document.body).fontFamily,
    };
  });
  const tag = `${vp.width}x${vp.height}`;
  ok(`${tag}: no horizontal overflow`, info.scrollW <= info.innerW, `scrollW=${info.scrollW}`);
  ok(`${tag}: card inside viewport`, info.card.left >= 0 && info.card.right <= info.innerW, `left=${info.card.left} right=${info.card.right}`);
  ok(`${tag}: board square`, Math.abs(info.board.width - info.board.height) < 1, `${info.board.width}x${info.board.height}`);
  ok(`${tag}: 4 distinct tile colors`, new Set(info.colors).size === 4, info.colors.join(','));
  ok(`${tag}: tiles dimmed before start`, Number(info.tileOp) < 0.6, `opacity=${info.tileOp}`);
  ok(`${tag}: button is dark on white card`, info.btnColor === 'rgb(31, 35, 41)', info.btnColor);
  ok(`${tag}: three stat tiles (轮次/得分/最高分)`, info.statCount === 3, `count=${info.statCount}`);
  ok(`${tag}: empty best shown as --`, info.bestLabel === '--', info.bestLabel);
  ok(`${tag}: clear-best disabled while empty`, info.clearDisabled === true);
  ok(`${tag}: best row fits inside card`, info.bestRow.left >= info.card.left && info.bestRow.right <= info.card.right, `${Math.round(info.bestRow.width)}px`);
  ok(`${tag}: page height fits common viewports`, info.scrollH <= 844, `scrollH=${info.scrollH}`);
  await page.click('#actionButton');
  await page.waitForFunction(() => {
    const t = document.querySelector('.tile.is-lit');
    return t && Number(getComputedStyle(t).opacity) === 1;
  }, { timeout: 5000 }).catch(() => {});
  const lit = await page.evaluate(() => {
    const t = document.querySelector('.tile.is-lit');
    if (!t) return null;
    const cs = getComputedStyle(t);
    return { op: cs.opacity, label: t.getAttribute('aria-label'), boxShadow: cs.boxShadow };
  });
  ok(`${tag}: lit tile is fully opaque at ~300ms`, lit && Number(lit.op) === 1, JSON.stringify(lit) + ' status=' + info.status);
  if (lit) await page.screenshot({ path: path.join(path.dirname(htmlPath), 'evidence', 'shots', `lit-${tag}.png`) });
  console.log(`   (${tag}) card top=${Math.round(info.card.top)} height=${Math.round(info.card.height)} tile=${Math.round(info.tileW)}x${Math.round(info.tileH)} font=${info.fontFamily.slice(0, 40)}`);
}

ok('no page errors', errors.length === 0, errors.join('|'));
await browser.close();
process.exit(out.every(Boolean) ? 0 : 1);