/**
 * Smaller copies of the title's big paintings (`<key>-s` in the manifest) for phones and slow
 * connections: the banner art is upscaled for large screens (upscale-banner.mjs), which a phone
 * never shows at full size. The title picks the small copy when it is sharp enough for the screen
 * (TitleScene: `titleArt`).
 *
 *   node design/art/pipeline/make-small-variants.mjs
 */
import sharp from 'sharp';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const ART = path.join(ROOT, 'public/assets/art');
const manifest = JSON.parse(await readFile(path.join(ART, 'manifest.json'), 'utf8'));

/** key → width of the small copy and its WebP quality. */
const VARIANTS = {
  'title/banner-tall': { width: 960, quality: 78 },
  'title/banner-wide': { width: 1440, quality: 78 },
  'title/logo': { width: 1100, quality: 84 },
};

for (const [key, v] of Object.entries(VARIANTS)) {
  const layer = manifest.layers[key];
  if (!layer) continue;
  const file = path.join(ROOT, 'public', layer.src);
  const out = `${key}-s`;
  const outFile = path.join(ART, `${out}.webp`);
  const height = Math.round((layer.height * v.width) / layer.width);
  await sharp(file).resize(v.width, height, { kernel: 'lanczos3' }).webp({ quality: v.quality, alphaQuality: 100, effort: 6 }).toFile(outFile);
  const kb = Math.round((await readFile(outFile)).length / 1024);
  manifest.layers[out] = { src: `assets/art/${out}.webp`, width: v.width, height };
  console.log(`${out} ${v.width}x${height} ${kb} KB`);
}
await writeFile(path.join(ART, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
