import { CAP, colorInt } from './board.js';
import { sfx } from './audio.js';
import { save, persist, haptic } from './save.js';
import { shake } from './fx.js';
import { wait } from './tween.js';

const PRAISE = ['Sweet!', 'Yummy!', 'Juicy!', 'Sugar rush!', 'Delicious!', 'Jelly-tastic!'];
export const PRICE = { undo: 40, tube: 80 };

/** Classic sort puzzle. A level = { t: ['abca',...], m: solverMoves, h: mystery }. */
export class Classic {
  constructor(app) { this.app = app; }

  start(level, meta) {
    let uid = 0;
    const tubes = level.t.map(s => [...s].map((ch, i, arr) => ({ c: ch.charCodeAt(0) - 97, id: ++uid, hid: !!level.h && i < arr.length - 1 && i % 2 === 0 })));
    this.meta = meta; // { n, daily }
    this.colors = new Set(tubes.flat().map(b => b.c)).size;
    this.par = level.m;
    this.state = { tubes, sel: -1, cap: CAP };
    Object.assign(this, { hist: [], moves: 0, startT: 0, elapsed: 0, extra: false, lastDone: -1e9, combo: 0, bonus: 0, won: false, busy: false, uid });
    this.thresholds = [Math.round(level.m * 1.4 + 6), Math.round(level.m * 2.4 + 12)];
    this.app.layoutBoard(this.state);
    this.app.board.onTap = i => this.tap(i);
    this.app.board.onLand = (j, k) => { sfx.land(k); haptic(8); };
  }

  stars() { const t = this.elapsed; return t <= this.thresholds[0] ? 3 : t <= this.thresholds[1] ? 2 : 1; }

  tick() {
    if (this.startT && !this.won) this.elapsed = (performance.now() - this.startT) / 1000;
  }

  /* ---------- rules ---------- */
  top(t) { return t[t.length - 1]; }
  isDone(t) { return t.length === CAP && t.every(b => !b.hid && b.c === t[0].c); }
  run(t) {
    if (!t.length) return 0;
    const c = this.top(t).c; let k = 0;
    for (let i = t.length - 1; i >= 0 && !t[i].hid && t[i].c === c; i--) k++;
    return k;
  }
  can(i, j) {
    const T = this.state.tubes, a = T[i], b = T[j];
    if (i === j || !a.length || this.isDone(a) || b.length >= CAP) return false;
    return !b.length || this.top(b).c === this.top(a).c;
  }
  anyMove() {
    const n = this.state.tubes.length;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (this.can(i, j)) return true;
    return false;
  }
  isWon() { return this.state.tubes.every(t => !t.length || this.isDone(t)); }

  /* ---------- input ---------- */
  tap(i) {
    if (this.won || this.busy) return;
    const st = this.state, B = this.app.board;
    this.app.ui.hideHint && this.app.ui.hideHint();
    if (st.sel === -1) {
      const t = st.tubes[i];
      if (!t.length || this.isDone(t)) { B.shakeTube(i); sfx.bad(); haptic(15); return; }
      st.sel = i; B.lift(i); sfx.pick(); haptic(6);
    } else if (st.sel === i) {
      st.sel = -1; B.drop(i);
    } else if (this.can(st.sel, i)) {
      this.move(st.sel, i);
    } else {
      const t = st.tubes[i];
      B.shakeTube(i); sfx.bad(); haptic(15);
      if (t.length && !this.isDone(t)) { B.drop(st.sel); st.sel = i; B.lift(i); }
    }
    this.app.ui.onClassicTap && this.app.ui.onClassicTap(i);
  }

  async move(i, j) {
    const st = this.state, B = this.app.board;
    if (!this.startT) this.startT = performance.now();
    const a = st.tubes[i], b = st.tubes[j];
    const n = Math.min(this.run(a), CAP - b.length);
    this.hist.push(JSON.stringify(st.tubes));
    const moved = a.splice(a.length - n, n).reverse(); // top-first
    const k0 = b.length;
    b.push(...moved);
    st.sel = -1; this.moves++;
    this.busy = true;
    const revealB = a.length && this.top(a).hid ? this.top(a) : null;
    if (revealB) revealB.hid = false;
    const flight = B.move(i, j, moved.map(m => m.id), k0);
    if (revealB) setTimeout(() => { B.reveal(revealB); sfx.reveal(); const w = B.toWorld(i, B.slotY(a.length - 1)); this.app.fx.sparkle(w.x, w.y, 10); }, 140);
    await flight;
    this.busy = false;
    // a full tube of one true colour wakes any sleepers inside it, so it can never soft-lock
    if (b.length === CAP && b.every(x => x.c === b[0].c) && b.some(x => x.hid)) {
      b.forEach(x => { if (x.hid) { x.hid = false; B.reveal(x); } });
      sfx.reveal();
    }
    if (this.isDone(b)) this.completed(j);
    if (this.isWon()) return this.win();
    this.app.ui.onClassicMoved && this.app.ui.onClassicMoved();
    if (!this.anyMove()) this.app.ui.toast(this.extra ? 'Stuck! Try Undo' : 'Stuck! Undo or add a tube');
  }

  completed(j) {
    const B = this.app.board, now = performance.now();
    this.combo = now - this.lastDone < 6000 ? this.combo + 1 : 1;
    this.lastDone = now;
    const gain = this.combo > 1 ? this.combo * 2 : 1;
    this.bonus += gain;
    B.celebrate(j);
    sfx.complete(this.combo); haptic(25);
    const w = B.toWorld(j, B.liftY());
    this.app.fx.burst(w.x, w.y + B.ball, colorInt(this.state.tubes[j][0].c), 22);
    const word = this.combo > 1 ? `Combo x${this.combo}!` : PRAISE[Math.floor(Math.random() * PRAISE.length)];
    this.app.fx.text(w.x, w.y - 10, word, { size: this.combo > 1 ? 34 : 28 });
    if (this.combo > 1) shake(this.app.world, 4 + this.combo * 2, 280);
  }

  /* ---------- boosters ---------- */
  spend(kind) {
    if (save[kind] > 0) { save[kind]--; persist(); return true; }
    if (save.coins >= PRICE[kind]) { save.coins -= PRICE[kind]; persist(); sfx.coin(); return true; }
    if (this.app.ui.offerReward?.(kind)) return false; // optional rewarded ad (portal builds only)
    this.app.ui.toast(`Need ${PRICE[kind]} coins`); sfx.bad(); return false;
  }
  undo() {
    if (this.won || this.busy) return;
    if (!this.hist.length) return this.app.ui.toast('Nothing to undo');
    if (!this.spend('undo')) return;
    this.state.tubes = JSON.parse(this.hist.pop()); this.state.sel = -1;
    this.app.layoutBoard(this.state); sfx.ui();
  }
  addTube() {
    if (this.won || this.busy) return;
    if (this.extra) return this.app.ui.toast('Only one extra tube per level');
    if (!this.spend('tube')) return;
    this.extra = true; this.state.tubes.push([]); this.state.sel = -1;
    this.app.layoutBoard(this.state); sfx.reveal();
  }

  async win() {
    this.won = true;
    this.elapsed = this.startT ? (performance.now() - this.startT) / 1000 : 0;
    const stars = this.stars();
    const coins = this.meta.daily ? 60 : 5 + stars * 3 + Math.min(30, this.bonus);
    await wait(450);
    this.app.board.cheerAll(); sfx.win(); haptic([30, 50, 30]);
    this.app.fx.confetti(this.app.W, this.app.H, [0xff4757, 0xffd32a, 0x3b82f6, 0x10b981, 0x8b5cf6, 0xf472b6, 0x22d3ee]);
    await wait(900);
    this.app.onClassicWin({ stars, coins, time: this.elapsed, moves: this.moves });
  }
}
