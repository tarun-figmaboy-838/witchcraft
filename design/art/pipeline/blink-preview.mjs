/**
 * Blink check sheet: every character's eyes open (with the fitted outlines: green = top, yellow =
 * bottom of the lash line, pink = bottom), half shut and shut — exactly what the game draws
 * (src/components/blink.ts). Writes design/art/previews/rig-blinks.png.
 *
 *   node design/art/pipeline/blink-preview.mjs [id…]      (Node ≥ 23.6: imports the .ts module)
 *
 * The eyes themselves are fitted in rig-prep.mjs (`EYES`), which writes them to the manifest.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { blinkBox, closeEyes } from '../../../src/components/blink.ts';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const MANIFEST = path.join(ROOT, 'public/assets/art/manifest.json');
const ZOOM = 2;

const line = (points, colour) => `<polyline fill="none" stroke="${colour}" stroke-width="1" points="${points.join(' ')}"/>`;

/** The fitted outline curves of one eye, for the overlay (same formula as blink.ts). */
function outline(e, box) {
  const top = [];
  const lash = [];
  const bottom = [];
  for (let x = Math.ceil(e.cx - e.rx); x <= e.cx + e.rx; x += 1) {
    const u = (x + 0.5 - e.cx) / e.rx;
    if (Math.abs(u) >= 1) continue;
    const s = Math.sqrt(1 - u * u);
    const mid = e.cy + (e.tilt ?? 0) * (x + 0.5 - e.cx);
    const t = mid - e.up * s;
    const b = mid + e.down * s;
    const l = Math.min(b - t, Math.max(1.5, e.lash * (0.55 + 0.45 * s)));
    const X = (x - box.x + 0.5) * ZOOM;
    top.push(`${X},${(t - box.y) * ZOOM}`);
    lash.push(`${X},${(t + l - box.y) * ZOOM}`);
    bottom.push(`${X},${(b - box.y) * ZOOM}`);
  }
  return line(top, '#00ff66') + line(lash, '#ffee00') + line(bottom, '#ff3df2');
}

async function run() {
  const manifest = JSON.parse(await readFile(MANIFEST, 'utf8'));
  const only = process.argv.slice(2);
  const rows = [];
  for (const [id, ch] of Object.entries(manifest.characters)) {
    if (only.length && !only.includes(id)) continue;
    for (const [pose, eyes] of [['idle', ch.eyes], ['side-idle', ch.eyesSide]]) {
      if (!eyes?.length || !ch.frames[pose]) continue;
      const { data, info } = await sharp(path.join(ROOT, 'public', ch.frames[pose])).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const box = blinkBox(eyes, info.width, info.height);
      const open = new Uint8ClampedArray(box.width * box.height * 4);
      for (let y = 0; y < box.height; y += 1) {
        const from = ((box.y + y) * info.width + box.x) * 4;
        open.set(data.subarray(from, from + box.width * 4), y * box.width * 4);
      }
      const W = box.width * ZOOM;
      const H = box.height * ZOOM;
      const tiles = [];
      for (const amount of [0, 0.5, 1]) {
        const pixels = amount ? closeEyes(open, box, eyes, amount) : open;
        let png = await sharp(Buffer.from(pixels), { raw: { width: box.width, height: box.height, channels: 4 } })
          .flatten({ background: '#c8c8c8' })
          .resize(W, H, { kernel: 'lanczos3' })
          .png()
          .toBuffer();
        if (amount === 0) {
          const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${eyes.map((e) => outline(e, box)).join('')}</svg>`;
          png = await sharp(png).composite([{ input: Buffer.from(svg) }]).png().toBuffer();
        }
        tiles.push(png);
      }
      rows.push({ tiles, W, H });
      console.log(`${id} ${pose}: ${eyes.length} eyes`);
    }
  }
  const gap = 10;
  const width = Math.max(...rows.map((r) => r.W * 3 + gap * 2));
  const height = rows.reduce((sum, r) => sum + r.H + gap, 0);
  const composites = [];
  let top = 0;
  for (const r of rows) {
    r.tiles.forEach((input, i) => composites.push({ input, left: i * (r.W + gap), top }));
    top += r.H + gap;
  }
  await sharp({ create: { width, height, channels: 3, background: '#ffffff' } })
    .composite(composites)
    .png()
    .toFile(path.join(ROOT, 'design/art/previews/rig-blinks.png'));
  console.log('wrote design/art/previews/rig-blinks.png');
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
