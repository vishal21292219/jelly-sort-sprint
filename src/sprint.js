import { Container, Sprite, Graphics, Text } from '../vendor/pixi.min.mjs';
import { CAP, DPR, colorInt } from './board.js';
import { sfx } from './audio.js';
import { save, haptic } from './save.js';
import { shake } from './fx.js';
import { tween, anim, E, wait } from './tween.js';

const TUBES = 6;

/**
 * Sprint (arcade): jellies arrive one at a time. Tap any tube with room to drop the jelly in.
 * Four of one colour in a tube = POP. A fuse forces a drop if you wait. No room anywhere = game over.
 */
export class Sprint {
  constructor(app) { this.app = app; this.view = new Container(); }

  start() {
    this.uid = 0; this.colors = 3; this.bag = [];
    this.state = { tubes: Array.from({ length: TUBES }, () => []), sel: -1, cap: CAP };
    Object.assign(this, { score: 0, clears: 0, combo: 0, since: 99, fuseMax: 5.5, fuse: 5.5, over: false, hold: null, holdUsed: false, popping: new Set(), lastTick: 0 });
    this.queue = []; this.hand = this.next(); for (let i = 0; i < 3; i++) this.queue.push(this.next());
    this.app.board.onTap = i => this.drop(i);
    this.app.board.onLand = (j, k) => { sfx.land(k); haptic(6); };
    this.app.layoutBoard(this.state, { topExtra: 118 });
    this.app.ui.setScore(0);
  }

  next() {
    if (!this.bag.length) {
      for (let c = 0; c < this.colors; c++) for (let k = 0; k < CAP; k++) this.bag.push(c);
      for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; }
    }
    return { c: this.bag.pop(), id: ++this.uid + 10000, hid: false };
  }

  /* ---------- queue view (rebuilt after every layout) ---------- */
  onLayout() {
    const B = this.app.board, v = this.view;
    v.removeChildren().forEach(c => c.destroy());
    if (!this.app.world.children.includes(v)) this.app.world.addChild(v);
    const ball = B.ball, W = this.app.W;
    const qy = this.app.hudH + 58;
    this.qy = qy; this.hx = W / 2;
    const box = (x, w, label) => {
      const g = new Graphics();
      g.roundRect(x - w / 2, qy - 46, w, 92, 22).fill({ color: 0xffffff, alpha: .72 }).stroke({ color: 0xffffff, width: 3 });
      v.addChild(g);
      const t = new Text({ text: label, style: { fontFamily: 'Fredoka', fontWeight: '700', fontSize: 11, fill: '#9a7cc4', letterSpacing: 2 }, resolution: DPR });
      t.anchor.set(.5, 0); t.x = x; t.y = qy - 42; v.addChild(t);
      return g;
    };
    const holdX = W / 2 - 118, nextX = W / 2 + 122;
    this.holdBox = box(holdX, 76, 'HOLD');
    this.holdBox.eventMode = 'static'; this.holdBox.cursor = 'pointer';
    this.holdBox.on('pointerdown', () => this.swapHold());
    box(nextX, 92, 'NEXT');
    this.fuseRing = new Graphics(); v.addChild(this.fuseRing);
    this.holdX = holdX; this.nextX = nextX;
    this.previewSprites = []; this.holdSprite = null;
    this.handSprite = null;
    this.redrawQueue(true);
  }

  redrawQueue(fresh = false) {
    const B = this.app.board, v = this.view, ball = B.ball;
    // hand (lives in the board's fly layer so it can fly into tubes)
    if (fresh || !this.handSprite || this.handSprite.destroyed) {
      const s = B.makeSprite(this.hand); B.flyLayer.addChild(s);
      s.flying = true; s.x = this.hx; s.y = this.qy + 4; s.jx = s.jy = .2;
      tween(s, { jx: 1.15, jy: 1.15 }, 380, E.outElastic);
      s.mood = 'excited'; s.texture = B.ballTex(this.hand, 'excited');
      this.handSprite = s;
    }
    // previews
    this.previewSprites.forEach(s => s.destroy()); this.previewSprites = [];
    this.queue.forEach((b, n) => {
      const s = new Sprite(B.ballTex(b, 'happy')); s.anchor.set(.5);
      const sc = (n === 0 ? .62 : .46) / DPR;
      s.scale.set(sc); s.x = this.nextX - 26 + n * (ball * .5); s.y = this.qy + 8 + (n === 0 ? 0 : 4);
      if (n === 0) s.x = this.nextX - 22; else s.x = this.nextX + 6 + (n - 1) * ball * .42;
      s.alpha = n === 0 ? 1 : .8;
      v.addChild(s); this.previewSprites.push(s);
    });
    if (this.holdSprite) { this.holdSprite.destroy(); this.holdSprite = null; }
    if (this.hold) {
      const s = new Sprite(B.ballTex(this.hold, this.holdUsed ? 'sleep' : 'happy')); s.anchor.set(.5);
      s.scale.set(.66 / DPR); s.x = this.holdX; s.y = this.qy + 8; s.alpha = this.holdUsed ? .55 : 1;
      v.addChild(s); this.holdSprite = s;
    }
  }

  advance() {
    this.hand = this.queue.shift(); this.queue.push(this.next());
    this.holdUsed = false; this.fuse = this.fuseMax;
    this.redrawQueue(true);
  }

  swapHold() {
    if (this.over || this.holdUsed) { sfx.bad(); return; }
    const B = this.app.board;
    const prevHand = this.hand;
    B.balls.delete(this.handSprite.ball.id); this.handSprite.destroy(); this.handSprite = null;
    if (this.hold) { this.hand = this.hold; this.hold = prevHand; }
    else { this.hold = prevHand; this.hand = this.queue.shift(); this.queue.push(this.next()); }
    this.holdUsed = true; sfx.pick(); haptic(8);
    this.redrawQueue(true);
  }

  /* ---------- play ---------- */
  drop(i, auto = false) {
    if (this.over) return;
    const B = this.app.board, t = this.state.tubes[i];
    if (t.length >= CAP || this.popping.has(i)) { B.shakeTube(i); sfx.bad(); haptic(15); return; }
    const b = this.hand, s = this.handSprite;
    t.push(b); this.since++;
    this.score += 5;
    this.app.ui.setScore(this.score);
    s.mood = 'excited';
    const k = t.length - 1;
    this.advance();
    if (!auto) sfx.pick();
    B.flyInto(s, i, k).then(() => this.landed(i));
  }

  landed(i) {
    if (this.over) return;
    const t = this.state.tubes[i];
    if (t.length === CAP && t.every(b => b.c === t[0].c) && !this.popping.has(i)) this.clear(i);
    else this.checkOver();
  }

  async clear(i) {
    const B = this.app.board, fx = this.app.fx;
    this.popping.add(i);
    this.combo = this.since <= 3 ? this.combo + 1 : 1;
    this.since = 0; this.clears++;
    const pts = 100 * this.combo;
    this.score += pts; this.app.ui.setScore(this.score);
    const color = colorInt(this.state.tubes[i][0].c);
    B.celebrate(i); sfx.complete(this.combo); haptic(25);
    const w = B.toWorld(i, B.liftY());
    fx.text(w.x, w.y, this.combo > 1 ? `x${this.combo} +${pts}` : `+${pts}`, { size: this.combo > 1 ? 34 : 28 });
    if (this.combo > 1) shake(this.app.world, 4 + this.combo * 2, 260);
    await wait(420);
    await B.pop(i, (pos) => { fx.burst(pos.x, pos.y, color, 9, .8); sfx.pop(); });
    this.state.tubes[i] = [];
    this.popping.delete(i);
    if (this.state.tubes.every(t => !t.length)) {
      this.score += 500; this.app.ui.setScore(this.score);
      fx.text(this.app.W / 2, this.app.H * .45, 'CLEAN SWEEP +500', { size: 30, stroke: '#7c4dff' });
    }
    if (this.clears % 4 === 0) this.levelUp();
  }

  levelUp() {
    const was = this.colors;
    this.colors = Math.min(6, this.colors + 1);
    this.fuseMax = Math.max(2, this.fuseMax - .4);
    this.app.fx.text(this.app.W / 2, this.app.H * .42, this.colors > was ? 'New jelly! Faster!' : 'Faster!', { size: 32, stroke: '#ff8a00' });
    sfx.reveal();
  }

  checkOver() {
    const full = this.state.tubes.every((t, i) => t.length >= CAP && !this.popping.has(i));
    if (full) this.gameOver();
  }

  autoDrop() {
    const T = this.state.tubes;
    const open = T.map((t, i) => i).filter(i => T[i].length < CAP && !this.popping.has(i));
    if (!open.length) return this.gameOver();
    const match = open.filter(i => T[i].length && T[i][T[i].length - 1].c === this.hand.c);
    const pick = (match.length ? match : open)[Math.floor(Math.random() * (match.length || open.length))];
    this.app.ui.toast('Too slow! 🔥');
    this.drop(pick, true);
  }

  tick(dtMs) {
    if (this.over || !this.handSprite || this.handSprite.destroyed) return;
    const dt = dtMs / 1000;
    this.fuse -= dt;
    const s = this.handSprite;
    s.y = this.qy + 4 + Math.sin(performance.now() / 160) * 3;
    const p = Math.max(0, this.fuse / this.fuseMax);
    const r = this.app.board.ball * .78, g = this.fuseRing;
    const col = p > .5 ? 0x4ade80 : p > .25 ? 0xffb020 : 0xff4757;
    g.clear();
    g.circle(this.hx, this.qy + 4, r).stroke({ color: 0xffffff, width: 7, alpha: .8 });
    g.moveTo(this.hx, this.qy + 4 - r);
    g.arc(this.hx, this.qy + 4, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p).stroke({ color: col, width: 5, cap: 'round' });
    if (p < .3) {
      const q = Math.floor(this.fuse * 4);
      if (q !== this.lastTick) { this.lastTick = q; sfx.tick(); }
    }
    if (this.fuse <= 0) this.autoDrop();
  }

  async gameOver() {
    if (this.over) return;
    this.over = true;
    const B = this.app.board;
    sfx.fail(); haptic([40, 60, 40]);
    shake(this.app.world, 10, 400);
    for (const s of B.balls.values()) { s.mood = 'sleep'; s.texture = B.ballTex(s.ball, 'sleep'); }
    this.fuseRing.clear();
    await wait(1100);
    const best = Math.max(save.sprintBest, this.score);
    this.app.onSprintOver({ score: this.score, newBest: this.score > save.sprintBest, best, coins: Math.floor(this.score / 40), clears: this.clears });
  }

  stop() { this.over = true; this.view.removeChildren().forEach(c => c.destroy()); }
}
