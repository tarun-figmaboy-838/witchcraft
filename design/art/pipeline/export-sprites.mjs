/**
 * Exports GIF + animated WebP sprites for every character and state, rendered by the game's own
 * rig (so they match what the player sees): idle, talk (lip-sync), walk, drink, happy, oops.
 * Needs the dev server running (`npm run dev`, port 5173).
 *
 *   node design/art/pipeline/export-sprites.mjs [id …]
 *
 * WebP keeps full alpha. GIF has 1-bit transparency, so soft edge pixels are pre-blended with a
 * dark café colour (no white/green halos) before the cut-off.
 */
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const OUT = path.join(ROOT, 'design/art/sprites');
const URL = process.env.RIG_URL ?? 'http://127.0.0.1:5173/design/art/pipeline/rig-export.html';
const STATES = process.env.SPRITE_STATES ? process.env.SPRITE_STATES.split(',') : ['idle', 'talk', 'walk', 'drink', 'happy', 'oops', 'pay', 'back-walk'];
const MATTE = [42, 33, 64];

async function matteForGif(png) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    if (a < 0.5) {
      data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
    } else {
      for (let c = 0; c < 3; c += 1) data[i + c] = Math.round(data[i + c] * a + MATTE[c] * (1 - a));
      data[i + 3] = 255;
    }
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

async function run() {
  const manifest = JSON.parse(await readFile(path.join(ROOT, 'public/assets/art/manifest.json'), 'utf8'));
  // Each customer's potion colour (src/content/orders.ts) for the drinking sprite.
  const ordersSrc = await readFile(path.join(ROOT, 'src/content/orders.ts'), 'utf8');
  const potion = {};
  for (const m of ordersSrc.matchAll(/customerId: '(\w+)'[\s\S]*?liquidColor: '(#[0-9A-Fa-f]{6})'/g)) potion[m[1]] ??= m[2];
  const only = process.argv.slice(2);
  const ids = Object.keys(manifest.characters).filter((id) => !only.length || only.includes(id));
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(URL);
  await page.waitForFunction(() => window.rigReady === true);
  for (const id of ids) {
    for (const state of STATES) {
      const clip = await page.evaluate((args) => window.renderClip(args), { id, state, potion: potion[id] ?? '#b48cf0' });
      if (!clip.urls.length) continue; // e.g. no painted back view for this character
      const pngs = clip.urls.map((u) => Buffer.from(u.split(',')[1], 'base64'));
      const delay = Array(pngs.length).fill(clip.delay);
      await sharp(pngs, { join: { animated: true } }).webp({ quality: 86, alphaQuality: 100, loop: 0, delay }).toFile(path.join(OUT, `${id}-${state}.webp`));
      const matted = await Promise.all(pngs.map(matteForGif));
      await sharp(matted, { join: { animated: true } }).gif({ loop: 0, delay, dither: 0.4, effort: 7 }).toFile(path.join(OUT, `${id}-${state}.gif`));
    }
    console.log(`✓ ${id}`);
  }
  await browser.close();
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
