/**
 * Upscales the title-banner scenes 1.5× (lanczos + light sharpen) so they stay crisp on large and
 * high-density screens. Run after process-art.mjs banner.
 *   node design/art/pipeline/upscale-banner.mjs
 */
import sharp from 'sharp';
import { readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const ART = path.join(ROOT, 'public/assets/art');
const manifest = JSON.parse(await readFile(path.join(ART, 'manifest.json'), 'utf8'));
for (const key of ['title/banner-wide', 'title/banner-tall', 'title/logo']) {
  const layer = manifest.layers[key];
  const file = path.join(ROOT, 'public', layer.src);
  const m = await sharp(file).metadata();
  const w = Math.round(m.width * 1.5);
  const h = Math.round(m.height * 1.5);
  await sharp(file).resize(w, h, { kernel: 'lanczos3' }).sharpen({ sigma: 0.6 }).webp({ quality: key.endsWith('logo') ? 90 : 84, alphaQuality: 100 }).toFile(file + '.tmp');
  await rename(file + '.tmp', file);
  manifest.layers[key] = { ...layer, width: w, height: h };
  console.log(key, `${w}x${h}`);
}
await writeFile(path.join(ART, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
