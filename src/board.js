import { Container, Sprite, Texture, Graphics } from '../vendor/pixi.min.mjs';
import { COLORS, drawBall, drawMystery, drawTube, drawShadow } from './art.js';
import { anim, tween, E } from './tween.js';

export const CAP = 4;
export const DPR = Math.min(window.devicePixelRatio || 1, 2);
const LIFT = .78; // lift height in ball units above the tube mouth

const texCache = new Map();
function tex(key, make) {
  if (!texCache.has(key)) texCache.set(key, Texture.from(make()));
  return texCache.get(key);
}
export const colorInt = c => parseInt(COLORS[c].slice(1), 16);

/** Renders tubes + jelly balls and plays every animation. Rules live in the mode controllers. */
export class Board extends Container {
  constructor() {
    super();
    this.shelves = new Graphics(); this.addChild(this.shelves);
    this.glow = new Container(); this.addChild(this.glow);
    this.tubeLayer = new Container(); this.addChild(this.tubeLayer);
    this.flyLayer = new Container(); this.addChild(this.flyLayer);
    this.balls = new Map();
    this.tubes = [];
    this.t = 0;
    this.skin = 'jelly';
  }

  /* ---------------- build & layout ---------------- */
  build(state, area) {
    this.state = state;
    const n = state.tubes.length, cap = state.cap || CAP;
    const rows = n <= 6 ? 1 : 2, per = Math.ceil(n / rows);
    const gap = Math.max(10, Math.min(20, area.w * .04));
    let tw = Math.min(72, (area.w - gap * (per - 1) - 24) / per);
    let ball = tw * .86;
    const unit = 1.6 + cap + .55; // per-row height in ball units (lift space + tube)
    const rowGap = 26;
    if (rows * (ball * unit + rowGap) > area.h) { ball = (area.h - rows * rowGap) / rows / unit; tw = ball / .86; }
    const th = ball * cap + ball * .55;
    Object.assign(this, { rows, per, tw, th, ball, gap, cap });

    for (const s of this.balls.values()) s.destroy();
    this.balls.clear();
    this.tubeLayer.removeChildren(); this.glow.removeChildren(); this.flyLayer.removeChildren();
    this.shelves.clear(); this.tubes = [];

    const kb = Math.round(ball * DPR), kt = `${Math.round(tw)}x${Math.round(th)}`;
    this.mysteryTex = tex(`m${kb}`, () => drawMystery(ball * DPR));
    const backT = tex(`tb${kt}`, () => drawTube(tw * DPR, th * DPR, 'back'));
    const frontT = tex(`tf${kt}`, () => drawTube(tw * DPR, th * DPR, 'front'));
    const shadowT = tex(`sh${Math.round(tw)}`, () => drawShadow(tw * DPR));

    const rowH = ball * unit + rowGap;
    const y0 = area.y + (area.h - rows * rowH) / 2;
    for (let r = 0; r < rows; r++) {
      const ids = []; for (let i = r * per; i < Math.min(n, (r + 1) * per); i++) ids.push(i);
      const rowW = ids.length * tw + (ids.length - 1) * gap;
      const x0 = area.x + (area.w - rowW) / 2;
      const top = y0 + r * rowH + ball * 1.6;
      const base = top + th;
      const sx = x0 - gap * 1.1, sw = rowW + gap * 2.2;
      this.shelves.roundRect(sx, base + 6, sw, 12, 6).fill({ color: 0xdcb8f0 });
      this.shelves.roundRect(sx, base - 6, sw, 18, 9).fill({ color: 0xffffff });
      this.shelves.roundRect(sx + 6, base - 4, sw - 12, 4, 2).fill({ color: 0xffffff, alpha: .9 });
      ids.forEach((i, idx) => {
        const x = x0 + idx * (tw + gap);
        const c = new Container(); c.x = x; c.y = top;
        const pad = Math.max(2, tw * .045);
        const sh = new Sprite(shadowT); sh.scale.set(1 / DPR); sh.anchor.set(.5); sh.x = tw / 2; sh.y = th + 2;
        const back = new Sprite(backT); back.scale.set(1 / DPR); back.x = back.y = -pad;
        const ballLayer = new Container();
        const front = new Sprite(frontT); front.scale.set(1 / DPR); front.x = front.y = -pad;
        c.addChild(sh, back, ballLayer, front);
        c.eventMode = 'static'; c.cursor = 'pointer';
        c.hitArea = { contains: (px, py) => px > -gap / 2 && px < tw + gap / 2 && py > -ball * 1.7 && py < th + 16 };
        c.on('pointerdown', () => this.onTap && this.onTap(i));
        this.tubeLayer.addChild(c);
        this.tubes[i] = { c, ballLayer, x, top };
      });
    }
    this.sync();
  }

  ballTex(b, face) {
    if (b.hid) return this.mysteryTex;
    const kb = Math.round(this.ball * DPR), skin = this.skin;
    return tex(`b${b.c}${face}${skin}${kb}`, () => drawBall(COLORS[b.c], this.ball * DPR, face, skin));
  }

  makeSprite(b) {
    const s = new Sprite(this.ballTex(b, 'happy'));
    s.anchor.set(.5);
    Object.assign(s, { ball: b, jx: 1, jy: 1, oy: 0, face: 'happy', lifted: false, flying: false, baseY: 0, mood: null });
    this.balls.set(b.id, s);
    return s;
  }

  slotY(k) { return this.th - this.ball * .62 - k * this.ball; }
  liftY() { return -this.ball * LIFT; }
  toWorld(i, ly) { const T = this.tubes[i]; return { x: T.c.x + this.tw / 2, y: T.c.y + ly }; }

  /** Snap every sprite to the state (no animation). */
  sync() {
    const st = this.state;
    st.tubes.forEach((t, i) => {
      const T = this.tubes[i]; if (!T) return;
      t.forEach((b, k) => {
        const s = this.balls.get(b.id) || this.makeSprite(b);
        if (s.parent !== T.ballLayer) T.ballLayer.addChild(s);
        s.flying = false; s.x = this.tw / 2; s.baseY = this.slotY(k); s.oy = 0;
        s.lifted = st.sel === i && k === t.length - 1;
        s.texture = this.ballTex(b, s.lifted ? 'excited' : 'happy'); s.face = s.lifted ? 'excited' : 'happy';
      });
    });
  }

  /* ---------------- selection ---------------- */
  lift(i) {
    const t = this.state.tubes[i]; if (!t.length) return;
    const s = this.balls.get(t[t.length - 1].id); if (!s) return;
    s.oy = s.baseY - this.liftY() + s.oy; s.lifted = true;
    s.mood = 'excited'; s.texture = this.ballTex(s.ball, 'excited'); s.face = 'excited';
    tween(s, { oy: 0 }, 260, E.outBack);
    s.jx = .82; s.jy = 1.22; tween(s, { jx: 1, jy: 1 }, 420, E.outElastic);
  }
  drop(i) {
    const t = this.state.tubes[i]; if (!t.length) return;
    const s = this.balls.get(t[t.length - 1].id); if (!s || !s.lifted) return;
    s.lifted = false; s.oy = this.liftY() + s.oy - s.baseY; s.mood = null;
    tween(s, { oy: 0 }, 260, E.outBounce).then(() => this.squash(s, .7));
  }
  squash(s, amt = 1) {
    s.jx = 1 + .28 * amt; s.jy = 1 - .26 * amt;
    return tween(s, { jx: 1, jy: 1 }, 480, E.outElastic);
  }

  /* ---------------- movement ---------------- */
  /** Fly sprite (already in flyLayer at world x,y) into tube j slot k. */
  async flyInto(s, j, k, delay = 0) {
    const from = { x: s.x, y: s.y };
    const dest = this.toWorld(j, this.liftY());
    const topY = Math.min(from.y, dest.y) - this.ball * .9;
    const cx = (from.x + dest.x) / 2;
    const dist = Math.hypot(dest.x - from.x, dest.y - from.y);
    const dur = 170 + Math.min(150, dist * .35);
    s.rotation = 0;
    const dir = Math.sign(dest.x - from.x) || 1;
    await anim(dur, p => {
      const q = 1 - p;
      s.x = q * q * from.x + 2 * q * p * cx + p * p * dest.x;
      s.y = q * q * from.y + 2 * q * p * topY + p * p * dest.y;
      s.rotation = Math.sin(p * Math.PI) * .35 * dir;
      s.jx = 1 + Math.sin(p * Math.PI) * .08; s.jy = 1 - Math.sin(p * Math.PI) * .06;
    }, E.inOutQuad, delay);
    s.rotation = 0;
    // drop into the tube (behind the front glass)
    const T = this.tubes[j];
    T.ballLayer.addChild(s);
    s.flying = false; s.x = this.tw / 2; s.baseY = this.slotY(k);
    s.oy = this.liftY() - s.baseY; s.jx = .88; s.jy = 1.14;
    await tween(s, { oy: 0 }, 110 + k * -8 + (this.cap - k) * 22, E.inQuad);
    this.onLand && this.onLand(j, k, s);
    s.mood = null; s.texture = this.ballTex(s.ball, 'happy'); s.face = 'happy';
    this.squash(s, 1);
    this.bumpTube(j);
  }

  /** Move ids (top-first) from tube i to tube j whose landing slots start at k0. */
  async move(i, j, ids, k0) {
    const jobs = ids.map((id, n) => {
      const s = this.balls.get(id);
      const ly = s.lifted ? this.liftY() + s.oy : s.baseY + s.oy;
      const w = this.toWorld(i, ly);
      this.flyLayer.addChild(s); s.x = w.x; s.y = w.y; s.flying = true; s.lifted = false; s.oy = 0;
      s.mood = 'excited'; s.texture = this.ballTex(s.ball, 'excited');
      if (n > 0) { // followers hop up to the mouth first
        return anim(90, p => { s.y = w.y + (this.toWorld(i, this.liftY()).y - w.y) * p; }, E.outQuad, n * 55)
          .then(() => this.flyInto(s, j, k0 + n));
      }
      return this.flyInto(s, j, k0 + n);
    });
    await Promise.all(jobs);
  }

  bumpTube(j) {
    const c = this.tubes[j].c, y = this.tubes[j].top;
    anim(220, p => { c.y = y + Math.sin(p * Math.PI) * 3; }, E.linear).then(() => { c.y = y; });
  }

  shakeTube(i) {
    const c = this.tubes[i].c, x = this.tubes[i].x;
    anim(320, p => { c.x = x + Math.sin(p * Math.PI * 6) * 6 * (1 - p); }, E.linear).then(() => { c.x = x; });
    const t = this.state.tubes[i];
    if (t.length) { const s = this.balls.get(t[t.length - 1].id); if (s && !s.ball.hid) { s.mood = 'blink'; s.texture = this.ballTex(s.ball, 'sleep'); setTimeout(() => { s.mood = null; }, 380); } }
  }

  /** A completed tube: jellies cheer in a wave, glow ring. */
  celebrate(i) {
    const t = this.state.tubes[i], T = this.tubes[i];
    t.forEach((b, k) => {
      const s = this.balls.get(b.id); if (!s) return;
      s.mood = 'excited'; s.texture = this.ballTex(b, 'excited');
      const d = (this.cap - 1 - k) * 70;
      anim(380, p => { s.oy = -Math.sin(p * Math.PI) * this.ball * .45; }, E.outQuad, d).then(() => { s.oy = 0; this.squash(s, .6); });
      setTimeout(() => { s.mood = null; }, 1400);
    });
    const g = new Graphics();
    g.roundRect(-6, -6, this.tw + 12, this.th + 12, this.tw / 2 + 6).fill({ color: colorInt(t[0].c), alpha: .55 });
    g.x = T.c.x; g.y = T.c.y; g.alpha = 0; this.glow.addChild(g);
    anim(900, p => { g.alpha = p < .25 ? p / .25 : 1 - (p - .25) / .75; g.scale.set(1 + p * .03); }).then(() => g.destroy());
  }

  /** Mystery jelly wakes up. */
  reveal(b) {
    const s = this.balls.get(b.id); if (!s) return;
    s.jx = .4; s.jy = .4; s.texture = this.ballTex(b, 'excited'); s.mood = 'excited';
    tween(s, { jx: 1, jy: 1 }, 520, E.outElastic);
    setTimeout(() => { s.mood = null; }, 900);
  }

  /** Sprint: tube j pops and empties. */
  async pop(j, onEach) {
    const t = this.state.tubes[j];
    const jobs = t.map((b, k) => {
      const s = this.balls.get(b.id); if (!s) return null;
      s.mood = 'excited'; s.texture = this.ballTex(b, 'excited');
      return anim(160, p => { s.jx = s.jy = 1 + p * .35; }, E.outQuad, k * 60).then(() => {
        const w = this.toWorld(j, s.baseY + s.oy); onEach && onEach(w, b);
        this.balls.delete(b.id); s.destroy();
      });
    });
    await Promise.all(jobs.filter(Boolean));
  }

  cheerAll() {
    for (const s of this.balls.values()) {
      if (s.flying) continue;
      s.mood = 'excited'; s.texture = this.ballTex(s.ball, 'excited');
      const d = Math.random() * 300;
      anim(420, p => { s.oy = -Math.sin(p * Math.PI) * this.ball * .6; }, E.outQuad, d)
        .then(() => anim(420, p => { s.oy = -Math.sin(p * Math.PI) * this.ball * .35; }, E.outQuad))
        .then(() => { s.oy = 0; });
    }
  }

  tubeScreen(i) {
    const T = this.tubes[i]; if (!T) return null;
    const p = T.c.getGlobalPosition();
    return { x: p.x + this.tw / 2, y: p.y, w: this.tw, h: this.th };
  }

  /* ---------------- idle life ---------------- */
  tick(dtMs) {
    this.t += dtMs / 1000;
    for (const s of this.balls.values()) {
      if (s.destroyed) continue;
      const id = s.ball.id;
      const br = s.flying ? 0 : Math.sin(this.t * 2.4 + id * .7) * .022;
      s.scale.set(s.jx * (1 + br) / DPR, s.jy * (1 - br) / DPR);
      if (s.flying) continue;
      if (s.lifted) s.y = this.liftY() + s.oy + Math.sin(this.t * 6) * this.ball * .05;
      else s.y = s.baseY + s.oy;
      if (!s.mood && !s.ball.hid) {
        const want = Math.sin(this.t * 1.3 + id * 2.1) > .985 ? 'blink' : (s.lifted ? 'excited' : 'happy');
        if (s.face !== want) { s.face = want; s.texture = this.ballTex(s.ball, want); }
      }
    }
  }
}
