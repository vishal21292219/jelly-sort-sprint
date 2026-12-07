// Procedural art for "Jelly Lab": every sprite is drawn once to a canvas, then used as a GPU texture.
export const COLORS = [
  '#ff4757', '#ffd32a', '#3b82f6', '#10b981', '#8b5cf6', '#ff9f43',
  '#22d3ee', '#f472b6', '#f8fafc', '#a3e635', '#b0723a', '#475569',
];

const hexToRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const mix = (h, t, a) => { const c = hexToRgb(h), d = hexToRgb(t); return `rgb(${c.map((v, i) => Math.round(v + (d[i] - v) * a)).join(',')})`; };
const lighten = (h, a) => mix(h, '#ffffff', a);
const darken = (h, a) => mix(h, '#1b1030', a);

function canvas(w, h) {
  const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h);
  return [c, c.getContext('2d')];
}

/**
 * Jelly ball with a face.
 * face: 'happy' | 'excited' | 'blink' | 'sleep'
 */
export const SKINS = [
  { id: 'jelly', name: 'Jelly', price: 0 },
  { id: 'gumdrop', name: 'Gumdrop', price: 300 },
  { id: 'kitty', name: 'Kitty', price: 600 },
  { id: 'bunny', name: 'Bunny', price: 900 },
];

export function drawBall(hex, px, face = 'happy', skin = 'jelly') {
  const [c, g] = canvas(px, px);
  const light = hex === '#f8fafc';
  let r = px * 0.46, cx = px / 2, cy = px / 2;
  if (skin === 'kitty') { r = px * .41; cy = px * .54; }
  if (skin === 'bunny') { r = px * .38; cy = px * .59; }
  // ears are drawn behind the body
  if (skin === 'kitty') {
    for (const s of [-1, 1]) {
      g.fillStyle = darken(hex, .12); g.beginPath();
      g.moveTo(cx + s * r * .95, cy - r * .2); g.lineTo(cx + s * r * .78, cy - r * 1.22); g.lineTo(cx + s * r * .2, cy - r * .8); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,150,190,.8)'; g.beginPath();
      g.moveTo(cx + s * r * .78, cy - r * .45); g.lineTo(cx + s * r * .72, cy - r * 1.0); g.lineTo(cx + s * r * .38, cy - r * .75); g.closePath(); g.fill();
    }
  }
  if (skin === 'bunny') {
    for (const s of [-1, 1]) {
      g.save(); g.translate(cx + s * r * .45, cy - r * 1.05); g.rotate(s * .18);
      g.fillStyle = darken(hex, .1); g.beginPath(); g.ellipse(0, 0, r * .26, r * .62, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,160,200,.8)'; g.beginPath(); g.ellipse(0, r * .05, r * .13, r * .45, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  }
  // body
  let gr = g.createRadialGradient(cx - r * .3, cy - r * .35, r * .1, cx, cy, r);
  gr.addColorStop(0, lighten(hex, .45)); gr.addColorStop(.55, hex); gr.addColorStop(1, darken(hex, light ? .18 : .32));
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  // subsurface glow at bottom
  gr = g.createRadialGradient(cx, cy + r * .75, 0, cx, cy + r * .75, r * .8);
  gr.addColorStop(0, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip(); g.fillStyle = gr; g.fillRect(0, 0, px, px); g.restore();
  // rim
  g.lineWidth = Math.max(1, px * .025); g.strokeStyle = darken(hex, light ? .3 : .45);
  g.globalAlpha = .55; g.beginPath(); g.arc(cx, cy, r - g.lineWidth / 2, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
  // specular
  g.save(); g.translate(cx - r * .38, cy - r * .48); g.rotate(-.55);
  g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(0, 0, r * .26, r * .13, 0, 0, Math.PI * 2); g.fill(); g.restore();
  g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(cx - r * .05, cy - r * .66, r * .055, 0, Math.PI * 2); g.fill();
  if (skin === 'gumdrop') { // sugar crystals
    let s = 7; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
    for (let i = 0; i < 70; i++) {
      const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * r;
      g.fillStyle = `rgba(255,255,255,${.35 + rnd() * .45})`;
      g.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r * .06, r * .06);
    }
    g.restore();
  }
  if (skin === 'kitty') { // whiskers
    g.strokeStyle = 'rgba(36,22,61,.55)'; g.lineWidth = r * .035; g.lineCap = 'round';
    for (const s of [-1, 1]) for (const dy of [-.04, .08]) {
      g.beginPath(); g.moveTo(cx + s * r * .62, cy + r * (.26 + dy)); g.lineTo(cx + s * r * .98, cy + r * (.2 + dy * 2)); g.stroke();
    }
  }

  // face
  const ink = '#24163d', ey = cy + r * .08, ex = r * .3;
  if (face === 'sleep') {
    g.strokeStyle = ink; g.lineWidth = r * .07; g.lineCap = 'round';
    for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * ex, ey - r * .02, r * .11, .15 * Math.PI, .85 * Math.PI); g.stroke(); }
  } else if (face === 'blink') {
    g.strokeStyle = ink; g.lineWidth = r * .07; g.lineCap = 'round';
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * ex - r * .1, ey); g.lineTo(cx + s * ex + r * .1, ey); g.stroke(); }
  } else {
    const eh = face === 'excited' ? r * .2 : r * .16, ew = face === 'excited' ? r * .14 : r * .11;
    for (const s of [-1, 1]) {
      g.fillStyle = ink; g.beginPath(); g.ellipse(cx + s * ex, ey, ew, eh, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(cx + s * ex - ew * .3, ey - eh * .4, ew * .42, 0, Math.PI * 2); g.fill();
    }
  }
  // cheeks
  g.fillStyle = 'rgba(255,120,160,.38)';
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * r * .55, cy + r * .32, r * .13, r * .08, 0, 0, Math.PI * 2); g.fill(); }
  // mouth
  g.strokeStyle = ink; g.lineWidth = r * .065; g.lineCap = 'round';
  g.beginPath();
  if (face === 'excited') { g.fillStyle = '#7a1f3d'; g.ellipse(cx, cy + r * .38, r * .12, r * .1, 0, 0, Math.PI); g.fill(); }
  else if (face === 'sleep') { g.arc(cx, cy + r * .38, r * .05, 0, Math.PI * 2); g.stroke(); }
  else { g.arc(cx, cy + r * .26, r * .12, .2 * Math.PI, .8 * Math.PI); g.stroke(); }
  return c;
}

/** Sleeping mystery jelly (color unknown). */
export function drawMystery(px) {
  const c = drawBall('#9c8fbf', px, 'sleep');
  const g = c.getContext('2d');
  // candy-wrapper stripes: a mystery jelly can never be mistaken for a colour
  g.save(); g.beginPath(); g.arc(px / 2, px / 2, px * .44, 0, Math.PI * 2); g.clip();
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,255,255,.28)';
  for (let x = -px; x < px * 2; x += px * .22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + px * .1, 0); g.lineTo(x + px * .1 - px, px); g.lineTo(x - px, px); g.fill(); }
  g.restore();
  g.fillStyle = 'rgba(255,255,255,.9)'; g.font = `700 ${px * .2}px Fredoka, sans-serif`;
  g.fillText('z', px * .72, px * .24); g.font = `700 ${px * .14}px Fredoka, sans-serif`; g.fillText('z', px * .84, px * .12);
  return c;
}

/** Glass tube split into back (behind balls) and front (highlights over balls). */
export function drawTube(w, h, part) {
  const lw = Math.max(2, w * .045), pad = lw;
  const [c, g] = canvas(w + pad * 2, h + pad * 2);
  g.translate(pad, pad);
  const R = w / 2;
  const path = () => {
    g.beginPath(); g.moveTo(0, R * .25); g.lineTo(0, h - R); g.arc(R, h - R, R, Math.PI, 0, true);
    g.lineTo(w, R * .25);
  };
  if (part === 'back') {
    path(); g.closePath();
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, 'rgba(255,255,255,.42)'); gr.addColorStop(.5, 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(255,255,255,.36)');
    g.fillStyle = gr; g.fill();
  } else {
    // outline
    path(); g.lineWidth = lw; g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineJoin = 'round'; g.stroke();
    // rim lip
    g.beginPath(); g.ellipse(R, R * .25, R + lw * .2, R * .16, 0, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = lw; g.stroke();
    // left glint
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(255,255,255,.0)'); gr.addColorStop(.15, 'rgba(255,255,255,.75)'); gr.addColorStop(.8, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; roundRect(g, w * .14, R * .6, w * .1, h - R * 1.4, w * .05); g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)'; roundRect(g, w * .78, R * .9, w * .05, h * .45, w * .025); g.fill();
  }
  return c;
}

export function drawShadow(w) {
  const [c, g] = canvas(w * 1.4, w * .4);
  const gr = g.createRadialGradient(c.width / 2, c.height / 2, 0, c.width / 2, c.height / 2, c.width / 2);
  gr.addColorStop(0, 'rgba(90,40,120,.35)'); gr.addColorStop(1, 'rgba(90,40,120,0)');
  g.fillStyle = gr; g.save(); g.scale(1, c.height / c.width); g.translate(0, (c.width - c.height) / 2 * 0);
  g.beginPath(); g.arc(c.width / 2, c.width / 2, c.width / 2, 0, Math.PI * 2); g.fill(); g.restore();
  return c;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
