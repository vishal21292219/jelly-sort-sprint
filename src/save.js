const KEY = 'jellysort_v1';
const DEFAULTS = {
  level: 1, coins: 100, undo: 3, tube: 1, stars: {},
  skin: 'jelly', owned: ['jelly'],
  sound: true, music: true, haptics: true,
  sprintBest: 0, daily: { date: '', done: false }, streak: 0, lastDailyDone: '',
  tut: { classic: false, sprint: false },
};
function load() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return { ...structuredClone(DEFAULTS), ...v, tut: { ...DEFAULTS.tut, ...(v.tut || {}) } }; }
  catch { return structuredClone(DEFAULTS); }
}
export const save = load();
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { } }
export const totalStars = () => Object.values(save.stars).reduce((a, b) => a + b, 0);
export function haptic(ms) { if (!save.haptics) return; try { navigator.vibrate && navigator.vibrate(ms); } catch { } }
export const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
