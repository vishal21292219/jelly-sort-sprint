import { Container, Sprite, Texture, Text } from '../vendor/pixi.min.mjs';
import { anim, tween, E } from './tween.js';

const DPR = Math.min(window.devicePixelRatio || 1, 2);
function cv(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return Texture.from(c); }

let T = null;
function textures() {
  if (T) return T;
  T = {
    dot: cv(32, 32, (g) => { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(.5, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }),
    star: cv(48, 48, (g) => {
      g.translate(24, 24); g.beginPath();
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 9 : 22, a = i * Math.PI / 5 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.fillStyle = '#fff'; g.fill();
    }),
    confetti: cv(16, 26, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(0, 0, 16, 26, 4); g.fill(); }),
  };
  return T;
}

export class FX extends Container {
  constructor() { super(); this.parts = []; this.eventMode = 'none'; }

  spawn(tex, x, y, o) {
    const s = new Sprite(tex); s.anchor.set(.5); s.x = x; s.y = y; s.tint = o.color ?? 0xffffff;
    s.scale.set(o.size ?? 1);
    Object.assign(s, { vx: o.vx, vy: o.vy, g: o.g ?? 900, life: o.life ?? .8, age: 0, vr: o.vr ?? 0, fade: o.fade ?? true, s0: s.scale.x, shrink: o.shrink ?? true, drag: o.drag ?? .98 });
    this.addChild(s); this.parts.push(s);
  }

  burst(x, y, color, n = 16, power = 1) {
    textures();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (180 + Math.random() * 260) * power;
      this.spawn(i % 3 === 0 ? T.star : T.dot, x, y, { color: i % 4 === 0 ? 0xffffff : color, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160, size: .5 + Math.random() * .7, vr: (Math.random() - .5) * 12, life: .55 + Math.random() * .35, g: 700 });
    }
  }

  sparkle(x, y, n = 8) {
    textures();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 120;
      this.spawn(T.star, x, y, { color: 0xfff2a8, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: .35 + Math.random() * .4, g: 0, life: .5, vr: 6 });
    }
  }

  confetti(w, h, palette) {
    textures();
    for (let i = 0; i < 110; i++) {
      const fromLeft = i % 2 === 0;
      this.spawn(T.confetti, fromLeft ? -10 : w + 10, h * .55, {
        color: palette[i % palette.length], vx: (fromLeft ? 1 : -1) * (200 + Math.random() * 420), vy: -(600 + Math.random() * 520),
        size: .5 + Math.random() * .5, g: 820, life: 2.4 + Math.random(), vr: (Math.random() - .5) * 16, fade: false, shrink: false, drag: .985,
      });
    }
  }

  text(x, y, str, { size = 34, color = '#ffffff', stroke = '#ff4f8b', rise = 70, dur = 900 } = {}) {
    const t = new Text({ text: str, style: { fontFamily: 'Fredoka', fontWeight: '700', fontSize: size, fill: color, stroke: { color: stroke, width: size * .2, join: 'round' }, dropShadow: { color: '#5a2a80', alpha: .35, distance: 3, blur: 2, angle: Math.PI / 2 } }, resolution: DPR });
    t.anchor.set(.5); t.x = x; t.y = y; t.scale.set(.2); this.addChild(t);
    tween(t.scale, { x: 1, y: 1 }, 260, E.outBack);
    anim(dur, p => { t.y = y - rise * p; t.alpha = p < .7 ? 1 : 1 - (p - .7) / .3; }, E.outQuad).then(() => t.destroy());
  }

  update(dt) {
    const s = dt / 1000;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.age += s;
      if (p.age >= p.life) { p.destroy(); this.parts.splice(i, 1); continue; }
      p.vx *= p.drag; p.vy = p.vy * p.drag + p.g * s;
      p.x += p.vx * s; p.y += p.vy * s; p.rotation += p.vr * s;
      const k = p.age / p.life;
      if (p.fade) p.alpha = 1 - k * k;
      if (p.shrink) p.scale.set(p.s0 * (1 - k * .6));
      if (p.texture === T.confetti) p.scale.x = p.s0 * Math.cos(p.age * 9 + p.vr);
    }
  }
}

/** Screen shake on a container (restores position). */
export function shake(target, amp = 8, dur = 260) {
  const bx = target.baseX ?? (target.baseX = target.x), by = target.baseY ?? (target.baseY = target.y);
  return anim(dur, p => {
    const k = (1 - p) * amp;
    target.x = bx + (Math.random() - .5) * 2 * k; target.y = by + (Math.random() - .5) * 2 * k;
  }, E.linear).then(() => { target.x = bx; target.y = by; });
}
