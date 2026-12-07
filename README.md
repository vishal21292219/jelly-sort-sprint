# Jelly Sort Sprint

Cute color-sort puzzle for the web (PixiJS 8, no build step).

- **Classic**: 120 solver-verified levels across 6 chapters, mystery (sleeping) jellies, star times, undo / extra tube boosters
- **Sprint**: arcade mode — jellies arrive on a fuse, tap a tube to drop, 4 of a kind pops, hold slot, speed ramps
- **Daily**: one seeded puzzle per day with streaks
- **Shop**: Jelly / Gumdrop / Kitty / Bunny skins
- All art and audio procedural (zero assets)

Run locally: `node tools/serve.mjs 8731` → http://localhost:8731
Regenerate levels: `node tools/genlevels.mjs`
Ad hook: define `window.JellyAds = { interstitial: async () => {} }` before `src/main.js` (CrazyGames / Poki / AdMob wrapper).
