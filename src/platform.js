// Portal abstraction. Today: CrazyGames SDK v3. Everywhere else (GitHub Pages, file://) it is a no-op
// and storage falls back to localStorage, so the web build behaves exactly as before.
//
// Enabled when window.JELLY_PLATFORM === 'crazygames' (set by tools/build-crazygames.mjs) or with ?cg in the URL.
const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
const want = (window.JELLY_PLATFORM || (new URLSearchParams(location.search).has('cg') ? 'crazygames' : '')) === 'crazygames';

let sdk = null;          // window.CrazyGames.SDK once usable
let playing = false;     // dedupe gameplayStart/Stop
const hooks = { pause: () => {}, resume: () => {}, mute: () => {} };
const settingsListeners = [];

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
}
const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));
const safe = (fn) => { try { return fn(); } catch (e) { console.warn('[platform]', e); } };

export const Platform = {
  name: 'web',
  get enabled() { return !!sdk; },

  async init() {
    if (!want) return;
    try {
      if (!window.CrazyGames?.SDK) await Promise.race([loadScript(SDK_URL), timeout(8000)]);
      await Promise.race([window.CrazyGames.SDK.init(), timeout(10000)]);
      const env = window.CrazyGames.SDK.environment;
      if (env !== 'crazygames' && env !== 'local') return;
      sdk = window.CrazyGames.SDK; this.name = 'crazygames';
      sdk.game.addSettingsChangeListener(s => settingsListeners.forEach(f => f(s)));
    } catch (e) { console.warn('[platform] SDK unavailable, running standalone', e); sdk = null; }
  },

  /** Wire the game: pause/resume around ads, and a mute hook (true = silence everything). */
  bind(h) { Object.assign(hooks, h); },

  loadingStart() { sdk && safe(() => sdk.game.loadingStart()); },
  loadingStop() { sdk && safe(() => sdk.game.loadingStop()); },
  gameplay(on) {
    if (!sdk || playing === on) { playing = on; return; }
    playing = on; safe(() => on ? sdk.game.gameplayStart() : sdk.game.gameplayStop());
  },
  happytime() { sdk && safe(() => sdk.game.happytime()); },

  /** SDK "mute audio" setting — must override in-game toggles. */
  get sdkMuted() { return !!(sdk && sdk.game.settings && sdk.game.settings.muteAudio); },
  onSettings(fn) { settingsListeners.push(fn); },

  /** Share links point at the iframe host on portals and cross-promotion is not allowed there. */
  get canShare() { return !sdk; },
  get hasAds() { return !!sdk; },

  /** Resolves when the ad flow is over (shown, skipped, or failed). Never throws. */
  midgame() { return this._ad('midgame').then(() => undefined); },
  /** Resolves true only if the rewarded ad played to completion. */
  rewarded() { return this._ad('rewarded'); },

  _ad(kind) {
    if (!sdk) return Promise.resolve(false);
    return new Promise(resolve => {
      let started = false, done = false;
      const end = (ok) => {
        if (done) return; done = true;
        if (started) { hooks.mute(false); hooks.resume(); if (playing) safe(() => sdk.game.gameplayStart()); }
        resolve(ok);
      };
      try {
        sdk.ad.requestAd(kind, {
          adStarted: () => { started = true; if (playing) safe(() => sdk.game.gameplayStop()); hooks.pause(); hooks.mute(true); },
          adFinished: () => end(true),
          adError: (err) => { console.info('[platform] ad', kind, err && err.code); end(false); },
        });
      } catch (e) { console.warn('[platform]', e); end(false); }
    });
  },

  /** localStorage-shaped store: SDK data module on CrazyGames (cloud sync for logged-in users). */
  get storage() {
    if (sdk && sdk.data) return {
      getItem: k => safe(() => sdk.data.getItem(k)) ?? null,
      setItem: (k, v) => safe(() => sdk.data.setItem(k, v)),
    };
    return {
      getItem: k => { try { return localStorage.getItem(k); } catch { return null; } },
      setItem: (k, v) => { try { localStorage.setItem(k, v); } catch { } },
    };
  },
};
