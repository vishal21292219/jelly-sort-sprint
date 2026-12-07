// Seeded, solver-verified level generation (used for the Daily puzzle; classic levels are pre-baked).
export const CAP = 4;

function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
const key = s => s.map(t => t.join('')).sort().join('|');
const done = s => s.every(t => t.length === 0 || (t.length === CAP && t.every(b => b === t[0])));

export function solve(start, limit = 300000) {
  const seen = new Set(), path = []; let nodes = 0;
  function dfs(s) {
    if (done(s)) return true;
    if (++nodes > limit) return false;
    const k = key(s); if (seen.has(k)) return false; seen.add(k);
    for (let i = 0; i < s.length; i++) {
      const a = s[i]; if (!a.length) continue;
      const c = a[a.length - 1];
      if (a.length === CAP && a.every(b => b === c)) continue;
      for (let j = 0; j < s.length; j++) {
        if (i === j) continue; const b = s[j];
        if (b.length >= CAP || (b.length && b[b.length - 1] !== c)) continue;
        if (!b.length && a.every(x => x === c)) continue;
        const n = s.map(t => t.slice()); n[j].push(n[i].pop());
        path.push([i, j]); if (dfs(n)) return true; path.pop();
      }
    }
    return false;
  }
  return dfs(start) ? path.slice() : null;
}

export function generate(colors, seed, empties = 2) {
  const r = rng(seed);
  for (let tries = 0; tries < 300; tries++) {
    const balls = []; for (let c = 0; c < colors; c++) for (let k = 0; k < CAP; k++) balls.push(c);
    for (let i = balls.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [balls[i], balls[j]] = [balls[j], balls[i]]; }
    const s = []; for (let c = 0; c < colors; c++) s.push(balls.slice(c * CAP, c * CAP + CAP));
    for (let e = 0; e < empties; e++) s.push([]);
    if (s.some(t => t.length === CAP && t.every(b => b === t[0]))) continue;
    const sol = solve(s);
    if (sol && sol.length >= colors * 2) return { t: s.map(t => t.map(c => 'abcdefghijkl'[c]).join('')), m: sol.length, h: 0 };
  }
  return null;
}

export function dailyLevel(dateKey) {
  let h = 2166136261; for (const ch of dateKey) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const lvl = generate(7, h >>> 0);
  if (lvl) lvl.h = (h & 1); // half of the days are mystery days
  return lvl;
}
