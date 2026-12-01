/**
 * Writes design/art/sprites/index.html: every character × every exported state (only files that
 * exist), so missing sprites are obvious at a glance.
 *   node design/art/pipeline/sprite-gallery.mjs
 */
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const DIR = path.resolve(import.meta.dirname, '../sprites');
const CAST = { willa: 'Willa Wisteria', nibbles: 'Count Nibbles', bolt: 'Bolt', tutu: 'Tutu', howlie: 'Howlie', bonnie: 'Bonnie Bones', zuzu: 'Zuzu', snaggle: 'Snaggle', hissa: 'Hissa' };
const STATES = ['idle', 'talk', 'walk', 'drink', 'happy', 'oops', 'pay', 'back-walk'];

let missing = 0;
const rows = Object.entries(CAST).map(([id, name]) => {
  const cells = STATES.map((s) => {
    const file = `${id}-${s}`;
    if (!existsSync(path.join(DIR, `${file}.webp`))) {
      missing += 1;
      return `<figure class="missing"><div>missing</div><figcaption>${s}</figcaption></figure>`;
    }
    return `<figure><img src="${file}.webp" alt="${name} ${s}" loading="lazy"><figcaption>${s} · <a href="${file}.gif">gif</a></figcaption></figure>`;
  }).join('');
  return `<section><h2>${name}</h2><div class="row">${cells}</div></section>`;
});

writeFileSync(
  path.join(DIR, 'index.html'),
  `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Character sprites</title>
<style>
:root { color-scheme: dark; }
body { margin: 0; padding: 24px 16px 48px; background: #1d1830; color: #f6ebd8; font: 15px/1.4 system-ui, sans-serif; }
h1 { margin: 0 0 4px; font-size: 22px; } p { margin: 0 0 20px; color: #c9bfe6; }
h2 { margin: 22px 0 8px; font-size: 17px; color: #d9b66f; }
.row { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
figure { margin: 0; padding: 8px; border-radius: 12px; background: #2a2140; text-align: center; }
figure.missing div { height: 190px; display: grid; place-items: center; color: #ff8b9b; }
img { width: 100%; height: 190px; object-fit: contain; }
figcaption { margin-top: 4px; font-size: 13px; color: #c9bfe6; } a { color: #a997d8; }
</style></head><body>
<h1>Character sprites</h1>
<p>Every character in every situation (idle, talk, walk, drink, happy, oops, pay, back-walk), rendered by the game's own rig from one painted pose sheet per character (design/art/pipeline/export-sprites.mjs). Animated WebP shown; GIF links beside each.${missing ? ` <strong>${missing} missing.</strong>` : ''}</p>
${rows.join('\n')}
</body></html>
`,
);
console.log(`gallery: ${Object.keys(CAST).length} characters × ${STATES.length} states, ${missing} missing`);
