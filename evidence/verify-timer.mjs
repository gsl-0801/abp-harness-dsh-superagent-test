// Verification driver for focus-timer.html. No test framework needed.
//
// Usage:
//   node evidence/verify-timer.mjs <path-to-focus-timer.html> [out-dir]
//
// The driver plays the real page in headless Chrome through a minimal CDP
// client (evidence/cdp.mjs): it clicks the real buttons, reads the rendered
// remaining time and ring, and uses window.__clock to jump virtual time
// forward, so a full 25 minute session is proven without waiting 25 minutes.
import path from 'node:path';
import fs from 'node:fs';
import { launch, sleep } from './cdp.mjs';

const htmlPath = path.resolve(process.argv[2] || 'focus-timer.html');
const outDir = path.resolve(process.argv[3] || 'evidence/shots-timer');
fs.mkdirSync(outDir, { recursive: true });
const url = 'file:///' + htmlPath.replace(/\\/g, '/');

const DESKTOP = { width: 1280, height: 800 };
const MOBILE = { width: 390, height: 844 };
const SMALL = { width: 320, height: 640 };

// Absolute clock readings for the virtual sessions (2026-12-01, 09:00:00 local).
const DAY = (d = 1) => new Date(2026, 11, d, 9, 0, 0, 0).getTime();

// Expected UI strings (the page is in Chinese).
const TITLE = '番茄钟';
const FOCUS = '专注';
const BREAK = '休息';
const START = '开始';
const PAUSE = '暂停';
const REST_HINT = '专注结束，休息一下吧';
const WORK_HINT = '休息结束，继续专注吧';
const FOCUS_SECONDS = 25 * 60;
const BREAK_SECONDS = 5 * 60;

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: Boolean(ok) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  - ' + detail : ''}`);
}

let milestone = 0;
const step = (name) => { milestone += 1; console.log(`step ${milestone}: ${name}`); };

/** What the user can see right now (helper installed by evidence/snapshot.js). */
const view = (page) => page.view();

/** Freeze the page clock, optionally at an absolute reading (local time). */
async function freeze(page, date = new Date()) {
  await page.evaluate(`window.__clock.freezeAt(${Number(date)})`);
  await sleep(80);
}

/** Advance the frozen page clock; the renderer reflects it synchronously. */
async function advance(page, ms) {
  await page.evaluate(`window.__clock.advance(${ms})`);
  await sleep(150);
}

/** The ring covers the elapsed share of the session. */
const ringCovers = (v, elapsedSeconds, totalSeconds) =>
  Math.abs(v.dashOffset - v.dashArray * (elapsedSeconds / totalSeconds)) < v.dashArray * 0.01;

const main = async () => {
  const browser = await launch();
  const page = browser.page;

  try {
    step('initial state');
    await page.viewport({ ...DESKTOP, deviceScaleFactor: 1 });
    await page.goto(url);
    let v = await view(page);
    check('document title is the focus timer name', v.title === TITLE, v.title);
    check('heading is the focus timer name', (await page.text('.title')) === TITLE);
    check('defaults to focus mode', v.modeLabel === FOCUS && v.focusSelected === 'true' && v.breakSelected === 'false',
      `${v.modeLabel}/${v.focusSelected}/${v.breakSelected}`);
    check('focus shows 25:00', v.time === '25:00', v.time);
    check('button starts as start label', v.startLabel === START, v.startLabel);
    check('focus ring is empty', Math.abs(v.dashOffset) < 0.5, String(v.dashOffset));
    check('reset button present', (await page.text('#resetBtn')) === '重置');
    check('focus mode uses the red accent', v.accent === '#e5484d' && v.cardMode === 'focus', `${v.accent}/${v.cardMode}`);
    const initialDesktop = await page.shot(DESKTOP, path.join(outDir, 'initial-focus-1280x800.png'), 300);

    step('start runs the clock');
    await page.click('#startPauseBtn');
    v = await view(page);
    check('start switches the button to pause', v.startLabel === PAUSE, v.startLabel);
    check('tab title shows the running time', /^\d\d:\d\d · 专注 · 番茄钟$/.test(v.title), v.title);
    await sleep(2200);
    v = await view(page);
    check('remaining time counts down after ~2 s', v.time === '24:58' || v.time === '24:57', v.time);
    check('status says counting', v.status === '计时中', v.status);
    const elapsedAt2s = FOCUS_SECONDS - v.seconds;
    check('ring shows the elapsed part of the session', ringCovers(v, elapsedAt2s, FOCUS_SECONDS),
      `offset=${v.dashOffset.toFixed(2)} of ${v.dashArray.toFixed(2)} for ${elapsedAt2s}s elapsed`);

    step('pause keeps the remaining time');
    await page.click('#startPauseBtn');
    v = await view(page);
    const pausedAt = v.time;
    check('pause switches the button back to start', v.startLabel === START, v.startLabel);
    check('status says paused', v.status === '已暂停', v.status);
    check('tab title returns to the page name', v.title === TITLE, v.title);
    await sleep(1500);
    check('paused time does not move', (await view(page)).time === pausedAt, pausedAt);
    const pausedDesktop = await page.shot(DESKTOP, path.join(outDir, 'paused-1280x800.png'), 250);

    step('resume continues');
    await page.click('#startPauseBtn');
    await sleep(1200);
    v = await view(page);
    const pausedSecs = Number(pausedAt.split(':')[0]) * 60 + Number(pausedAt.split(':')[1]);
    check('resume continues from the paused time',
      v.seconds > 0 && v.seconds <= pausedSecs && pausedSecs - v.seconds <= 3, `${pausedAt} -> ${v.time}`);

    step('reset');
    await page.click('#resetBtn');
    v = await view(page);
    check('reset restores 25:00', v.time === '25:00', v.time);
    check('reset stops the timer', v.startLabel === START, v.startLabel);
    check('reset empties the ring', Math.abs(v.dashOffset) < 0.5, String(v.dashOffset));
    check('reset status', v.status === '已重置', v.status);
    await sleep(1200);
    check('reset keeps the clock still', (await view(page)).time === '25:00');

    step('break mode');
    await page.click('#breakBtn');
    v = await view(page);
    check('break mode selected', v.breakSelected === 'true' && v.focusSelected === 'false');
    check('break shows 05:00', v.time === '05:00', v.time);
    check('break label', v.modeLabel === BREAK, v.modeLabel);
    check('break mode uses the green accent', v.accent === '#2fb344' && v.cardMode === 'break', `${v.accent}/${v.cardMode}`);
    const breakMobile = await page.shot(MOBILE, path.join(outDir, 'break-mode-390x844.png'), 300);

    step('break reset and switching while running');
    await page.click('#resetBtn');
    check('reset in break mode restores 05:00', (await view(page)).time === '05:00');
    await page.click('#startPauseBtn');
    await sleep(1100);
    v = await view(page);
    check('break timer counts down', v.time === '04:58' || v.time === '04:59', v.time);
    check('break mode can run', v.startLabel === PAUSE && v.status === '计时中', `${v.startLabel}/${v.status}`);
    await page.click('#focusBtn');
    v = await view(page);
    check('switching mode while running stops the old timer', v.startLabel === START, v.startLabel);
    check('switching back shows the focus duration again', v.time === '25:00', v.time);
    check('switch hint shown', v.status === '已切换，按「开始」计时', v.status);
    check('card switched back to focus styling', v.cardMode === 'focus' && v.accent === '#e5484d', `${v.cardMode}/${v.accent}`);
    await sleep(1100);
    check('switched page stays stopped', (await view(page)).time === '25:00');

    step('full focus session on the virtual clock');
    await page.click('#resetBtn');
    // Freeze before starting so the whole run is driven by the virtual clock.
    await freeze(page, new Date(DAY()));
    await page.click('#startPauseBtn');
    // A freshly started run has its ticker registered with the virtual clock.
    check('the running timer is driven by the page ticker',
      (await page.evaluate('window.__clock.intervalCount()')) === 1);
    await advance(page, 10 * 60 * 1000);
    v = await view(page);
    check('10 virtual minutes leave ~15:00 on screen',
      v.seconds >= 14 * 60 + 58 && v.seconds <= 15 * 60, v.time);
    check('ring covers the elapsed part after 10 minutes', ringCovers(v, 600, FOCUS_SECONDS),
      `${v.dashOffset.toFixed(2)} of ${v.dashArray.toFixed(2)}`);
    const runningDesktop = await page.shot(DESKTOP, path.join(outDir, 'running-focus-1280x800.png'), 120);
    await page.click('#resetBtn');
    await page.evaluate('window.__clock.advance(60000)');
    await sleep(150);
    v = await view(page);
    check('reset during a run cancels the scheduled finish', v.toast === null && v.time === '25:00',
      JSON.stringify({ toast: v.toast, time: v.time }));

    // Finish a real focus session: 25 min, then the hint and the break mode.
    await freeze(page, new Date(DAY(2)));
    await page.click('#startPauseBtn');
    await advance(page, (FOCUS_SECONDS - 1) * 1000);
    v = await view(page);
    check('one second before the end still shows 00:02 or 00:01', v.time === '00:01' || v.time === '00:02', v.time);
    check('not switched before the end', v.modeLabel === FOCUS && v.startLabel === PAUSE, `${v.modeLabel}/${v.startLabel}`);
    await advance(page, 1500);
    v = await view(page);
    check('finishing focus shows 00:00 first', v.time === '00:00' && v.modeLabel === FOCUS, `${v.time}/${v.modeLabel}`);
    check('finish stops the timer', v.startLabel === START, v.startLabel);
    check('finish status shows the finished mode', v.status === '专注结束', v.status);
    check('finish toast tells the user to rest', v.toast === REST_HINT && v.toastVisible, JSON.stringify(v.toast));
    let beeps = await page.evaluate('window.__beeps');
    check('finishing a session plays one beep', beeps.length === 1, JSON.stringify(beeps));
    check('the beep is started while the audio context is usable',
      beeps.length === 1 && (beeps[0].ctxState === 'running' || beeps[0].ctxState === 'suspended'),
      beeps.length ? String(beeps[0].ctxState) : 'no beep');
    const finishedDesktop = await page.shot(DESKTOP, path.join(outDir, 'focus-finished-1280x800.png'), 120);
    await advance(page, 1200);
    v = await view(page);
    check('finishing focus switches to break mode',
      v.modeLabel === BREAK && v.breakSelected === 'true' && v.cardMode === 'break',
      `${v.modeLabel}/${v.breakSelected}/${v.cardMode}`);
    check('finish status explains the switch', v.status === `专注结束 · 已切换到${BREAK}`, v.status);
    check('break mode shows its full duration after the switch', v.time === '05:00', v.time);
    check('finish stays stopped', v.startLabel === START, v.startLabel);
    check('tab title returns to the page name after finishing', v.title === TITLE, v.title);

    // Break countdown: 5 min, then back to focus.
    await page.click('#startPauseBtn');
    await advance(page, BREAK_SECONDS * 1000 + 500);
    v = await view(page);
    check('finishing break shows 00:00 first', v.time === '00:00' && v.modeLabel === BREAK, `${v.time}/${v.modeLabel}`);
    check('break finish toast', v.toast === WORK_HINT, JSON.stringify(v.toast));
    beeps = await page.evaluate('window.__beeps');
    check('finishing a break also plays exactly one more beep', beeps.length === 2, JSON.stringify(beeps.map((b) => b.freq)));
    check('reset never plays a sound', await page.evaluate('window.__beeps.length') === 2);
    await advance(page, 1200);
    v = await view(page);
    check('finishing break switches back to focus', v.modeLabel === FOCUS && v.focusSelected === 'true',
      `${v.modeLabel}/${v.focusSelected}`);
    check('break finish status', v.status === `休息结束 · 已切换到${FOCUS}`, v.status);

    // Back to the real clock and make sure the page still runs normally.
    await page.evaluate('window.__clock.release()');
    await page.click('#startPauseBtn');
    await sleep(150);
    v = await view(page);
    check('start on the real clock runs the focus mode', v.startLabel === PAUSE && v.seconds >= FOCUS_SECONDS - 10, v.time);
    await page.click('#startPauseBtn');

    step('keyboard shortcuts');
    await page.click('#resetBtn');
    await page.evaluate('document.activeElement && document.activeElement.blur()');
    await page.key(' ', ' ');
    await sleep(120);
    check('space starts the timer', (await view(page)).startLabel === PAUSE, (await view(page)).startLabel);
    await page.key(' ', ' ');
    await sleep(80);
    check('space pauses the timer', (await view(page)).startLabel === START, (await view(page)).startLabel);
    await page.key('r', 'KeyR');
    await sleep(80);
    v = await view(page);
    check('R resets the timer to the current mode duration',
      (v.time === '25:00' || v.time === '05:00') && v.status === '已重置', `${v.modeLabel}/${v.time}/${v.status}`);

    step('layout at common viewports');
    for (const vp of [DESKTOP, MOBILE, SMALL]) {
      await page.viewport({ ...vp, deviceScaleFactor: 1 });
      await sleep(120);
      const info = await page.evaluate(() => {
        const r = (s) => document.querySelector(s).getBoundingClientRect().toJSON();
        const time = document.getElementById('timeDisplay');
        return {
          scrollW: document.documentElement.scrollWidth,
          scrollH: document.documentElement.scrollHeight,
          innerW: window.innerWidth,
          innerH: window.innerHeight,
          card: r('#card'),
          dial: r('.dial'),
          time: r('#timeDisplay'),
          start: r('#startPauseBtn'),
          reset: r('#resetBtn'),
          timeFont: getComputedStyle(time).fontSize,
          timeFitsDial: time.getBoundingClientRect().width < r('.dial').width,
          focus: r('#focusBtn'),
          brk: r('#breakBtn'),
        };
      });
      const tag = `${vp.width}x${vp.height}`;
      check(`${tag}: no horizontal overflow`, info.scrollW <= info.innerW, `scrollW=${info.scrollW}`);
      check(`${tag}: card inside the viewport`, info.card.left >= 0 && info.card.right <= info.innerW,
        `${Math.round(info.card.left)}..${Math.round(info.card.right)}`);
      check(`${tag}: dial is square`, Math.abs(info.dial.width - info.dial.height) < 1, `${info.dial.width}x${info.dial.height}`);
      check(`${tag}: remaining time fits inside the dial`, info.timeFitsDial,
        `${Math.round(info.time.width)} < ${Math.round(info.dial.width)}`);
      check(`${tag}: start and reset sit side by side`,
        Math.abs(info.start.top - info.reset.top) < 2 && info.start.right <= info.reset.left + 1,
        `y ${Math.round(info.start.top)}/${Math.round(info.reset.top)}`);
      check(`${tag}: both mode buttons fit`,
        info.focus.width > 60 && info.brk.width > 60 && info.focus.right <= info.brk.left + 1,
        `${Math.round(info.focus.width)}+${Math.round(info.brk.width)}`);
      check(`${tag}: page fits the viewport height (small scroll allowed at 320x640)`,
        info.scrollH <= info.innerH + (vp === SMALL ? 40 : 1), `scrollH=${info.scrollH}`);
      console.log(`   (${tag}) card top=${Math.round(info.card.top)} h=${Math.round(info.card.height)} dial=${Math.round(info.dial.width)} time font=${info.timeFont}`);
    }
    await page.shot(MOBILE, path.join(outDir, 'initial-focus-390x844.png'), 250);
    await page.shot(SMALL, path.join(outDir, 'initial-focus-320x640.png'), 250);

    step('health');
    const pageErrors = await page.evaluate('window.__pageErrors || []');
    check('no uncaught page errors', page.errors.length === 0 && pageErrors.length === 0,
      page.errors.concat(pageErrors).join(' | '));
    check('no console errors / failed loads', page.consoleErrors.length === 0, page.consoleErrors.join(' | '));
    const offline = await page.evaluate(
      "[...document.querySelectorAll('link[href], script[src], img[src]')].map((e) => e.getAttribute('href') || e.getAttribute('src'))");
    check('no external resources (works offline from a file)', offline.length === 0, offline.join(','));

    console.log('\nshots:', [initialDesktop, pausedDesktop, breakMobile, runningDesktop, finishedDesktop].join('\n'));
  } finally {
    await browser.close();
  }

  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
};

main().catch((err) => {
  console.log('driver error: ' + (err && err.stack ? err.stack : err));
  process.exit(2);
});