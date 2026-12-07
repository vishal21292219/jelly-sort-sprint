// Tiny promise-based tween engine driven by the Pixi ticker.
const active = new Set();

export const E = {
  linear: t => t,
  inQuad: t => t * t,
  outQuad: t => 1 - (1 - t) * (1 - t),
  inOutQuad: t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  outCubic: t => 1 - Math.pow(1 - t, 3),
  outBack: t => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  outElastic: t => t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI / 3)) + 1,
  outBounce: t => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375;
    return n * (t -= 2.625 / d) * t + .984375;
  },
};

/** Run fn(easedProgress) over dur ms. init() runs once when the delay has passed. */
export function anim(dur, fn, ease = E.outQuad, delay = 0, init = null) {
  return new Promise(res => active.add({ t: -delay, dur: Math.max(1, dur), fn, ease, init, res, started: false }));
}

/** Tween numeric props of obj to target values. Start values are read when the tween begins. */
export function tween(obj, to, dur, ease = E.outQuad, delay = 0) {
  const from = {};
  return anim(dur, p => { for (const k in to) obj[k] = from[k] + (to[k] - from[k]) * p; }, ease, delay,
    () => { for (const k in to) from[k] = obj[k]; });
}

export const wait = ms => anim(ms, () => {}, E.linear);

export function updateTweens(ms) {
  for (const a of active) {
    a.t += ms;
    if (a.t < 0) continue;
    if (!a.started) { a.started = true; try { a.init && a.init(); } catch { } }
    const p = Math.min(1, a.t / a.dur);
    try { a.fn(a.ease(p)); } catch { active.delete(a); a.res(); continue; }
    if (p >= 1) { active.delete(a); a.res(); }
  }
}
