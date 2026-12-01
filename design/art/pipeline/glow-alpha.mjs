/**
 * Light layers (glows, fog, moonbeams, motes) are painted on BLACK for "screen" blending. In a
 * layer with no painted backdrop (an isolated stacking group), that black shows as a box. This
 * turns each one into colour + transparency (alpha = brightness, colour un-premultiplied), which
 * looks the same when screened or added, and can never show a black box.
 *   node design/art/pipeline/glow-alpha.mjs          (skips files that already have alpha)
 */
import sharp from 'sharp';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const ART = path.join(ROOT, 'public/assets/art');
const LIGHTS = ['fx/candle', 'fx/fog-a', 'fx/fog-b', 'fx/fog-c', 'fx/fog-d', 'fx/lamp-pool', 'fx/magic-glow', 'fx/moonbeam', 'fx/motes'];
const manifest = JSON.parse(await readFile(path.join(ART, 'manifest.json'), 'utf8'));
for (const key of LIGHTS) {
  const layer = manifest.layers[key];
  if (!layer) continue;
  const file = path.join(ROOT, 'public', layer.src);
  const meta = await sharp(file).metadata();
  if (meta.hasAlpha) { console.log('skip (has alpha)', key); continue; }
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0, j = 0; i < data.length; i += 3, j += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const a = Math.max(r, g, b);
    const s = a > 0 ? 255 / a : 0;
    out[j] = Math.min(255, Math.round(r * s));
    out[j + 1] = Math.min(255, Math.round(g * s));
    out[j + 2] = Math.min(255, Math.round(b * s));
    out[j + 3] = a;
  }
  await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).webp({ quality: 90, alphaQuality: 100 }).toFile(file + '.tmp');
  await (await import('node:fs/promises')).rename(file + '.tmp', file);
  console.log('converted', key);
}
await writeFile(path.join(ART, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
