const KEY = 'jellysort_v1';
const DEFAULTS = {
  level: 1, coins: 100, undo: 3, tube: 1, stars: {},
  skin: 'jelly', owned: ['jelly'],
  sound: true, music: true, haptics: true,
  sprintBest: 0, daily: { date: '', done: false }, streak: 0, lastDailyDone: '',
  tut: { classic: false, sprint: false },
};
let store = { getItem: k => { try { return localStorage.getItem(k); } catch { return null; } }, setItem: (k, v) => { try { localStorage.setItem(k, v); } catch { } } };

// Live object shared by every module; filled in place by initSave() once the platform storage is known.
export const save = structuredClone(DEFAULTS);

/** Load progress from `storage` (localStorage-shaped). On first run there, migrate any existing localStorage save. */
export function initSave(storage) {
  if (storage) store = storage;
  let raw = store.getItem(KEY);
  if (raw == null) {
    try { raw = localStorage.getItem(KEY); } catch { raw = null; }
    if (raw != null) store.setItem(KEY, raw);
  }
  let v = {};
  try { v = JSON.parse(raw || '{}') || {}; } catch { v = {}; }
  Object.assign(save, structuredClone(DEFAULTS), v, { tut: { ...DEFAULTS.tut, ...(v.tut || {}) } });
}
export function persist() { try { store.setItem(KEY, JSON.stringify(save)); } catch { } }
export const totalStars = () => Object.values(save.stars).reduce((a, b) => a + b, 0);
export function haptic(ms) { if (!save.haptics || navigator.userActivation?.hasBeenActive === false) return; try { navigator.vibrate && navigator.vibrate(ms); } catch { } }
export const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
