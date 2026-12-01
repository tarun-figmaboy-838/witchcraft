/**
 * Generates the seamless glitter tile used inside potions (public/assets/art/fx/glitter.webp):
 * fine sparkles of mixed sizes (mostly tiny, a few bright with a soft 4-point twinkle), white,
 * pale gold and lavender, on transparency. Drawn with wrap-around so the tile repeats seamlessly.
 *   node design/art/pipeline/make-glitter.mjs
 */
import sharp from 'sharp';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const N = 256;
const px = new Float32Array(N * N * 4);
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const COLORS = [[255, 255, 255], [255, 244, 214], [230, 220, 255], [255, 236, 250]];

function dot(cx, cy, r, color, strength, star) {
  const R = Math.ceil(r * (star ? 5 : 3));
  for (let dy = -R; dy <= R; dy += 1) {
    for (let dx = -R; dx <= R; dx += 1) {
      const d = Math.hypot(dx, dy);
      let a = Math.exp(-(d * d) / (2 * r * r));
      if (star) a = Math.max(a, Math.exp(-Math.abs(dy) / (r * 0.35)) * Math.exp(-Math.abs(dx) / (r * 2.4)) * 0.8, Math.exp(-Math.abs(dx) / (r * 0.35)) * Math.exp(-Math.abs(dy) / (r * 2.4)) * 0.8);
      a *= strength;
      if (a < 0.01) continue;
      const x = (((Math.round(cx) + dx) % N) + N) % N;
      const y = (((Math.round(cy) + dy) % N) + N) % N;
      const i = (y * N + x) * 4;
      const keep = 1 - a;
      for (let c = 0; c < 3; c += 1) px[i + c] = px[i + c] * keep + color[c] * a;
      px[i + 3] = 1 - (1 - px[i + 3]) * keep;
    }
  }
}

// Sized for display at ~2-3x reduction (the tile is shown at ~90-120 px): dense specks, brighter
// flecks and a few 4-point twinkles, like the glitter suspended in a jewel-toned potion.
for (let k = 0; k < 900; k += 1) dot(rand() * N, rand() * N, 0.9 + rand() * 0.8, COLORS[k % 4], 0.6 + rand() * 0.4, false);
for (let k = 0; k < 150; k += 1) dot(rand() * N, rand() * N, 1.8 + rand() * 1.2, COLORS[k % 4], 0.85 + rand() * 0.15, false);
for (let k = 0; k < 16; k += 1) dot(rand() * N, rand() * N, 2.4 + rand() * 1.0, COLORS[0], 1, true);

const out = Buffer.alloc(N * N * 4);
for (let i = 0; i < N * N; i += 1) {
  const a = px[i * 4 + 3];
  for (let c = 0; c < 3; c += 1) out[i * 4 + c] = Math.round(a > 0 ? Math.min(255, px[i * 4 + c]) : 0);
  out[i * 4 + 3] = Math.round(Math.min(1, a) * 255);
}
const file = path.join(ROOT, 'public/assets/art/fx/glitter.webp');
await sharp(out, { raw: { width: N, height: N, channels: 4 } }).webp({ quality: 90, alphaQuality: 100 }).toFile(file);
const manifestPath = path.join(ROOT, 'public/assets/art/manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
manifest.layers['fx/glitter'] = { src: 'assets/art/fx/glitter.webp', width: N, height: N };
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log('wrote fx/glitter.webp');
