/**
 * Rig preparation for the painted characters (runs after process-art.mjs).
 *
 * Only the four poses painted together on one sheet (idle, talk, happy, oops) are the same
 * drawing of each character. Later generations (talk-b, walk-a/b, drink/cast) changed the design
 * and some were sliced through limbs, so they are removed; walking, drinking and talking are
 * animated by the runtime rig (src/components/CharacterSprite.tsx) from these four drawings.
 *
 * For each character this script:
 *  1. removes key-colour fringes: the outer 3 px band takes its colour from the interior, and
 *     the outermost pixel is softened (no cyan/green outlines);
 *  2. finds the mouth: the region where "talk" differs most from "idle" near a rough prior,
 *     aligns the two frames around it and stores a feathered ellipse
 *     (manifest.characters[id].mouth = { cx, cy, rx, ry, dx, dy } in canvas pixels), so the
 *     runtime swaps only the mouth while the body stays one consistent drawing;
 *  3. prunes the inconsistent frames from the manifest and from public/.
 * Writes a verification sheet to design/art/previews/rig-mouths.png.
 *
 *   node design/art/pipeline/rig-prep.mjs [id …]
 */
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const PUBLIC = path.join(ROOT, 'public');
const MANIFEST = path.join(PUBLIC, 'assets/art/manifest.json');
const KEEP = ['idle', 'talk', 'happy', 'oops'];
/**
 * Optional manual mouth anchors (canvas pixels): { idle: [x, y], talk: [x, y], rx, ry, patch? }.
 * The current sheets paint "talk" in exactly the "idle" pose, so the mouth is found
 * automatically (the region where the two frames differ most); add an entry here only to
 * override a bad detection. `patch` [cx, cy, rx, ry] moves the blended ellipse.
 */
const MOUTH = {
  // Transparent-PNG sheets (sheet3-*): the automatic search locked onto Hissa's chin. Her mouth,
  // read off a pixel grid of the idle and talk frames:
  hissa: { idle: [292, 248], talk: [290, 252], rx: 28, ry: 17 },
};

/**
 * Painted eyes for blinking (src/components/blink.ts), fitted by hand on a pixel grid of each
 * idle painting (canvas pixels): centre, half-width, reach above (lash tips / top of the outline)
 * and below (bottom of the outline), lash-line thickness; optional `skin` (lid skin band share),
 * `tilt` (slanted eye) and `skinCols` (take the lid's skin only from these columns, when hair or
 * long lashes touch the top of the eye). `side` = Willa's side-idle painting. Check them with
 * `node design/art/pipeline/blink-preview.mjs` (design/art/previews/rig-blinks.png).
 * Not blinking: Hissa (sunglasses) and Zuzu (zombie stare; his big eye has hair, not skin,
 * above it).
 */
const EYES = {
  willa: {
    idle: [
      { cx: 295, cy: 304, rx: 30, up: 17.5, down: 19, lash: 5, skin: 0.15, tilt: 0.1 },
      { cx: 406, cy: 304, rx: 30, up: 17.5, down: 19, lash: 5, skin: 0.15, tilt: -0.1 },
    ],
    side: [
      { cx: 246.5, cy: 309, rx: 16.5, up: 18, down: 18.5, lash: 4, skin: 0.1, skinCols: [244, 262] },
      { cx: 332, cy: 313, rx: 27, up: 21, down: 18.5, lash: 8, skin: 0.08, tilt: -0.18, skinCols: [318, 342] },
    ],
  },
  'willa-door': {
    idle: [
      { cx: 176.5, cy: 185, rx: 17.5, up: 11, down: 12, lash: 2.5, skin: 0.2 },
      { cx: 242, cy: 185, rx: 15.5, up: 11, down: 12, lash: 2.5, skin: 0.2 },
    ],
  },
  nibbles: {
    idle: [
      { cx: 224, cy: 204.5, rx: 33, up: 28.5, down: 30.5, lash: 5 },
      { cx: 328, cy: 194.5, rx: 26, up: 33, down: 30.5, lash: 9, tilt: -0.15 },
    ],
  },
  bolt: {
    idle: [
      { cx: 207.5, cy: 223, rx: 32, up: 28, down: 30, lash: 4 },
      { cx: 309, cy: 203, rx: 29, up: 30, down: 32, lash: 7, tilt: -0.12 },
    ],
  },
  tutu: {
    idle: [
      { cx: 232.5, cy: 215.5, rx: 38, up: 31, down: 35, lash: 6, tilt: 0.08 },
      { cx: 356, cy: 188.5, rx: 31, up: 44, down: 36, lash: 20, tilt: -0.15, skin: 0.12, skinCols: [330, 374] },
    ],
  },
  howlie: {
    idle: [
      { cx: 267, cy: 262, rx: 33.5, up: 33, down: 37, lash: 4 },
      { cx: 385, cy: 261, rx: 24.5, up: 31, down: 33, lash: 4 },
    ],
  },
  bonnie: {
    idle: [
      { cx: 262, cy: 287, rx: 44, up: 54, down: 43, lash: 20 },
      { cx: 417, cy: 253, rx: 40, up: 58, down: 43, lash: 22 },
    ],
  },
  snaggle: {
    idle: [
      { cx: 331, cy: 191, rx: 34, up: 29, down: 36, lash: 5 },
      { cx: 437.5, cy: 169, rx: 25.5, up: 29, down: 36, lash: 5 },
    ],
  },
};

/** Characters with a painted key-colour rim (teal/cyan) around a non-green body. */
const SPILL = new Set(['zizi', 'borka']);

async function load(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

async function save(img, file) {
  await sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } }).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toFile(file);
}

const isSpill = (r, g, b) => g > r + 35 && g > b - 45;

/**
 * Recolour the outer band from the interior and soften the outermost pixel. With `spill`, a
 * wider band is searched and only teal/green-cast pixels in it are recoloured.
 */
function defringe(img, { band = 2, spill = false } = {}) {
  if (spill) band = 14;
  const { data, width: w, height: h } = img;
  const dist = new Uint8Array(w * h).fill(255);
  const queue = [];
  for (let i = 0; i < w * h; i += 1) {
    if (data[i * 4 + 3] < 24) {
      dist[i] = 0;
      queue.push(i);
    }
  }
  for (let q = 0; q < queue.length; q += 1) {
    const i = queue[q];
    const d = dist[i];
    if (d > band) continue;
    const x = i % w;
    const y = (i - x) / w;
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (dist[j] > d + 1) {
        dist[j] = d + 1;
        queue.push(j);
      }
    }
  }
  for (let k = band; k >= 1; k -= 1) {
    for (let i = 0; i < w * h; i += 1) {
      if (dist[i] !== k) continue;
      if (spill && k > 2 && !isSpill(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])) continue;
      const x = i % w;
      const y = (i - x) / w;
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let oy = -1; oy <= 1; oy += 1) {
        for (let ox = -1; ox <= 1; ox += 1) {
          const nx = x + ox;
          const ny = y + oy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (dist[j] <= k) continue;
          if (spill && isSpill(data[j * 4], data[j * 4 + 1], data[j * 4 + 2])) continue;
          const a = data[j * 4 + 3];
          r += data[j * 4] * a;
          g += data[j * 4 + 1] * a;
          b += data[j * 4 + 2] * a;
          n += a;
        }
      }
      if (n > 0) {
        data[i * 4] = Math.round(r / n);
        data[i * 4 + 1] = Math.round(g / n);
        data[i * 4 + 2] = Math.round(b / n);
      }
    }
  }
  for (let i = 0; i < w * h; i += 1) if (dist[i] === 1) data[i * 4 + 3] = Math.round(data[i * 4 + 3] * 0.55);
  return img;
}

function px(img, x, y) {
  const xi = Math.max(0, Math.min(img.width - 1, Math.round(x)));
  const yi = Math.max(0, Math.min(img.height - 1, Math.round(y)));
  return (yi * img.width + xi) * 4;
}

/** Where an idle-frame point is taken from in the talk frame. */
function mapPoint(m, x, y) {
  const c = Math.cos(m.rot);
  const sn = Math.sin(m.rot);
  const ux = (x - m.cx) * m.scale;
  const uy = (y - m.cy) * m.scale;
  return [m.tx + ux * c - uy * sn, m.ty + ux * sn + uy * c];
}

function sample(img, x, y) {
  const i = px(img, x, y);
  return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
}

/** Mean colour difference in a ring around the mouth (the face that should line up). */
function ringError(idle, talk, m) {
  let sum = 0;
  let n = 0;
  for (let y = m.cy - m.ry * 2.4; y <= m.cy + m.ry * 2.4; y += 2) {
    for (let x = m.cx - m.rx * 2.4; x <= m.cx + m.rx * 2.4; x += 2) {
      const e = ((x - m.cx) / m.rx) ** 2 + ((y - m.cy) / m.ry) ** 2;
      if (e < 1.4 || e > 5.5) continue;
      const a = sample(idle, x, y);
      const [qx, qy] = mapPoint(m, x, y);
      const b = sample(talk, qx, qy);
      if (a[3] < 128 || b[3] < 128) {
        if (a[3] >= 128 || b[3] >= 128) {
          sum += 80;
          n += 1;
        }
        continue;
      }
      sum += (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 3;
      n += 1;
    }
  }
  return n > 20 ? sum / n : 999;
}

/** Where talk differs most from idle (the two are painted in the same pose): the open mouth. */
function autoAnchor(idle, talk) {
  const { width: w, height: h } = idle;
  const step = 2;
  const W = Math.floor(w / step);
  const H = Math.floor(h / step);
  const diff = new Float32Array(W * H);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = (y * step * w + x * step) * 4;
      if (idle.data[i + 3] < 160 || talk.data[i + 3] < 160) continue;
      // Darkness gained (an open mouth is darker inside) counts double.
      const li = idle.data[i] + idle.data[i + 1] + idle.data[i + 2];
      const lt = talk.data[i] + talk.data[i + 1] + talk.data[i + 2];
      diff[y * W + x] = (Math.abs(idle.data[i] - talk.data[i]) + Math.abs(idle.data[i + 1] - talk.data[i + 1]) + Math.abs(idle.data[i + 2] - talk.data[i + 2])) / 3 + Math.max(0, li - lt) / 3;
    }
  }
  const r = Math.max(3, Math.round((h * 0.018) / step));
  let best = -1;
  let bx = 0;
  let by = 0;
  const blurred = new Float32Array(W * H);
  for (let y = r; y < H - r; y += 1) {
    for (let x = r; x < W - r; x += 1) {
      let s = 0;
      for (let oy = -r; oy <= r; oy += 1) for (let ox = -r; ox <= r; ox += 1) s += diff[(y + oy) * W + x + ox];
      blurred[y * W + x] = s;
      if (s > best) {
        best = s;
        bx = x;
        by = y;
      }
    }
  }
  const t = best * 0.3;
  const walk = (sx, sy) => {
    let k = 0;
    while (true) {
      const x = bx + sx * k;
      const y = by + sy * k;
      if (x < 0 || y < 0 || x >= W || y >= H || blurred[y * W + x] < t) return k;
      k += 1;
    }
  };
  const left = walk(-1, 0);
  const right = walk(1, 0);
  const up = walk(0, -1);
  const down = walk(0, 1);
  const cx = (bx + (right - left) / 2) * step;
  const cy = (by + (down - up) / 2) * step;
  const rx = Math.max(w * 0.06, Math.min(w * 0.16, ((left + right) / 2) * step * 1.1));
  const ry = Math.max(h * 0.03, Math.min(h * 0.07, ((up + down) / 2) * step * 1.15));
  return { idle: [Math.round(cx), Math.round(cy)], talk: [Math.round(cx), Math.round(cy)], rx: Math.round(rx), ry: Math.round(ry) };
}

function findMouth(idle, talk, anchor) {
  const base = { cx: anchor.idle[0], cy: anchor.idle[1], rx: anchor.rx, ry: anchor.ry, tx: anchor.talk[0], ty: anchor.talk[1], rot: 0, scale: 1 };
  let best = { ...base, err: ringError(idle, talk, base) };
  // Coarse search, then refine around the best result.
  const passes = [
    { rot: 0.2, rotStep: 0.05, scale: 0.1, scaleStep: 0.05, off: 12, offStep: 3 },
    { rot: 0.05, rotStep: 0.0125, scale: 0.04, scaleStep: 0.02, off: 3, offStep: 1 },
  ];
  for (const p of passes) {
    const start = { ...best };
    for (let r = -p.rot; r <= p.rot + 1e-9; r += p.rotStep) {
      for (let s = -p.scale; s <= p.scale + 1e-9; s += p.scaleStep) {
        for (let oy = -p.off; oy <= p.off; oy += p.offStep) {
          for (let ox = -p.off; ox <= p.off; ox += p.offStep) {
            const m = { ...start, rot: start.rot + r, scale: start.scale + s, tx: start.tx + ox, ty: start.ty + oy };
            const err = ringError(idle, talk, m);
            if (err < best.err) best = { ...m, err };
          }
        }
      }
    }
  }
  const round = (v, k = 1) => Math.round(v * k) / k;
  // The mapping is anchored at (cx, cy); a patch override moves the ellipse but keeps the mapping.
  if (anchor.patch) {
    const [px0, py0, prx, pry] = anchor.patch;
    const [qx, qy] = mapPoint(best, px0, py0);
    best = { ...best, cx: px0, cy: py0, rx: prx, ry: pry, tx: qx, ty: qy };
  }
  return { cx: best.cx, cy: best.cy, rx: best.rx, ry: best.ry, tx: round(best.tx, 10), ty: round(best.ty, 10), rot: round(best.rot, 1000), scale: round(best.scale, 1000), err: round(best.err, 10) };
}

/** idle with the talk mouth blended in through the feathered ellipse (what the runtime draws). */
function composite(idle, talk, m) {
  const out = { width: idle.width, height: idle.height, data: Buffer.from(idle.data) };
  for (let y = 0; y < idle.height; y += 1) {
    for (let x = 0; x < idle.width; x += 1) {
      const e = Math.sqrt(((x - m.cx) / m.rx) ** 2 + ((y - m.cy) / m.ry) ** 2);
      if (e >= 1) continue;
      const k = e < 0.55 ? 1 : 1 - (e - 0.55) / 0.45;
      const s = k * k * (3 - 2 * k);
      const a = (y * idle.width + x) * 4;
      const [qx, qy] = mapPoint(m, x, y);
      const b = sample(talk, qx, qy);
      for (let c = 0; c < 4; c += 1) out.data[a + c] = Math.round(idle.data[a + c] * (1 - s) + b[c] * s);
    }
  }
  return out;
}

async function run() {
  const manifest = JSON.parse(await readFile(MANIFEST, 'utf8'));
  const tiles = [];
  const only = process.argv.slice(2);
  for (const [id, ch] of Object.entries(manifest.characters)) {
    if (only.length && !only.includes(id)) continue;
    const file = (name) => path.join(PUBLIC, ch.frames[name]);
    const imgs = {};
    // Not every sheet has every expression (Willa's door sheet has no happy / oops): load what exists.
    for (const name of KEEP) if (ch.frames[name]) imgs[name] = await load(file(name));
    if (!ch.rig?.defringed) {
      for (const name of Object.keys(ch.frames)) {
        const img = imgs[name] ?? (await load(file(name)));
        await save(defringe(img, { spill: SPILL.has(id) }), file(name));
      }
    }
    const mouth = findMouth(imgs.idle, imgs.talk, MOUTH[id] ?? autoAnchor(imgs.idle, imgs.talk));
    // A second view angle (Willa facing the customer): its own mouth patch.
    if (ch.frames['side-idle'] && ch.frames['side-talk']) {
      const si = await load(file('side-idle'));
      const st = await load(file('side-talk'));
      const side = findMouth(si, st, autoAnchor(si, st));
      const { err: sideErr, ...sideStored } = side;
      ch.mouthSide = sideStored;
      console.log(`${id.padEnd(8)} side mouth`, side);
      if (sideErr > 40) console.warn(`! ${id}: side talk mouth lines up poorly (ring error ${sideErr})`);
    }
    console.log(`${id.padEnd(8)} mouth`, mouth);
    const { err, ...stored } = mouth;
    if (err > 40) console.warn(`! ${id}: the talk mouth lines up poorly (ring error ${err})`);
    // Prune frames that were not painted with the idle pose (old separate generations). Pose
    // sheets (all poses painted together) keep every frame.
    if (!ch.poseSheet) {
      for (const name of Object.keys(ch.frames)) {
        if (KEEP.includes(name)) continue;
        await rm(file(name), { force: true });
        delete ch.frames[name];
      }
    }
    ch.mouth = stored;
    ch.rig = { defringed: true };
    if (EYES[id]?.idle) ch.eyes = EYES[id].idle;
    else delete ch.eyes;
    if (EYES[id]?.side) ch.eyesSide = EYES[id].side;
    else delete ch.eyesSide;

    // Verification tile (zoomed on the mouth): idle with the ellipse · talk · idle + patch.
    const cw = Math.min(imgs.idle.width, Math.round(mouth.rx * 5));
    const chh = Math.min(imgs.idle.height, Math.round(mouth.ry * 6));
    const left = Math.max(0, Math.min(imgs.idle.width - cw, Math.round(mouth.cx - cw / 2)));
    const top = Math.max(0, Math.min(imgs.idle.height - chh, Math.round(mouth.cy - chh / 2)));
    const H = 260;
    const scale = H / chh;
    const W = Math.round(cw * scale);
    const ring = Buffer.from(
      `<svg width="${W}" height="${H}"><ellipse cx="${(mouth.cx - left) * scale}" cy="${(mouth.cy - top) * scale}" rx="${mouth.rx * scale}" ry="${mouth.ry * scale}" fill="none" stroke="#ff3df2" stroke-width="2"/></svg>`,
    );
    const toPng = async (img, crop = { left, top, width: cw, height: chh }) =>
      sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } }).extract(crop).resize({ width: W, height: H, fit: 'fill' }).flatten({ background: '#3a2f55' }).png().toBuffer();
    const idlePng = await sharp(await toPng(imgs.idle)).composite([{ input: ring }]).png().toBuffer();
    const tl = Math.max(0, Math.min(imgs.talk.width - cw, Math.round(mouth.tx - cw / 2)));
    const tt = Math.max(0, Math.min(imgs.talk.height - chh, Math.round(mouth.ty - chh / 2)));
    tiles.push([idlePng, await toPng(imgs.talk, { left: tl, top: tt, width: cw, height: chh }), await toPng(composite(imgs.idle, imgs.talk, mouth))].map((input) => ({ input, W, H })));
  }
  await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);

  const rowH = 264;
  const width = Math.max(...tiles.map((row) => row.reduce((s, t) => s + t.W + 6, 0)));
  const composites = [];
  tiles.forEach((row, r) => {
    let x = 0;
    for (const t of row) {
      composites.push({ input: t.input, left: x, top: r * rowH });
      x += t.W + 6;
    }
  });
  await sharp({ create: { width, height: rowH * tiles.length, channels: 4, background: '#3a2f55' } })
    .composite(composites)
    .png()
    .toFile(path.join(ROOT, 'design/art/previews/rig-mouths.png'));
  console.log('wrote design/art/previews/rig-mouths.png');
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
