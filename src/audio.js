// All sound is synthesized: zero asset weight, no licensing questions.
let ac = null, master = null, musicBus = null, sfxBus = null;
const settings = { sound: true, music: true };
let muted = false; // hard mute: portal ads / portal mute setting — overrides sound+music toggles

function ctx() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ac = new AC();
    master = ac.createGain(); master.gain.value = muted ? 0 : .9; master.connect(ac.destination);
    sfxBus = ac.createGain(); sfxBus.connect(master);
    musicBus = ac.createGain(); musicBus.gain.value = settings.music ? .32 : 0; musicBus.connect(master);
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

function note(freq, { t = 0, dur = .12, type = 'sine', vol = .2, slideTo = null, bus = null, attack = .005 } = {}) {
  const a = ctx(); if (!a) return;
  if ((bus || sfxBus) === sfxBus && !settings.sound) return;
  const t0 = a.currentTime + t, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur * .8);
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(.0008, t0 + dur);
  o.connect(g).connect(bus || sfxBus); o.start(t0); o.stop(t0 + dur + .05);
}
// marimba-ish pluck: fundamental + 4th harmonic, fast decay
function pluck(f, t = 0, vol = .16, bus = null, dur = .35) {
  note(f, { t, dur, type: 'sine', vol, bus });
  note(f * 4, { t, dur: dur * .25, type: 'sine', vol: vol * .25, bus });
}

export const sfx = {
  pick: () => note(620, { dur: .09, type: 'triangle', vol: .14, slideTo: 980 }),
  land: (k = 0) => { note(420 - k * 30, { dur: .14, vol: .24, slideTo: 170 }); note(1800, { dur: .03, type: 'triangle', vol: .03 }); },
  bad: () => { note(180, { dur: .08, type: 'square', vol: .05 }); note(150, { t: .08, dur: .1, type: 'square', vol: .05 }); },
  reveal: () => [1320, 1760, 2349].forEach((f, i) => note(f, { t: i * .04, dur: .12, type: 'triangle', vol: .07 })),
  complete: (combo = 1) => {
    const base = [523.25, 659.25, 783.99, 1046.5];
    const shift = Math.pow(2, Math.min(combo - 1, 6) / 12);
    base.forEach((f, i) => pluck(f * shift, i * .06, .14));
  },
  pop: () => { note(900, { dur: .08, vol: .12, slideTo: 1600 }); note(300, { dur: .1, vol: .1, slideTo: 120 }); },
  coin: () => { note(1318, { dur: .07, type: 'square', vol: .035 }); note(1760, { t: .07, dur: .14, type: 'square', vol: .035 }); },
  star: k => pluck(784 * Math.pow(2, k * 4 / 12), 0, .18, null, .5),
  win: () => [[523, 659, 784], [587, 740, 880], [659, 830, 988, 1318]].forEach((ch, i) => ch.forEach(f => pluck(f, i * .16, .1, null, .7))),
  fail: () => [392, 349, 311, 262].forEach((f, i) => note(f, { t: i * .13, dur: .22, type: 'triangle', vol: .12 })),
  tick: () => note(1500, { dur: .03, type: 'square', vol: .025 }),
  ui: () => note(880, { dur: .05, type: 'triangle', vol: .08 }),
};

// ---- generative background music: soft marimba over I–V–vi–IV ----
const CHORDS = [[261.63, 329.63, 392], [196, 246.94, 293.66], [220, 261.63, 329.63], [174.61, 220, 261.63]];
let musicTimer = null, step = 0, nextT = 0;
function schedule() {
  const a = ctx(); if (!a) return;
  const spb = 60 / 92 / 2; // eighth notes @ 92bpm
  while (nextT < a.currentTime + .3) {
    const bar = Math.floor(step / 8) % 4, ch = CHORDS[bar], s = step % 8;
    const pat = [0, 2, 1, 2, 0, 1, 2, 1];
    if (s !== 5 || Math.random() < .5) pluck(ch[pat[s]] * (s % 4 === 0 ? 1 : 2), nextT - a.currentTime, .05, musicBus, .5);
    if (s === 0) note(ch[0] / 2, { t: nextT - a.currentTime, dur: spb * 7, vol: .05, bus: musicBus, attack: .08 });
    nextT += spb; step++;
  }
}
export function startMusic() {
  const a = ctx(); if (!a || musicTimer) return;
  nextT = a.currentTime + .1; musicTimer = setInterval(schedule, 100);
}
export function setAudio({ sound, music }) {
  if (sound != null) settings.sound = sound;
  if (music != null) { settings.music = music; if (musicBus) musicBus.gain.value = music ? .32 : 0; }
}
/** Silence everything (ads, portal mute) without touching the player's own toggles. */
export function setMuted(on) { muted = !!on; if (master) master.gain.value = muted ? 0 : .9; }
export function unlockAudio() { ctx(); startMusic(); }
