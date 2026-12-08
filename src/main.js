import { Application, Container } from '../vendor/pixi.min.mjs';
import { Board } from './board.js';
import { FX } from './fx.js';
import { updateTweens } from './tween.js';
import { Classic, PRICE } from './classic.js';
import { Sprint } from './sprint.js';
import { save, initSave, persist, totalStars, todayKey, haptic } from './save.js';
import { sfx, setAudio, setMuted, unlockAudio } from './audio.js';
import { Platform } from './platform.js';
import { COLORS, SKINS, drawBall } from './art.js';
import { dailyLevel, solve } from './gen.js';

const LEVELS = window.LEVELS;
const CHAPTERS = [
  { name: 'Candy Lab', bg: ['#ffd9ec', '#e9d3ff', '#cdbdff'], col: 'linear-gradient(90deg,#ff7eb6,#a77bff)' },
  { name: 'Berry Bay', bg: ['#ffd6de', '#ffc8e4', '#f2b8ff'], col: 'linear-gradient(90deg,#ff5f7e,#ff8ad0)' },
  { name: 'Mint Meadow', bg: ['#d9fbe9', '#cdeffd', '#b9dcff'], col: 'linear-gradient(90deg,#20c997,#4dabf7)' },
  { name: 'Lemon Lane', bg: ['#fff5c9', '#ffe3c2', '#ffcdb8'], col: 'linear-gradient(90deg,#ffb300,#ff7a45)' },
  { name: 'Grape Galaxy', bg: ['#e6dcff', '#d3ccff', '#b7b2ff'], col: 'linear-gradient(90deg,#7c4dff,#4c6ef5)' },
  { name: 'Cocoa Canyon', bg: ['#f7e6da', '#efd5c6', '#e2bfae'], col: 'linear-gradient(90deg,#b0723a,#e8590c)' },
];
const PER_CH = 20;

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

/* ================= Platform + save ================= */
await Platform.init();
Platform.loadingStart();
initSave(Platform.storage);

/* ================= Pixi ================= */
await document.fonts.load('700 20px Fredoka').catch(() => {});
const stageEl = $('#stage');
const pixi = new Application();
await pixi.init({ resizeTo: stageEl, antialias: true, backgroundAlpha: 0, resolution: Math.min(devicePixelRatio || 1, 2), autoDensity: true });
stageEl.appendChild(pixi.canvas);

const world = new Container();
const board = new Board();
const fx = new FX();
world.addChild(board); pixi.stage.addChild(world, fx);

const app = {
  world, board, fx, W: 0, H: 0, hudH: 120, mode: null, ctrl: null, paused: false,
  ui: {
    toast, hideHint,
    setScore: n => { $('#lvlLabel').textContent = n.toLocaleString(); },
    onClassicTap: () => tutorialStep(),
  },
};
const classic = new Classic(app);
const sprint = new Sprint(app);

function measure() {
  app.W = stageEl.clientWidth; app.H = stageEl.clientHeight;
  const hud = $('.hud').getBoundingClientRect(), root = $('#app').getBoundingClientRect();
  app.hudH = hud.bottom - root.top + 8;
  const tools = $('#tools').getBoundingClientRect();
  app.footH = app.mode === 'sprint' ? 24 : root.bottom - tools.top + 10;
}
app.layoutBoard = (state, opts = {}) => {
  measure();
  board.skin = save.skin;
  const top = app.hudH + (opts.topExtra || 0) + (app.mode === 'classic' ? 34 : 0);
  board.build(state, { x: 8, y: top, w: app.W - 16, h: app.H - top - app.footH });
  if (app.mode === 'sprint') sprint.onLayout();
};
window.addEventListener('resize', () => {
  if (!app.ctrl || !$('#play').classList.contains('on')) return;
  if (app.mode === 'classic' && classic.busy) return;
  app.layoutBoard(app.ctrl.state, app.mode === 'sprint' ? { topExtra: 118 } : {});
});

pixi.ticker.add(t => {
  const ms = Math.min(100, t.deltaMS);
  updateTweens(ms); board.tick(ms); fx.update(ms);
  if (!app.paused && app.ctrl) app.ctrl.tick(ms);
  if (app.mode === 'classic') classicHud();
});

/* ================= UI helpers ================= */
function show(id) {
  $$('.screen').forEach(s => s.classList.toggle('on', s.id === id));
  stageEl.classList.toggle('on', id === 'play');
}
function modal(id, on = true) { $('#' + id).classList.toggle('on', on); }
$$('[data-close]').forEach(b => b.onclick = () => { sfx.ui(); b.closest('.modal').classList.remove('on'); refresh(); });
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 1700);
}
function hint(text) { $('#hint').innerHTML = text ? `<span>${text}</span>` : ''; $('#hint').classList.toggle('on', !!text); }
function hideHint() { if (!tut.on) hint(''); }
function setCoins(bump = false) {
  $$('.coins').forEach(e => e.textContent = save.coins.toLocaleString());
  if (bump) $$('.coin-pill').forEach(p => { p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); });
}
function chapterOf(n) { return CHAPTERS[Math.floor((n - 1) / PER_CH) % CHAPTERS.length]; }
function setBg(ch) { const r = document.documentElement.style; ch.bg.forEach((c, i) => r.setProperty(`--bg${i + 1}`, c)); }
const jellyImg = (c, px = 120, face = 'happy') => drawBall(COLORS[c], px, face, save.skin).toDataURL();

function refresh() {
  setCoins();
  $('#classicSub').textContent = `Level ${save.level}`;
  $('#sprintSub').textContent = `Best ${save.sprintBest.toLocaleString()}`;
  const doneToday = save.daily.date === todayKey() && save.daily.done;
  $('#dailySub').textContent = doneToday ? `Done ✓ 🔥${save.streak}` : 'New puzzle!';
  $('#playDaily').querySelector('.badge')?.remove();
  if (!doneToday) $('#playDaily').insertAdjacentHTML('beforeend', '<span class="badge">+60</span>');
  $('#totalStars').textContent = totalStars();
  $('#logoJellies').innerHTML = [0, 1, 2].map(c => `<img alt="" src="${jellyImg(c, 168)}">`).join('');
  const u = $('#undoCount'), tb = $('#tubeCount');
  u.textContent = save.undo > 0 ? save.undo : PRICE.undo; u.classList.toggle('buy', save.undo <= 0);
  tb.textContent = save.tube > 0 ? save.tube : PRICE.tube; tb.classList.toggle('buy', save.tube <= 0);
  $('#bestLine').textContent = save.sprintBest.toLocaleString();
}

/* ================= Classic ================= */
function playClassic(n) {
  app.mode = 'classic'; app.ctrl = classic; app.paused = false;
  $('#play').classList.remove('sprint-mode');
  const ch = chapterOf(n); setBg(ch);
  $('#modeTag').textContent = ch.name.toUpperCase(); $('#modeTag').style.background = ch.col;
  $('#lvlLabel').textContent = `Level ${n}`;
  show('play'); refresh();
  const lvl = LEVELS[(n - 1) % LEVELS.length];
  classic.start(lvl, { n });
  Platform.gameplay(true);
  $$('.stars-track .s').forEach(s => s.classList.remove('off'));
  if (n === 1 && !save.tut.classic) startTutorial();
  else hint(lvl.h ? 'Sleepy jellies wake up when they reach the top 😴' : n === 2 ? 'Only the same color stacks — or use an empty tube' : n <= 4 ? 'Faster solve = more stars ⭐' : '');
  if (n > 4 && !lvl.h) hint('');
}

function playDaily() {
  const key = todayKey();
  const lvl = dailyLevel(key);
  if (!lvl) return toast('Daily puzzle unavailable');
  app.mode = 'classic'; app.ctrl = classic; app.paused = false;
  $('#play').classList.remove('sprint-mode');
  setBg(CHAPTERS[4]);
  $('#modeTag').textContent = 'DAILY'; $('#modeTag').style.background = 'linear-gradient(90deg,#9b8cff,#6d5cf6)';
  const d = new Date(); $('#lvlLabel').textContent = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  show('play'); refresh();
  classic.start(lvl, { daily: key });
  Platform.gameplay(true);
  $$('.stars-track .s').forEach(s => s.classList.remove('off'));
  hint(lvl.h ? 'Mystery Daily! Sleepy jellies wake at the top 😴' : 'One puzzle a day — keep your streak 🔥');
}

function classicHud() {
  const c = classic; if (!c.thresholds) return;
  const [a, b] = c.thresholds, t = c.elapsed;
  $('#timerFill').style.transform = `scaleX(${Math.max(0, 1 - t / b)})`;
  const s = $$('.stars-track .s');
  s[0].classList.toggle('off', t > a); s[1].classList.toggle('off', t > b);
}

app.onClassicWin = async ({ stars, coins, time, moves }) => {
  Platform.gameplay(false);
  const daily = classic.meta.daily;
  let earned = coins, title = ['', 'Level Clear!', 'Great Sort!', 'Perfect!'][stars];
  if (daily) {
    const first = !(save.daily.date === daily && save.daily.done);
    if (first) {
      const y = new Date(Date.now() - 864e5); const yk = `${y.getFullYear()}-${y.getMonth() + 1}-${y.getDate()}`;
      save.streak = save.lastDailyDone === yk ? save.streak + 1 : 1;
      save.lastDailyDone = daily; save.daily = { date: daily, done: true };
    } else earned = 0;
    title = `Daily done! 🔥${save.streak}`;
  } else {
    const n = classic.meta.n;
    save.stars[n] = Math.max(save.stars[n] || 0, stars);
    if (n >= save.level) save.level = n + 1;
    if (!save.tut.classic) save.tut.classic = true;
    if (n % PER_CH === 0 && stars === 3) Platform.happytime(); // perfect chapter finale
  }
  save.coins += earned; persist();
  $('#winTitle').textContent = title;
  $('#winTime').textContent = time.toFixed(1) + 's';
  $('#winMoves').textContent = moves;
  $('#winNext .bb-title').textContent = daily ? 'Home' : 'Next Level';
  const st = $$('#winStars i'); st.forEach(e => e.classList.remove('on'));
  $('#winCoins').textContent = '+0';
  modal('winModal');
  st.forEach((e, k) => k < stars && setTimeout(() => { e.classList.add('on'); sfx.star(k); haptic(12); }, 350 + k * 260));
  const t0 = performance.now(), dur = 700, delay = 350 + stars * 260;
  setTimeout(function step() {
    const p = Math.min(1, (performance.now() - t0 - delay) / dur);
    $('#winCoins').textContent = '+' + Math.round(earned * Math.max(0, p));
    if (p < 1) requestAnimationFrame(step); else { setCoins(true); if (earned) sfx.coin(); }
  }, delay);
};
$('#winNext').onclick = async () => {
  sfx.ui(); modal('winModal', false);
  if (classic.meta.daily) return goHome();
  const n = classic.meta.n + 1;
  if (n > 6 && (n - 1) % 3 === 0) await Platform.midgame(); // between levels only; SDK enforces its own cooldown
  playClassic(n);
};
$('#winMap').onclick = () => { sfx.ui(); modal('winModal', false); openMap(); };
$('#winShare').onclick = () => share(classic.meta.daily
  ? `I solved today's Jelly Sort daily in ${classic.elapsed.toFixed(1)}s 🔥${save.streak} streak. Your turn!`
  : `I cleared Jelly Sort level ${classic.meta.n} in ${classic.elapsed.toFixed(1)}s ⭐ Can you beat it?`);

/* Rewarded ad: only offered when the player is out of a booster AND can't afford it. Optional, clearly labelled. */
const REWARD = { undo: { ico: '↩️', name: 'Undo' }, tube: { ico: '🧪', name: 'Extra Tube' } };
let rewardKind = null;
app.ui.offerReward = kind => {
  if (!Platform.hasAds) return false;
  rewardKind = kind;
  $('#rewardIco').textContent = REWARD[kind].ico;
  $('#rewardTxt').textContent = `Out of coins! Watch a short video to get 1 free ${REWARD[kind].name}?`;
  $('#rewardWatch').disabled = false;
  freeze(); modal('rewardModal'); sfx.ui();
  return true;
};
$('#rewardNo').onclick = () => { sfx.ui(); modal('rewardModal', false); thaw(); rewardKind = null; };
$('#rewardWatch').onclick = async () => {
  const kind = rewardKind; if (!kind) return;
  $('#rewardWatch').disabled = true;
  const ok = await Platform.rewarded();
  modal('rewardModal', false); thaw(); rewardKind = null;
  if (!ok) { toast('Video unavailable right now — try again later'); return; }
  save[kind]++; persist(); sfx.reveal(); toast(`+1 ${REWARD[kind].name}!`);
  kind === 'undo' ? classic.undo() : classic.addTube();
  refresh();
};

$('#undoBtn').onclick = () => { classic.undo(); refresh(); };
$('#tubeBtn').onclick = () => { classic.addTube(); refresh(); };
$('#restartBtn').onclick = () => { if (classic.busy) return; sfx.ui(); classic.meta.daily ? playDaily() : playClassic(classic.meta.n); };

/* ================= Tutorial (level 1) ================= */
const tut = { on: false, path: null };
function startTutorial() {
  tut.on = true; tut.next = null;
  setTimeout(tutorialStep, 80);
}
function pointAt(i, below = .3) {
  const r = board.tubeScreen(i); if (!r) return;
  const p = $('#pointer');
  p.style.left = (r.x - 14) + 'px'; p.style.top = (r.y + r.h * below) + 'px'; p.classList.add('on');
}
/** Points at the solver's next best move from the *current* board, so it adapts if the player improvises. */
function tutorialStep() {
  if (!tut.on || classic.busy) return;
  if (classic.moves >= 3) {
    tut.on = false; $('#pointer').classList.remove('on');
    hint('You got it! One color per tube 🎉'); setTimeout(() => !tut.on && hint(''), 2600); return;
  }
  const st = classic.state;
  if (st.sel === -1 || !tut.next) {
    const path = solve(st.tubes.map(t => t.map(b => String.fromCharCode(97 + b.c))));
    tut.next = path && path[0];
  }
  if (!tut.next) return;
  const [i, j] = tut.next;
  if (st.sel === i) { pointAt(j); hint('Now tap where it should go'); }
  else { pointAt(i); hint('Tap a tube to pick up the top jelly'); }
}
app.ui.onClassicMoved = () => { tut.next = null; tutorialStep(); };

/* ================= Sprint ================= */
function playSprint() {
  if (!save.tut.sprint) { Platform.gameplay(false); modal('sprintIntro'); return; }
  app.mode = 'sprint'; app.ctrl = sprint; app.paused = false;
  $('#play').classList.add('sprint-mode');
  setBg(CHAPTERS[1]);
  $('#modeTag').textContent = 'SPRINT'; $('#modeTag').style.background = 'linear-gradient(90deg,#ff5f7e,#ff8a00)';
  show('play'); refresh(); hint('');
  sprint.start();
  Platform.gameplay(true);
}
$('#sprintGo').onclick = () => { sfx.ui(); save.tut.sprint = true; persist(); modal('sprintIntro', false); playSprint(); };
app.onSprintOver = ({ score, newBest, best, coins, clears }) => {
  Platform.gameplay(false);
  if (newBest && score > 0) Platform.happytime();
  save.sprintBest = best; save.coins += coins; persist();
  $('#overScore').textContent = score.toLocaleString();
  $('#overBest').classList.toggle('on', newBest && score > 0);
  $('#overBestVal').textContent = best.toLocaleString();
  $('#overClears').textContent = clears;
  $('#overCoins').textContent = '+' + coins;
  modal('overModal'); setCoins(true); if (coins) sfx.coin();
  if (newBest && score > 0) fx.confetti(app.W, app.H, [0xff4757, 0xffd32a, 0xff9f43, 0xf472b6]);
};
$('#overRetry').onclick = async () => { sfx.ui(); modal('overModal', false); sprint.stop(); await Platform.midgame(); playSprint(); };
$('#overHome').onclick = () => { sfx.ui(); modal('overModal', false); goHome(); };
$('#overShare').onclick = () => share(`I scored ${sprint.score.toLocaleString()} in Jelly Sort Sprint ⚡ Beat that!`);

/* ================= Pause / navigation ================= */
let pausedAt = 0;
function freeze() { if (app.paused) return false; app.paused = true; pausedAt = performance.now(); return true; }
function thaw() {
  if (!app.paused) return; app.paused = false;
  if (app.mode === 'classic' && classic.startT) classic.startT += performance.now() - pausedAt;
}
$('#pauseBtn').onclick = () => { sfx.ui(); freeze(); Platform.gameplay(false); modal('pauseModal'); };
$('#resumeBtn').onclick = () => { sfx.ui(); modal('pauseModal', false); thaw(); Platform.gameplay(true); };
$('#pauseRestart').onclick = () => {
  sfx.ui(); modal('pauseModal', false); app.paused = false;
  if (app.mode === 'sprint') { sprint.stop(); playSprint(); } else classic.meta.daily ? playDaily() : playClassic(classic.meta.n);
};
$('#pauseHome').onclick = () => { sfx.ui(); modal('pauseModal', false); goHome(); };
function goHome() {
  Platform.gameplay(false);
  if (app.mode === 'sprint') sprint.stop();
  app.mode = null; app.ctrl = null; app.paused = false; tut.on = false;
  $('#pointer').classList.remove('on'); hint('');
  setBg(CHAPTERS[0]); refresh(); show('home');
}

/* ================= Map ================= */
function openMap() {
  Platform.gameplay(false);
  setBg(CHAPTERS[0]);
  const box = $('#mapScroll'); box.innerHTML = '';
  CHAPTERS.forEach((ch, ci) => {
    const first = ci * PER_CH + 1, got = Array.from({ length: PER_CH }, (_, k) => save.stars[first + k] || 0).reduce((a, b) => a + b, 0);
    box.insertAdjacentHTML('beforeend', `<div class="chapter" style="background:${ch.col}">${ch.name}<small>⭐ ${got}/${PER_CH * 3}</small></div>`);
    const nodes = document.createElement('div'); nodes.className = 'nodes';
    for (let k = 0; k < PER_CH; k++) {
      const n = first + k, st = save.stars[n] || 0;
      const b = document.createElement('button');
      b.className = 'node' + (n < save.level ? ' done' : n === save.level ? ' cur' : ' locked') + (LEVELS[(n - 1) % LEVELS.length].h ? ' mys' : '');
      b.style.marginLeft = `calc(${50 + Math.sin(k * .85) * 30}% - 33px)`;
      b.innerHTML = (n > save.level ? '🔒' : n) + (st ? `<span class="ns">${'★'.repeat(st)}</span>` : '');
      b.onclick = () => { if (n > save.level) { sfx.bad(); return toast('Finish earlier levels first'); } sfx.ui(); playClassic(n); };
      nodes.appendChild(b);
    }
    box.appendChild(nodes);
  });
  show('map'); setCoins();
  requestAnimationFrame(() => { const cur = box.querySelector('.cur'); if (cur) box.scrollTop = cur.offsetTop - box.clientHeight / 2; });
}
$('#mapBack').onclick = () => { sfx.ui(); goHome(); };

/* ================= Shop & settings ================= */
function renderShop() {
  $('#skins').innerHTML = SKINS.map(s => {
    const own = save.owned.includes(s.id), eq = save.skin === s.id;
    const imgs = [0, 7, 2].map(c => `<img alt="" src="${drawBall(COLORS[c], 112, 'happy', s.id).toDataURL()}">`).join('');
    const btn = eq ? '<button class="eq">Equipped</button>' : own ? `<button class="own" data-eq="${s.id}">Use</button>` : `<button data-buy="${s.id}"><span class="coin" style="width:14px;height:14px;vertical-align:-2px"></span> ${s.price}</button>`;
    return `<div class="skin${eq ? ' eq' : ''}"><div class="imgs">${imgs}</div><b>${s.name}</b>${btn}</div>`;
  }).join('');
  $$('#skins [data-eq]').forEach(b => b.onclick = () => { save.skin = b.dataset.eq; persist(); sfx.reveal(); renderShop(); refresh(); });
  $$('#skins [data-buy]').forEach(b => b.onclick = () => {
    const s = SKINS.find(x => x.id === b.dataset.buy);
    if (save.coins < s.price) { sfx.bad(); return toast(`Need ${s.price - save.coins} more coins`); }
    save.coins -= s.price; save.owned.push(s.id); save.skin = s.id; persist();
    sfx.win(); setCoins(true); renderShop(); refresh(); toast(`${s.name} unlocked! 🎉`);
  });
}
$('#shopBtn').onclick = () => { sfx.ui(); renderShop(); setCoins(); modal('shopModal'); };
$('#settingsBtn').onclick = () => {
  sfx.ui();
  $('#setSound').checked = save.sound; $('#setMusic').checked = save.music; $('#setHaptics').checked = save.haptics;
  modal('settingsModal');
};
$('#setSound').onchange = e => { save.sound = e.target.checked; setAudio({ sound: save.sound }); persist(); sfx.ui(); };
$('#setMusic').onchange = e => { save.music = e.target.checked; setAudio({ music: save.music }); persist(); };
$('#setHaptics').onchange = e => { save.haptics = e.target.checked; persist(); haptic(20); };

/* ================= Home wiring ================= */
$('#playClassic').onclick = () => { sfx.ui(); playClassic(save.level); };
$('#playSprint').onclick = () => { sfx.ui(); playSprint(); };
$('#playDaily').onclick = () => { sfx.ui(); playDaily(); };
$('#openMap').onclick = () => { sfx.ui(); openMap(); };

async function share(text) {
  const url = location.origin + location.pathname;
  try {
    if (navigator.share) await navigator.share({ title: 'Jelly Sort Sprint', text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); toast('Link copied!'); }
  } catch { }
}

setAudio({ sound: save.sound, music: save.music });
setMuted(Platform.sdkMuted);
Platform.onSettings(() => setMuted(Platform.sdkMuted));
// Ads: freeze the game + silence; restore afterwards (respecting the portal mute setting).
let adFroze = false;
Platform.bind({
  pause: () => { adFroze = freeze(); },
  resume: () => { if (adFroze) thaw(); adFroze = false; },
  mute: on => setMuted(on || Platform.sdkMuted),
});
const unlock = () => unlockAudio();
window.addEventListener('pointerdown', unlock, { once: true });
window.addEventListener('touchend', unlock, { once: true }); // iOS needs resume() inside a touchend/click
if (!Platform.canShare) $$('#winShare, #overShare').forEach(b => b.style.display = 'none');
refresh(); show('home');
Platform.loadingStop();

// test hook for automated play-testing
window.__jelly = {
  app, classic, sprint, save, playClassic, playSprint, playDaily, openMap, solve,
  step(ms = 16) { updateTweens(ms); board.tick(ms); fx.update(ms); if (!app.paused && app.ctrl) app.ctrl.tick(ms); },
  // deterministic capture (tools/record.mjs): stop the rAF ticker, then advance + render exactly `ms` per frame
  manual() { pixi.ticker.stop(); },
  frame(ms) { this.step(ms); if (app.mode === 'classic') classicHud(); pixi.renderer.render(pixi.stage); },
};
