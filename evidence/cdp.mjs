// Minimal Chrome DevTools Protocol driver (no npm dependencies).
//
//   import { launch, sleep } from './cdp.mjs';
//   const browser = await launch();          // headless Chrome
//   const page = await browser.newPage();
//   await page.goto('file:///.../focus-timer.html');
//   await page.evaluate(() => document.title);
//   await page.shot({ width: 1280, height: 800 }, 'shot.png', 250);
//   await browser.close();
//
// An extra `window.__clock` helper is installed after every page load so the
// test can prove that the timer is driven by elapsed real time rather than by
// counting ticks (a throttled tab must not make the clock run slow).
import path from 'node:path';
import fs from 'node:fs';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Install window.__clock in the page. freeze() pins Date.now() and the
 * performance timer; advance(ms) moves virtual time forward and runs each due
 * setInterval callback once, so a page that derives the remaining time from
 * Date.now() jumps exactly with it.
 */
const CLOCK_SOURCE = `(() => {
  if (window.__clock) return;
  const RealDate = Date;
  const perf = performance;
  const realPerfNow = perf.now.bind(perf);
  const realSetInterval = window.setInterval.bind(window);
  const realClearInterval = window.clearInterval.bind(window);
  const realSetTimeout = window.setTimeout.bind(window);
  const realClearTimeout = window.clearTimeout.bind(window);
  let timeouts = [];  // 仅冻结期间注册的一次性延时任务
  let basePerf = 0;   // performance.now() when the clock was frozen
  let baseDate = 0;   // Date.now() when the clock was frozen
  let offset = 0;     // virtual milliseconds since then
  let pinned = false;
  let intervals = [];
  const frozen = () => ({ t: baseDate + offset, perf: basePerf + offset });
  const now = () => (pinned ? frozen().t : RealDate.now());
  const perfNow = () => (pinned ? frozen().perf : realPerfNow());
  function DateShim(...args) {
    if (!new.target) return args.length ? new RealDate(...args).toString() : new RealDate(now()).toString();
    return args.length ? new RealDate(...args) : new RealDate(now());
  }
  DateShim.prototype = RealDate.prototype;
  DateShim.now = now;
  DateShim.parse = RealDate.parse;
  DateShim.UTC = RealDate.UTC;
  Object.setPrototypeOf(DateShim, RealDate);
  Object.defineProperty(perf, 'now', { configurable: true, writable: true, value: perfNow });
  window.__clock = {
    freeze() {
      const f = frozen();
      basePerf = f.perf;
      baseDate = f.t;
      offset = 0;
      pinned = true;
      // 真实的周期任务由页面自己的 setInterval 注册；冻结后改为虚拟时间驱动，
      // 避免真实间隔在长时间虚拟跳跃期间继续叠加。
      intervals.forEach((iv) => realClearInterval(iv.id));
      intervals.forEach((iv) => { iv.next = basePerf + iv.ms; });
      timeouts.forEach((t) => { t.at = Math.max(t.at - f.perf + basePerf, basePerf); });
    },
    /** Freeze at an absolute Date.now() value (milliseconds since epoch). */
    freezeAt(timestamp) {
      this.freeze();
      baseDate = Number(timestamp);
    },
    /** Move virtual time forward; due periodic callbacks run once each. */
    advance(ms) {
      offset += Math.max(0, Number(ms) || 0);
      const f = frozen();
      let guard = 0;
      for (;;) {
        const dueTimer = timeouts.filter((t) => t.at <= f.perf).sort((a, b) => a.at - b.at || a.seq - b.seq)[0];
        const dueInterval = intervals.filter((iv) => iv.next <= f.perf).sort((a, b) => a.next - b.next)[0];
        if (guard++ > 1000) break;
        if (dueTimer && (!dueInterval || dueTimer.at <= dueInterval.next)) {
          timeouts = timeouts.filter((t) => t !== dueTimer);
          realClearTimeout(dueTimer.id);
          try { dueTimer.fn(); } catch (err) { window.__pageErrors && window.__pageErrors.push(String(err)); }
        } else if (dueInterval) {
          dueInterval.next += dueInterval.ms;
          try { dueInterval.fn(); } catch (err) { window.__pageErrors && window.__pageErrors.push(String(err)); }
        } else {
          break;
        }
      }
    },
    release() {
      const f = frozen();
      pinned = false;
      intervals.forEach((iv) => { iv.id = realSetInterval(iv.fn, iv.ms); });
      timeouts.forEach((t) => {
        realClearTimeout(t.id);
        t.id = realSetTimeout(t.fn, Math.max(0, t.at - f.perf));
      });
      timeouts = [];
      return f.t - RealDate.now();
    },
    isFrozen: () => pinned,
    intervalCount: () => intervals.length,
    timeoutCount: () => timeouts.length,
  };
  window.setTimeout = function (fn, delay, ...args) {
    if (!pinned || typeof fn !== 'function') return realSetTimeout(fn, delay, ...args);
    const at = frozen().perf + Math.max(0, Number(delay) || 0);
    const t = { at, seq: timeouts.length, id: 0 };
    t.fn = () => fn(...args);
    timeouts.push(t);
    return t;
  };
  window.clearTimeout = function (handle) {
    timeouts = timeouts.filter((t) => t !== handle);
    realClearTimeout(handle);
  };
  window.setInterval = function (fn, ms, ...args) {
    if (!pinned) return realSetInterval(fn, ms, ...args);
    if (typeof fn !== 'function') return realSetInterval(fn, ms, ...args);
    const iv = { ms: Math.max(1, Number(ms) || 0), next: frozen().perf + Math.max(1, Number(ms) || 0), id: 0 };
    iv.fn = () => fn(...args);
    intervals.push(iv);
    return iv;
  };
  window.clearInterval = function (handle) {
    intervals = intervals.filter((iv) => iv !== handle && iv.id !== handle);
    realClearInterval(handle);
  };
  window.Date = DateShim;
})();`;

const SNAPSHOT_SOURCE = fs.readFileSync(new URL('./snapshot.js', import.meta.url), 'utf8');

/**
 * Records every WebAudio oscillator the page starts, so the test can prove
 * the completion reminder really plays a sound without relying on speakers.
 */
const AUDIO_SPY = `(() => {
  window.__beeps = [];
  const RealCtx = window.AudioContext;
  if (!RealCtx) return;
  const wrapped = function (...args) {
    const ctx = new RealCtx(...args);
    const state = { ctx };
    const realOsc = ctx.createOscillator.bind(ctx);
    ctx.createOscillator = function () {
      const osc = realOsc();
      state.freq = null;
      try {
        const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(osc), 'frequency');
        if (desc && desc.set) {
          Object.defineProperty(osc, 'frequency', {
            configurable: true,
            get: () => 0,
            set: (v) => {
              state.freq = Number(v);
              desc.set.call(osc, v);
            },
          });
        }
      } catch (err) { /* keep the original frequency object */ }
      const realStart = osc.start.bind(osc);
      osc.start = function (...a) {
        window.__beeps.push({ freq: state.freq, t: Date.now(), ctxState: ctx.state });
        return realStart(...a);
      };
      return osc;
    };
    return ctx;
  };
  wrapped.prototype = RealCtx.prototype;
  window.AudioContext = wrapped;
  if (window.webkitAudioContext) window.webkitAudioContext = wrapped;
})();`;

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

function findChrome() {
  for (const c of CANDIDATES) if (fs.existsSync(c)) return c;
  throw new Error('no Chrome/Edge binary found; set CHROME_PATH');
}

/** Launch headless Chrome and return { newPage, close }. */
export async function launch({ port = 9333 } = {}) {
  const browser = await launchExisting(port || 9000 + Math.floor(Math.random() * 900));
  return browser;
}

async function launchExisting(port) {
  const { spawn } = await import('node:child_process');
  const os = await import('node:os');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-profile-'));
  const exe = findChrome();
  const proc = spawn(exe, [
    '--headless=new',
    '--remote-debugging-port=' + port,
    '--user-data-dir=' + profile,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--hide-scrollbars',
    '--allow-file-access-from-files',
    '--force-device-scale-factor=1',
    '--window-size=1280,800',
    'about:blank',
  ], { stdio: 'ignore' });

  let target = null;
  let first = null;
  for (let i = 0; i < 100 && !first; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      for (const t of list) first = first || (t.type === 'page' ? t : null);
    } catch {
      await sleep(100);
    }
  }
  // The starting tab may address the CDP endpoint with localhost; rewriting it
  // to 127.0.0.1 makes its origin hostless so host checks do not reject the socket.
  target = first ? { ...first, webSocketDebuggerUrl: (first.webSocketDebuggerUrl || '').replace('//localhost:', '//127.0.0.1:') } : null;
  if (!target) {
    proc.kill();
    throw new Error('Chrome DevTools endpoint did not start');
  }
  const page = await connect(target.webSocketDebuggerUrl);
  let closed = false;
  return {
    page,
    async newPage() { return page; },
    async close() {
      if (closed) return;
      closed = true;
      try { await page.send('Browser.close'); } catch { /* ignore */ }
      await sleep(300);
      try { proc.kill(); } catch { /* ignore */ }
    },
  };
}

async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  const listeners = new Set();
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message + ' ' + JSON.stringify(msg.error.data || '')));
      else resolve(msg.result);
      return;
    }
    listeners.forEach((l) => l(msg));
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const waitEvent = (name, timeout = 10000) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { listeners.delete(l); reject(new Error('timeout waiting for ' + name)); }, timeout);
    const l = (msg) => {
      if (msg.method === name) { clearTimeout(timer); listeners.delete(l); resolve(msg.params); }
    };
    listeners.add(l);
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');

  const pageErrors = [];
  const consoleErrors = [];
  listeners.add((msg) => {
    if (msg.method === 'Runtime.exceptionThrown') {
      pageErrors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    }
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      consoleErrors.push(msg.params.entry.text + ' ' + (msg.params.entry.url || ''));
    }
  });

  // Execution contexts of the page, newest last; used to find the main world.
  const knownContexts = [];
  listeners.add((msg) => {
    if (msg.method === 'Runtime.executionContextCreated') knownContexts.push(msg.params.context);
    if (msg.method === 'Runtime.executionContextDestroyed') {
      const i = knownContexts.findIndex((c) => c.id === msg.params.executionContextId);
      if (i >= 0) knownContexts.splice(i, 1);
    }
    if (msg.method === 'Runtime.executionContextsCleared') knownContexts.length = 0;
  });

  let loadWaiter = null;
  listeners.add((msg) => {
    if (msg.method === 'Page.loadEventFired' && loadWaiter) {
      const w = loadWaiter;
      loadWaiter = null;
      w();
    }
  });

  const reportError = (e) => console.log('DRIVER-ERROR ' + (e && e.stack ? e.stack : e));
  process.on('unhandledRejection', reportError);
  process.on('uncaughtException', reportError);

  const page = {
    errors: pageErrors,
    consoleErrors,
    send,
    async goto(url) {
      const loaded = new Promise((resolve) => {
        loadWaiter = () => setTimeout(resolve, 300);
        setTimeout(() => { loadWaiter = null; resolve(); }, 10000);
      });
      await send('Page.navigate', { url });
      await loaded;
      await page.installClock();
    },
    /**
     * Install the test clock, the truth snapshot helper and the error hook.
     * Evaluates in the page's main world (a document start script would land in
     * an isolated world and stay invisible to the page and to plain evaluate).
     */
    async installClock() {
      const context = await page.mainWorldContext();
      const evalIn = (expression) => send('Runtime.evaluate', {
        expression, contextId: context.id, awaitPromise: false, returnByValue: true,
      });
      const r = await evalIn(CLOCK_SOURCE);
      if (r.exceptionDetails) throw new Error('clock install failed: ' + JSON.stringify(r.exceptionDetails));
      const helper = await evalIn('window.__docTitle = document.title; window.__pageErrors = []; '
        + 'window.addEventListener("error", (e) => window.__pageErrors.push(String(e.message))); '
        + AUDIO_SPY + '; '
        + SNAPSHOT_SOURCE + '; typeof window.__timerSnapshot;');
      if (helper.exceptionDetails || helper.result.value !== 'function') {
        throw new Error('helper install failed: ' + JSON.stringify(helper.exceptionDetails || helper.result));
      }
      return r;
    },
    /** The frame's default (main world) execution context. */
    async mainWorldContext() {
      for (let attempt = 0; attempt < 40; attempt++) {
        const { frameTree } = await send('Page.getFrameTree');
        const frameId = frameTree.frame.id;
        const main = knownContexts.filter((c) => c.auxData && c.auxData.frameId === frameId && c.auxData.isDefault)
          .sort((a, b) => Number(b.id.split('.')[0]) - Number(a.id.split('.')[0]))[0];
        if (main) return main;
        await sleep(100);
      }
      throw new Error('main world execution context not found');
    },
    /** Read what the user sees right now (see evidence/snapshot.js). */
    async view() {
      return send('Runtime.evaluate', { expression: 'window.__timerSnapshot()', returnByValue: true })
        .then((r) => {
          if (r.exceptionDetails) throw new Error('snapshot failed: ' + JSON.stringify(r.exceptionDetails));
          return r.result.value;
        });
    },
    async reload() {
      const u = await page.evaluate(() => location.href);
      await page.goto(u);
    },
    /** Evaluate a string or function (serialised without source rewriting) in the page. */
    async evaluate(fn, ...args) {
      const expression = typeof fn === 'function'
        ? (args.length ? `(${fn.toString()})(...${JSON.stringify(args)})` : `(${fn.toString()})()`)
        : fn;
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) {
        throw new Error('page evaluate failed: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      }
      return r.result.value;
    },
    /** Click the centre of an element, like a user would. */
    async click(selector) {
      const box = await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
      }, selector);
      if (!box || box.w === 0) throw new Error('cannot click ' + selector);
      const base = { x: box.x, y: box.y, button: 'left', clickCount: 1 };
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: base.x, y: base.y });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...base });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...base });
      await sleep(20);
    },
    /** Click at explicit viewport coordinates. */
    async clickAt(x, y) {
      const base = { x, y, button: 'left', clickCount: 1 };
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...base });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...base });
      await sleep(20);
    },
    async key(key, code = key) {
      const base = { key, code, windowsVirtualKeyCode: key === ' ' ? 32 : undefined };
      await send('Input.dispatchKeyEvent', { type: 'keyDown', ...base });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
      await sleep(20);
    },
    async viewport({ width, height, deviceScaleFactor = 1, mobile = false }) {
      await send('Emulation.setDeviceMetricsOverride', {
        width, height, deviceScaleFactor, mobile,
        screenWidth: width, screenHeight: height,
      });
      await sleep(120);
    },
    async waitFor(fn, { timeout = 8000, interval = 50, label = 'condition' } = {}) {
      const start = Date.now();
      for (;;) {
        let v;
        try { v = await page.evaluate(fn); } catch { v = false; }
        if (v) return v;
        if (Date.now() - start > timeout) throw new Error('timeout waiting for ' + label);
        await sleep(interval);
      }
    },
    async shot(viewport, file, settleMs = 200) {
      try {
        if (viewport) await page.viewport(viewport);
        if (settleMs) await sleep(settleMs);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
        fs.writeFileSync(file, Buffer.from(data, 'base64'));
        return file;
      } catch (err) {
        console.log('DRIVER-WARN screenshot failed for ' + file + ': ' + err.message);
        return null;
      }
    },
    async text(selector) {
      return page.evaluate((sel) => document.querySelector(sel)?.textContent ?? null, selector);
    },
    async attr(selector, name) {
      return page.evaluate(([sel, n]) => document.querySelector(sel)?.getAttribute(n) ?? null, selector, name);
    },
  };
  return page;
}