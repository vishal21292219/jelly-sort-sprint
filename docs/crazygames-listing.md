# CrazyGames submission — Jelly Sort Sprint

Upload: `dist/jelly-sort-sprint-crazygames.zip` (build: `node tools/build-crazygames.mjs`)
Assets: `dist/store/` — covers `cover-1920x1080.png`, `cover-800x1200.png`, `cover-800x800.png`;
videos `preview-landscape-1920x1080.mp4`, `preview-portrait-1080x1620.mp4` (19.5s, no audio, first frame = cover).
Regenerate: `node tools/record.mjs` (dev server on :8731) → ffmpeg commands in the README section below.

## Form answers
- **Title:** Jelly Sort Sprint
- **Genre:** Puzzle (tags: sorting, color, casual, relaxing, brain, mobile)
- **Engine:** HTML5 (PixiJS)
- **Orientation:** Portrait preferred; works in landscape (centered column)
- **Mobile:** Yes (touch), Desktop: Yes (mouse)
- **Progress save:** **Yes, using the Data Module from the CrazyGames SDK** ← must be selected, otherwise saving is disabled
- **Ads:** midgame (between levels every 3rd level from L10, Sprint "Play Again"), rewarded (optional free Undo / Extra Tube when out of coins)
- **Languages:** English
- **PEGI:** 3-equivalent content (no violence, no text chat)

## Short description
Sort the squishy jellies into tubes until every tube holds one color. 120 handcrafted levels, a fresh Daily puzzle, and an arcade Sprint mode against the fuse.

## Description
Jelly Sort Sprint is a juicy color-sorting puzzle with a twist. Tap a tube to pick up the top jelly, tap another to drop it — only matching colors stack. Fill a tube with one color and the jellies cheer!

- **Classic:** 120 levels across six candy worlds. Solve fast for 3 stars. Sleepy mystery jellies only reveal their color when they reach the top.
- **Daily:** one new puzzle every day — keep your streak alive.
- **Sprint:** an endless arcade mode. Drop incoming jellies before the fuse runs out, stack 4 of a color to pop them, and chain pops for combos.
- Unlock cute jelly skins (Gumdrop, Kitty, Bunny) with the coins you earn.

## Controls
- Mouse / touch: tap a tube to pick up the top jelly, tap another tube to drop it.
- Sprint: tap a tube to drop the incoming jelly; tap HOLD to save one for later.
- Undo, Restart and +Tube boosters at the bottom of the screen.
