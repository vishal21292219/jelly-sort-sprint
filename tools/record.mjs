// Records a deterministic gameplay clip for store listings (no sound, no cursor).
// Headless Chrome + CDP virtual time: every frame advances the page clock by exactly 1/FPS s,
// so Pixi, tweens, CSS animations and timers all stay in sync regardless of capture speed.
// Usage: node tools/record.mjs [outDir]   (needs the dev server on :8731)
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL = 'http://localhost:8731/';
const FPS = 30, W = 480, H = 720, DPR = 2.25;
const outDir = process.argv[2] || 'dist/store/frames';
rmSync(outDir, { recursive: true, force: true }); mkdirSync(outDir, { recursive: true });

const profile = mkdtempSync(join(tmpdir(), 'jelly-rec-'));
const PORT = 9333;
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--mute-audio', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

let targets;
for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); if (targets.length) break; } catch { } await sleep(200); }
const page = targets.find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pending = new Map(), waiters = [];
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
  else if (m.method) for (const w of [...waiters]) if (w.method === m.method) { waiters.splice(waiters.indexOf(w), 1); w.res(m.params); }
};
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const once = method => new Promise(res => waiters.push({ method, res }));
const js = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: false });
const loaded = once('Page.loadEventFired');
await send('Page.navigate', { url: URL });
await loaded;
for (let i = 0; i < 40 && !(await js('!!window.__jelly')); i++) await sleep(150);
await sleep(600);

// Freeze the clock, then step it frame by frame.
await js('__jelly.manual()');
await send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
let frame = 0;
async function step(n = 1) {
  for (let k = 0; k < n; k++) {
    const done = once('Emulation.virtualTimeBudgetExpired');
    await send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 1000 / FPS });
    await done;
    await js(`__jelly.frame(${1000 / FPS})`);
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 93 });
    writeFileSync(join(outDir, `f${String(frame++).padStart(5, '0')}.jpg`), Buffer.from(shot.data, 'base64'));
  }
}
const sec = s => Math.round(s * FPS);

/* ---------------- storyboard ---------------- */
await js(`(() => { const J = __jelly; J.save.tut.classic = true; J.save.tut.sprint = true; J.save.level = 12; J.playClassic(9); })()`);
await step(sec(0.6));

// Classic: play the solver's line, one move every ~0.5s
for (let mv = 0; mv < 40; mv++) {
  const nxt = await js(`(() => { const J = __jelly; if (J.classic.won) return null;
    const p = J.solve(J.classic.state.tubes.map(t => t.map(b => String.fromCharCode(97 + b.c)))); return p && p[0]; })()`);
  if (!nxt) break;
  await js(`__jelly.classic.tap(${nxt[0]})`); await step(sec(0.2));
  await js(`__jelly.classic.tap(${nxt[1]})`); await step(sec(0.3));
  for (let w = 0; w < 20 && await js('__jelly.classic.busy'); w++) await step(1);
}
await step(sec(3.0)); // win modal, stars, coins

// Sprint: smart-ish drops so pops + combos happen
await js(`(() => { document.querySelector('#winModal').classList.remove('on'); __jelly.playSprint(); })()`);
await step(sec(0.6));
for (let d = 0; d < 16; d++) {
  await js(`(() => { const S = __jelly.sprint; if (S.over) return; const c = S.hand.c, T = S.state.tubes;
    let best = -1, score = -Infinity;
    T.forEach((t, i) => { if (t.length >= 4 || S.popping.has(i)) return;
      const top = t[t.length - 1]; const run = top && top.c === c ? t.filter(b => b.c === c).length * 10 + 5 : (!t.length ? 3 : 0) - t.length;
      if (run > score) { score = run; best = i; } });
    const before = S.hand.id; if (best >= 0) S.drop(best);
    return [best, T.map(t => t.map(x => x.c).join('')).join('|'), c, S.hand.id !== before, S.fuse.toFixed(2)].join(' '); })()`).then(r => process.env.DEBUG && console.log(d, r));
  await step(sec(0.42));
}
for (let k = 0; k < 4; k++) { await step(sec(0.3)); if (process.env.DEBUG) console.log('idle', k, await js('[__jelly.sprint.fuse.toFixed(2), __jelly.sprint.fuseMax, performance.now().toFixed(0), document.querySelector("#toast").className].join(" ")')); }

ws.close(); chrome.kill(); await sleep(800);
try { rmSync(profile, { recursive: true, force: true }); } catch { }
console.log(`frames: ${frame} (${(frame / FPS).toFixed(1)}s) -> ${outDir}`);
