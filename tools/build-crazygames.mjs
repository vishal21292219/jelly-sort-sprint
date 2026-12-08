// Builds the CrazyGames upload: dist/crazygames/ + dist/jelly-sort-sprint-crazygames.zip
// - same game code as the web build; only index.html differs (platform flag + SDK tag, no PWA/OG/share bits)
// - relative paths only, no external links
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const out = join(dist, 'crazygames');
const zip = join(dist, 'jelly-sort-sprint-crazygames.zip');

rmSync(out, { recursive: true, force: true });
rmSync(zip, { force: true });
mkdirSync(out, { recursive: true });

for (const f of ['levels.js', 'icon.svg', 'src', 'vendor']) cpSync(join(root, f), join(out, f), { recursive: true });

let html = readFileSync(join(root, 'index.html'), 'utf8');
const drop = [
  /<meta property="og:[^>]*>\n/g, /<meta name="twitter:[^>]*>\n/g,
  /<link rel="manifest"[^>]*>\n/, /<link rel="apple-touch-icon"[^>]*>\n/,
];
for (const re of drop) html = html.replace(re, '');
html = html.replace('<head>\n', `<head>\n<script>window.JELLY_PLATFORM='crazygames'</script>\n<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n`);
if (!html.includes("JELLY_PLATFORM='crazygames'")) throw new Error('platform flag not injected');
if (/https?:\/\/(?!sdk\.crazygames\.com|fonts\.g)/.test(html)) throw new Error('unexpected absolute URL left in index.html');
writeFileSync(join(out, 'index.html'), html);

execFileSync('zip', ['-r', '-q', '-X', zip, '.'], { cwd: out });

const files = [];
(function walk(d) { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : files.push(p); } })(out);
const bytes = files.reduce((a, p) => a + statSync(p).size, 0);
console.log(`files: ${files.length}  unpacked: ${(bytes / 1024).toFixed(0)} KB  zip: ${(statSync(zip).size / 1024).toFixed(0)} KB`);
console.log(zip);
