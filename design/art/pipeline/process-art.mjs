/**
 * Art pipeline: turns the Figma-AI source images in design/art/source/ into runtime sprites.
 *
 *   node design/art/pipeline/process-art.mjs          (or: npm run assets:art)
 *
 * For each job it:
 *  1. removes the chroma-key background (green / magenta / black) with soft edges and
 *     un-premultiplies edge colours so no key colour "spill" remains,
 *  2. slices sheets into separate objects (projection gaps along x, then y),
 *  3. for character sheets, aligns all frames on one canvas by their feet (baseline),
 *  4. writes optimised WebP files to public/assets/art/ and a manifest JSON,
 *  5. renders animated sprite previews (GIF + animated WebP) per character state into
 *     design/art/sprites/.
 *
 * The runtime never loads design/; only public/assets/art/ is shipped.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const SRC = path.join(ROOT, 'design/art/source');
const OUT = path.join(ROOT, 'public/assets/art');
const SPRITES = path.join(ROOT, 'design/art/sprites');

const KEYS = {
  green: { rgb: [3, 250, 5], t1: 70, t2: 150 },
  magenta: { rgb: [246, 4, 250], t1: 70, t2: 150 },
  black: { rgb: [0, 0, 0], t1: 28, t2: 70 },
};

/** Character frame order in the 4-pose expression sheets (sheet-<id>.png, fallback). */
const CHARACTER_FRAMES = ['idle', 'talk', 'happy', 'oops'];

/** Full pose sheets (sheet2-<id>.png): 2 rows × 5, every pose painted together (one drawing). */
const POSE_SHEET_FRAMES = (id) => [
  'idle', 'talk', 'walk-a', 'walk-b', 'drink',
  id === 'willa' ? 'cast' : 'pay', 'happy', 'oops', 'back-a', id === 'bolt' ? 'back-ring' : 'back-b',
];

/**
 * The job list. `keys` lists chroma keys to remove ('alpha' = source already transparent).
 * `names` slices a sheet into named objects, left-to-right then top-to-bottom.
 */
const JOBS = [
  // One sheet per character with ALL poses painted together (sheet3-<id>.png, Figma AI, 1536 × 1024,
  // generated with a real transparent background — no chroma key to cut out, so no keyed edges or
  // fringe): idle, talk, two walk steps, drink, pay, happy, oops, two back-view walk steps (Bolt:
  // back + ring). The earlier keyed sheets (sheet2-<id>.png) are kept as sources of record.
  ...['nibbles', 'bolt', 'tutu', 'howlie', 'bonnie', 'zuzu', 'snaggle', 'hissa'].map((id) => ({
    kind: 'pose-sheet',
    id,
    src: `sheet3-${id}.png`,
    keys: ['alpha'],
    wholePieces: true,
  })),
  // Willa (always behind the counter): WAIST-UP, two view angles painted together — row 1 faces the
  // player, row 2 faces the customer (viewer's left). Her full-body title pose is separate.
  {
    kind: 'pose-sheet',
    id: 'willa',
    // Repainted on a real transparent background (Figma AI, 1536 × 1024), like the customers.
    src: 'willa-poses3.png',
    keys: ['alpha'],
    wholePieces: true,
    names: ['idle', 'talk', 'happy', 'oops', 'side-idle', 'side-talk', 'side-happy', 'side-oops'],
  },
  { kind: 'layer', src: 'willa-title.png', keys: ['magenta'], out: 'characters/willa-title', maxWidth: 700 },
  // Willa FULL-BODY for the ending outside the café door: every pose painted together (2 rows of 6) —
  // row 1 faces the viewer (idle, talk, wave, thank-you, sneeze, yawn), row 2 is her walk towards
  // the viewer (two steps) plus four back views (standing, waving, two walking steps).
  {
    kind: 'pose-sheet',
    id: 'willa-door',
    src: 'willa-door3.png',
    keys: ['alpha'],
    wholePieces: true,
    names: ['idle', 'talk', 'wave', 'thanks', 'sneeze', 'yawn', 'walk-a', 'walk-b', 'back-idle', 'back-wave', 'back-a', 'back-b'],
  },
  // Ending props: the blank hanging door tag (CLOSED / OPEN are real text on it) and a comic sneeze puff.
  { kind: 'objects', src: 'ending-props.png', keys: ['green'], dir: 'props', names: ['door-tag', 'sneeze-puff'], flood: true, ink: '#3b2418' },
  // Painted UI kit (Figma AI): title signboard, tags/boards, speech bubble, potion texture.
  { kind: 'objects', src: 'ui-tags.png', keys: ['green'], dir: 'ui', names: ['tag', 'board', 'plaque'], despill: true, ink: '#3a2412' },
  { kind: 'layer', src: 'speech-bubble.png', keys: ['green'], out: 'ui/speech-bubble', maxWidth: 900, despill: true, ink: '#3b2652' },
  { kind: 'opaque', src: 'potion-texture.png', out: 'fx/potion-texture', maxWidth: 512, quality: 80 },
  // The painted bottle + its liquid mask: tinted for the characters' drinking pose (tintedBottleCanvas).
  { kind: 'layer', src: 'potion-bottle-toon.png', keys: ['green'], out: 'ui/potion-bottle', maxWidth: 420, flood: true, ink: '#24163a' },
  { kind: 'mask', from: 'ui/potion-bottle', out: 'ui/potion-bottle-liquid', src: 'potion-bottle-toon.png', top: 0.47 },
  // Painted light and fog on black (composited with screen / additive blending: no edges).
  {
    kind: 'light',
    src: 'fx-fog.png',
    dir: 'fx',
    boxes: { 'fog-a': [58, 112, 732, 368], 'fog-b': [832, 123, 1483, 350], 'fog-c': [68, 478, 723, 747], 'fog-d': [828, 496, 1467, 742] },
  },
  {
    kind: 'light',
    src: 'fx-glows.png',
    dir: 'fx',
    boxes: { 'lamp-pool': [20, 225, 430, 600], candle: [455, 225, 712, 600], moonbeam: [775, 225, 1100, 600], 'magic-glow': [1140, 225, 1500, 600] },
  },
  { kind: 'light', src: 'fx-motes.png', dir: 'fx', boxes: { motes: [190, 205, 860, 800] } },
  // The witch-house café (title + intro), what you see through its open door, and its painted
  // interior panorama for the house tour.
  { kind: 'opaque', src: 'tour-interior.png', out: 'tour/interior', maxWidth: 1536, quality: 84 },
  { kind: 'opaque', src: 'cafe-pano.png', out: 'tour/pano', maxWidth: 1536, quality: 86 },
  // Title banner (bright reference style): the scene for wide and tall screens, and the blank
  // two-tier logo plate (the game's name is real text on top of it).
  { kind: 'opaque', src: 'banner-wide.png', out: 'title/banner-wide', maxWidth: 1536, quality: 86 },
  { kind: 'opaque', src: 'banner-tall.png', out: 'title/banner-tall', maxWidth: 864, quality: 86 },
  { kind: 'layer', src: 'banner-logo.png', keys: ['green'], out: 'title/logo', maxWidth: 1536, flood: true },
  { kind: 'layer', src: 'banner-platform.png', keys: ['green'], out: 'title/platform', maxWidth: 1024, flood: true },
  // Comic, chunky toy buttons (9-sliced at runtime): five pills of one size + two round buttons.
  { kind: 'objects', src: 'buttons-toon.png', keys: ['green'], dir: 'ui/buttons', names: ['gold', 'teal', 'rose', 'parchment', 'plum', 'round-plum', 'round-teal'], rowsFirst: true, flood: true, ink: '#24163a' },
  { kind: 'layer', src: 'play-button.png', keys: ['green'], out: 'ui/play-button', maxWidth: 360 },
  { kind: 'layer', src: 'card-toon.png', keys: ['green'], out: 'ui/card-front', maxWidth: 560, flood: true, ink: '#24163a' },
  { kind: 'layer', src: 'ghost-hand.png', keys: ['green'], out: 'ui/ghost-hand', maxWidth: 360, glass: true },
  { kind: 'objects', src: 'props-intro.png', keys: ['green'], dir: 'props', names: ['scoop', 'scoop-popped', 'bell', 'sign'] },
  // The bell sprite includes its iron bracket: split so only the bell swings.
  {
    kind: 'split',
    src: 'props-intro.png',
    from: 'props/bell',
    parts: [
      { out: 'props/bell-bracket', keep: [[0, 0, 1, 0.6], [0, 0.6, 0.32, 0.72]] },
      { out: 'props/bell-swing', keep: [[0.32, 0.58, 1, 1]] },
    ],
  },
  { kind: 'layer', src: 'interior-wall.png', keys: ['green'], out: 'scene/interior-wall', maxWidth: 1536 },
  { kind: 'layer', src: 'counter.png', keys: ['green'], out: 'scene/counter', maxWidth: 1920 },
  { kind: 'layer', src: 'door.png', keys: ['green'], out: 'scene/door', maxWidth: 520 },
  { kind: 'objects', src: 'props-interior.png', keys: ['magenta'], dir: 'scene', names: ['lantern', 'shelf', 'cauldron', 'candles'] },
  { kind: 'layer', src: 'jug-glass.png', keys: ['green'], out: 'ui/jug-glass', maxWidth: 520, glass: true, neutral: true, despill: true },
  { kind: 'objects', src: 'ui-items.png', keys: ['magenta'], dir: 'ui', names: ['coin', '_flask', '_label'] },
  { kind: 'layer', src: 'moon.png', keys: ['black'], out: 'sky/moon', maxWidth: 512 },
  { kind: 'objects', src: 'clouds.png', keys: ['green'], dir: 'sky', names: ['cloud-a', 'cloud-b', 'cloud-c', 'cloud-d'], despill: true },
  { kind: 'layer', src: 'forest-far.png', keys: ['magenta'], out: 'forest/far', maxWidth: 1920 },
  { kind: 'objects', src: 'trees.png', keys: ['magenta'], dir: 'forest', names: ['pine-a', 'twisted-a', 'pine-b', 'dead-a'] },
  { kind: 'objects', src: 'path-pieces.png', keys: ['magenta'], dir: 'forest', names: ['lantern-post', 'mushrooms', 'bush', 'stones', '_signpost'] },
  // The path and the forest ground are tiled across the 3D forest: 768 px reads the same (and the
  // camera's depth of field softens them) at half the download.
  { kind: 'opaque', src: 'forest-floor.png', out: 'forest/floor', maxWidth: 768, quality: 76 },
  { kind: 'opaque', src: 'aerial-forest.png', out: 'forest/aerial', maxWidth: 1024, quality: 80 },
  { kind: 'opaque', src: 'sky-panorama.png', out: 'sky/panorama', maxWidth: 1536, quality: 80 },
  { kind: 'opaque', src: 'ground-tile.png', out: 'forest/ground-tile', maxWidth: 768, quality: 74 },
  // holeRims: the keyed doorway's rim kept a green/magenta cast (seen in the ending's door close-ups).
  { kind: 'layer', src: 'cafe-exterior.png', keys: ['magenta', 'green'], out: 'forest/cafe-exterior', maxWidth: 1024, holeRims: true },
];

// ---- image helpers -----------------------------------------------------------------------------

async function loadRgba(file) {
  const { data, info } = await sharp(path.join(SRC, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

const smooth = (t1, t2, d) => (d <= t1 ? 0 : d >= t2 ? 1 : (d - t1) / (t2 - t1));

/** Soft chroma key with colour un-premultiplication against the key colour. */
/**
 * Outlined cartoon art: the soft edge pixels keep a light, key-tinted colour after keying, which
 * shows as a thin white ring around the dark outline. Give every partly transparent pixel the
 * outline's ink colour instead.
 */
function inkEdges(img, hex = '#24163a') {
  const ink = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const { data } = img;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 0 && data[i + 3] < 235) {
      data[i] = ink[0];
      data[i + 1] = ink[1];
      data[i + 2] = ink[2];
    }
  }
  return img;
}

/**
 * Holes keyed out INSIDE a painting (the café doorway) keep a key-coloured cast on their rim even
 * where the rim is opaque. Rim pixels (within `band` px of a hole, i.e. transparent pixels not
 * connected to the image border) take the average colour of the paint just beyond the band.
 */
function cleanHoleRims(img, band = 3) {
  const { data, width: w, height: h } = img;
  const clear = (i) => data[i * 4 + 3] < 24;
  // Transparent pixels connected to the border are outside; the rest are holes.
  const outside = new Uint8Array(w * h);
  const queue = [];
  for (let x = 0; x < w; x += 1) queue.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y += 1) queue.push(y * w, y * w + w - 1);
  while (queue.length) {
    const i = queue.pop();
    if (outside[i] || !clear(i)) continue;
    outside[i] = 1;
    const x = i % w;
    const y = (i - x) / w;
    if (x > 0) queue.push(i - 1);
    if (x < w - 1) queue.push(i + 1);
    if (y > 0) queue.push(i - w);
    if (y < h - 1) queue.push(i + w);
  }
  // Distance (in px, 4-connected) from the nearest hole pixel, up to band + 3.
  const far = band + 3;
  const dist = new Uint8Array(w * h).fill(255);
  const front = [];
  for (let i = 0; i < w * h; i += 1) {
    if (clear(i) && !outside[i]) {
      dist[i] = 0;
      front.push(i);
    }
  }
  for (let q = 0; q < front.length; q += 1) {
    const i = front[q];
    if (dist[i] >= far) continue;
    const x = i % w;
    const y = (i - x) / w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
      if (j >= 0 && dist[j] > dist[i] + 1) {
        dist[j] = dist[i] + 1;
        front.push(j);
      }
    }
  }
  let changed = 0;
  const src = Buffer.from(data);
  for (let i = 0; i < w * h; i += 1) {
    if (dist[i] === 0 || dist[i] > band || clear(i)) continue;
    const x = i % w;
    const y = (i - x) / w;
    let r = 0, g = 0, b = 0, n = 0;
    for (let dy = -far; dy <= far; dy += 1) {
      for (let dx = -far; dx <= far; dx += 1) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx;
        if (dist[j] <= band || dist[j] === 255 && clear(j)) continue;
        r += src[j * 4]; g += src[j * 4 + 1]; b += src[j * 4 + 2]; n += 1;
      }
    }
    if (!n) continue;
    data[i * 4] = Math.round(r / n);
    data[i * 4 + 1] = Math.round(g / n);
    data[i * 4 + 2] = Math.round(b / n);
    changed += 1;
  }
  // Lossy WebP stores colour at half resolution: the invisible key colour inside the hole would
  // bleed back into the rim. Give the hole's edge pixels the rim's (cleaned) colour too.
  const rim = Buffer.from(data);
  for (let i = 0; i < w * h; i += 1) {
    if (dist[i] !== 0) continue;
    const x = i % w;
    const y = (i - x) / w;
    let r = 0, g = 0, b = 0, n = 0;
    for (let dy = -3; dy <= 3; dy += 1) {
      for (let dx = -3; dx <= 3; dx += 1) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx;
        if (clear(j)) continue;
        r += rim[j * 4]; g += rim[j * 4 + 1]; b += rim[j * 4 + 2]; n += 1;
      }
    }
    if (!n) continue;
    data[i * 4] = Math.round(r / n);
    data[i * 4 + 1] = Math.round(g / n);
    data[i * 4 + 2] = Math.round(b / n);
  }
  return changed;
}

/**
 * Flood key for art painted on a flat #00FF00 background: removes only background pixels
 * connected to the image border (so green/teal/mint parts INSIDE the art are never eaten), then
 * softens a 1 px edge ring (inked by inkEdges).
 */
function floodKey(img) {
  const { data, width: w, height: h } = img;
  const isBg = (i) => data[i * 4 + 1] > 190 && data[i * 4] < 110 && data[i * 4 + 2] < 110 && data[i * 4 + 1] - Math.max(data[i * 4], data[i * 4 + 2]) > 110;
  const seen = new Uint8Array(w * h);
  const queue = [];
  for (let x = 0; x < w; x += 1) queue.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y += 1) queue.push(y * w, y * w + w - 1);
  while (queue.length) {
    const i = queue.pop();
    if (seen[i] || !isBg(i)) continue;
    seen[i] = 1;
    data[i * 4 + 3] = 0;
    const x = i % w;
    if (x > 0) queue.push(i - 1);
    if (x < w - 1) queue.push(i + 1);
    if (i >= w) queue.push(i - w);
    if (i < w * (h - 1)) queue.push(i + w);
  }
  // Enclosed key-coloured holes (an open doorway, gaps in ivy) are cleared too.
  for (let i = 0; i < w * h; i += 1) {
    if (seen[i] || !isBg(i)) continue;
    seen[i] = 1;
    data[i * 4 + 3] = 0;
  }
  // Soft 1 px ring: opaque pixels touching the removed background become partly transparent.
  for (let i = 0; i < w * h; i += 1) {
    if (seen[i] || data[i * 4 + 3] === 0) continue;
    const x = i % w;
    const n = (x > 0 && seen[i - 1]) || (x < w - 1 && seen[i + 1]) || (i >= w && seen[i - w]) || (i < w * (h - 1) && seen[i + w]);
    if (n) data[i * 4 + 3] = 150;
  }
  return img;
}

function removeKeys(img, keys, { glass = false, despill = false, hard = false, neutral = false } = {}) {
  if (keys.includes('alpha')) return img;
  const { data } = img;
  // `hard`: wider key range for soft, misty edges that pick up a lot of key colour.
  const specs = keys.map((k) => (hard ? { ...KEYS[k], t1: KEYS[k].t1 + 45, t2: KEYS[k].t2 + 50 } : KEYS[k]));
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    // Some generations already come back transparent: keep that alpha and key on top of it.
    const sourceAlpha = data[i + 3] / 255;
    if (sourceAlpha <= 0.03) {
      data[i + 3] = 0;
      continue;
    }
    let alpha = 1;
    let key = specs[0].rgb;
    for (const spec of specs) {
      const [kr, kg, kb] = spec.rgb;
      const d = Math.hypot(r - kr, g - kg, b - kb);
      const a = smooth(spec.t1, glass ? spec.t2 + 60 : spec.t2, d);
      if (a < alpha) {
        alpha = a;
        key = spec.rgb;
      }
    }
    if (alpha <= 0.03) {
      data[i + 3] = 0;
      continue;
    }
    if (alpha < 1) {
      // observed = a·F + (1−a)·K  →  F = (observed − (1−a)·K) / a
      data[i] = clamp((r - (1 - alpha) * key[0]) / alpha);
      data[i + 1] = clamp((g - (1 - alpha) * key[1]) / alpha);
      data[i + 2] = clamp((b - (1 - alpha) * key[2]) / alpha);
    }
    // Residual spill: a key-coloured cast on edge pixels (or everywhere for despill: true).
    if (key[1] === KEYS.green.rgb[1] && key[0] === KEYS.green.rgb[0]) {
      const limit = Math.max(data[i], data[i + 2]);
      if (despill && data[i + 1] > limit) data[i + 1] = limit;
      else if (alpha < 1 && data[i + 1] > limit + 40) data[i + 1] = limit + 20;
    }
    if (key[0] === KEYS.magenta.rgb[0] && key[2] === KEYS.magenta.rgb[2] && alpha < 1) {
      // Magenta spill on soft edges (mist, fur): neutralise toward a cool grey of the same
      // brightness instead of shifting the hue (which would turn the edge green).
      const lum = 0.35 * data[i] + 0.45 * data[i + 1] + 0.2 * data[i + 2];
      const k = 1 - alpha; // more correction where more key colour was mixed in
      data[i] = clamp(data[i] * (1 - k) + lum * 0.95 * k);
      data[i + 1] = clamp(data[i + 1] * (1 - k) + lum * 0.97 * k);
      data[i + 2] = clamp(data[i + 2] * (1 - k) + lum * 1.06 * k);
    }
    // Clear glass: see-through pixels become colourless highlights (no green/pink tint).
    if (neutral && alpha < 0.98) {
      const lum = 0.3 * data[i] + 0.55 * data[i + 1] + 0.15 * data[i + 2];
      data[i] = clamp(lum * 0.97);
      data[i + 1] = clamp(lum * 0.99);
      data[i + 2] = clamp(lum * 1.04);
    }
    data[i + 3] = Math.round(alpha * sourceAlpha * 255);
  }
  return bleedEdges(img);
}

const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

/**
 * Alpha bleed: copy edge colours into nearby transparent pixels. Invisible in the browser, but
 * stops WebGL texture filtering from smearing the old key colour (green/magenta halos) onto edges.
 */
function bleedEdges(img, passes = 6) {
  const { width: w, height: h, data } = img;
  let known = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i += 1) known[i] = data[i * 4 + 3] > 8 ? 1 : 0;
  for (let pass = 0; pass < passes; pass += 1) {
    const next = known.slice();
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = y * w + x;
        if (known[i]) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (!known[j]) continue;
          r += data[j * 4]; g += data[j * 4 + 1]; b += data[j * 4 + 2]; n += 1;
        }
        if (n) {
          data[i * 4] = r / n; data[i * 4 + 1] = g / n; data[i * 4 + 2] = b / n;
          next[i] = 1;
        }
      }
    }
    known = next;
  }
  return img;
}

function coverageX(img, y0 = 0, y1 = img.height) {
  const out = new Uint32Array(img.width);
  for (let y = y0; y < y1; y += 1) {
    for (let x = 0; x < img.width; x += 1) if (img.data[(y * img.width + x) * 4 + 3] > 40) out[x] += 1;
  }
  return out;
}

function coverageY(img, x0, x1) {
  const out = new Uint32Array(img.height);
  for (let y = 0; y < img.height; y += 1) {
    for (let x = x0; x < x1; x += 1) if (img.data[(y * img.width + x) * 4 + 3] > 40) out[y] += 1;
  }
  return out;
}

/** Runs of "occupied" positions separated by gaps of at least `minGap` empty positions. */
function runs(profile, { threshold = 2, minGap = 12 } = {}) {
  const result = [];
  let start = -1;
  let gap = 0;
  for (let i = 0; i < profile.length; i += 1) {
    if (profile[i] > threshold) {
      if (start < 0) start = i;
      gap = 0;
    } else if (start >= 0) {
      gap += 1;
      if (gap >= minGap) {
        result.push([start, i - gap + 1]);
        start = -1;
        gap = 0;
      }
    }
  }
  if (start >= 0) result.push([start, profile.length]);
  return result;
}

/** Merge the smallest runs into neighbours until exactly `count` remain (effects bridging gaps). */
function toCount(segments, count) {
  const segs = segments.map((s) => [...s]);
  while (segs.length > count) {
    let smallest = 0;
    for (let i = 1; i < segs.length; i += 1) if (segs[i][1] - segs[i][0] < segs[smallest][1] - segs[smallest][0]) smallest = i;
    const left = smallest - 1 >= 0 ? segs[smallest][0] - segs[smallest - 1][1] : Infinity;
    const right = smallest + 1 < segs.length ? segs[smallest + 1][0] - segs[smallest][1] : Infinity;
    const into = left <= right ? smallest - 1 : smallest + 1;
    segs[into] = [Math.min(segs[into][0], segs[smallest][0]), Math.max(segs[into][1], segs[smallest][1])];
    segs.splice(smallest, 1);
  }
  return segs;
}

/** Equal-width columns with each boundary moved to the emptiest nearby column. */
function valleyColumns(profile, count) {
  const w = profile.length;
  const cuts = [0];
  for (let k = 1; k < count; k += 1) {
    const centre = Math.round((w * k) / count);
    let best = centre;
    for (let x = centre - Math.round(w / 10); x <= centre + Math.round(w / 10); x += 1) {
      if (x > 0 && x < w && profile[x] < profile[best]) best = x;
    }
    cuts.push(best);
  }
  cuts.push(w);
  return cuts.slice(0, -1).map((c, i) => [c, cuts[i + 1]]);
}

/** Tight bounding box of visible pixels inside a rectangle. */
function bbox(img, x0, x1, y0 = 0, y1 = img.height) {
  let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      if (img.data[(y * img.width + x) * 4 + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX < 0 ? null : { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/** Horizontal centre of the lowest 12% of the object: where it stands. */
function footCentre(img, box) {
  const y0 = box.top + Math.floor(box.height * 0.88);
  let sum = 0, n = 0;
  for (let y = y0; y < box.top + box.height; y += 1) {
    for (let x = box.left; x < box.left + box.width; x += 1) {
      if (img.data[(y * img.width + x) * 4 + 3] > 120) {
        sum += x;
        n += 1;
      }
    }
  }
  return n ? sum / n : box.left + box.width / 2;
}

function crop(img, box) {
  const out = Buffer.alloc(box.width * box.height * 4);
  for (let y = 0; y < box.height; y += 1) {
    img.data.copy(out, y * box.width * 4, ((box.top + y) * img.width + box.left) * 4, ((box.top + y) * img.width + box.left + box.width) * 4);
  }
  return { data: out, width: box.width, height: box.height };
}

const toSharp = (img) => sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } });

/** Spread the colour of visible pixels out under the transparent ones (a few pixels deep), so no
 *  filter can blend the background key colour into the edge. Alpha is unchanged. */
function bleedColour(data, w, h, depth = 6) {
  const filled = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i += 1) filled[i] = data[i * 4 + 3] >= 16 ? 1 : 0;
  for (let pass = 0; pass < depth; pass += 1) {
    const next = filled.slice();
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = y * w + x;
        if (filled[i]) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (!filled[j]) continue;
          r += data[j * 4]; g += data[j * 4 + 1]; b += data[j * 4 + 2]; n += 1;
        }
        if (n === 0) continue;
        data[i * 4] = r / n; data[i * 4 + 1] = g / n; data[i * 4 + 2] = b / n;
        next[i] = 1;
      }
    }
    filled.set(next);
  }
  return data;
}

/** A character frame upscaled: colour (bled under the transparent pixels, then gently sharpened)
 *  and alpha (only resampled, so the outline stays smooth) scaled apart and joined again. */
async function upscaleFrame(rgba, w, h, W, H) {
  const src = bleedColour(Buffer.from(rgba), w, h);
  const raw = { raw: { width: w, height: h, channels: 4 } };
  const rgb = await sharp(src, raw).removeAlpha().resize(W, H, { kernel: 'lanczos3' }).sharpen({ sigma: 0.6, m1: 0.4, m2: 0.8 }).raw().toBuffer();
  const alpha = await sharp(src, raw).extractChannel(3).resize(W, H, { kernel: 'lanczos3' }).raw().toBuffer();
  const out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i += 1) {
    out[i * 4] = rgb[i * 3];
    out[i * 4 + 1] = rgb[i * 3 + 1];
    out[i * 4 + 2] = rgb[i * 3 + 2];
    out[i * 4 + 3] = alpha[i] < 6 ? 0 : alpha[i];
  }
  return out;
}

async function writeWebp(img, rel, { maxWidth, quality = 86, alpha = true, exact = false } = {}) {
  const file = path.join(OUT, `${rel}.webp`);
  await mkdir(path.dirname(file), { recursive: true });
  let pipeline = toSharp(img);
  let width = img.width, height = img.height;
  if (maxWidth && img.width > maxWidth) {
    height = Math.round((img.height * maxWidth) / img.width);
    width = maxWidth;
    pipeline = pipeline.resize(width, height);
  }
  if (!alpha) pipeline = pipeline.removeAlpha();
  // exact: keep the colour under transparent pixels (else the encoder may refill it, and lossy
  // half-resolution colour bleeds that into the visible edge).
  await pipeline.webp({ quality, alphaQuality: quality >= 92 ? 100 : 90, effort: 5, exact }).toFile(file);
  return { src: `assets/art/${rel}.webp`, width, height };
}

/**
 * Connected components (8-connected) on the alpha mask: robust when objects sit close together.
 * The `count` largest components become objects; small specks (sparkles, threads) join the
 * nearest object. Returned in reading order (rows top→bottom, then left→right).
 */
function sliceComponents(img, count) {
  const { width: w, height: h, data } = img;
  const labels = new Int32Array(w * h).fill(-1);
  const comps = [];
  const stack = new Int32Array(w * h);
  for (let start = 0; start < w * h; start += 1) {
    if (labels[start] !== -1 || data[start * 4 + 3] <= 40) continue;
    const id = comps.length;
    let top = 0;
    stack[top++] = start;
    labels[start] = id;
    let minX = w, minY = h, maxX = 0, maxY = 0, n = 0;
    while (top > 0) {
      const p = stack[--top];
      const x = p % w, y = (p - x) / w;
      n += 1;
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (labels[q] === -1 && data[q * 4 + 3] > 40) { labels[q] = id; stack[top++] = q; }
      }
    }
    comps.push({ n, left: minX, top: minY, right: maxX, bottom: maxY });
  }
  const sorted = [...comps].sort((a, b) => b.n - a.n);
  const main = sorted.slice(0, count).map((c) => ({ ...c }));
  for (const c of sorted.slice(count)) {
    if (c.n < 3) continue;
    let best = main[0], bestD = Infinity;
    for (const m of main) {
      const dx = Math.max(m.left - c.right, 0, c.left - m.right);
      const dy = Math.max(m.top - c.bottom, 0, c.top - m.bottom);
      const d = Math.hypot(dx, dy);
      if (d < bestD) { bestD = d; best = m; }
    }
    if (best && bestD < Math.min(w, h) * 0.08) {
      best.left = Math.min(best.left, c.left); best.top = Math.min(best.top, c.top);
      best.right = Math.max(best.right, c.right); best.bottom = Math.max(best.bottom, c.bottom);
    }
  }
  const rowTol = h * 0.18;
  main.sort((a, b) => {
    const ay = (a.top + a.bottom) / 2, by = (b.top + b.bottom) / 2;
    return Math.abs(ay - by) > rowTol ? ay - by : a.left - b.left;
  });
  return main.map((c) => ({ left: c.left, top: c.top, width: c.right - c.left + 1, height: c.bottom - c.top + 1 }));
}

/** Grid sheets: split into rows by horizontal gaps, then each row into columns. */
function sliceRowsFirst(img, gap = 14) {
  const boxes = [];
  for (const [y0, y1] of runs(coverageY(img, 0, img.width), { minGap: 14 })) {
    const prof = new Uint32Array(img.width);
    for (let y = y0; y < y1; y += 1) for (let x = 0; x < img.width; x += 1) if (img.data[(y * img.width + x) * 4 + 3] > 40) prof[x] += 1;
    for (const [x0, x1] of runs(prof, { minGap: gap })) {
      const box = bbox(img, x0, x1, y0, y1);
      if (box && box.width * box.height > 900) boxes.push(box);
    }
  }
  return boxes;
}

/** Slice a sheet into objects: columns by gaps (merged to the expected count), then rows if needed. */
function sliceObjects(img, count, rowsFirst = false, gap = 14) {
  if (rowsFirst) return sliceRowsFirst(img, gap);
  const prof = coverageX(img);
  let cols = runs(prof, { minGap: Math.max(10, Math.round(img.width / 120)) });
  if (cols.length >= count) cols = toCount(cols, count);
  if (cols.length === count) return cols.map(([x0, x1]) => bbox(img, x0, x1)).filter(Boolean);
  // Fewer columns than objects: a grid. Split each column into rows.
  const boxes = [];
  for (const [x0, x1] of cols) {
    for (const [y0, y1] of runs(coverageY(img, x0, x1), { minGap: 12 })) {
      const box = bbox(img, x0, x1, y0, y1);
      if (box && box.width * box.height > 400) boxes.push(box);
    }
  }
  boxes.sort((a, b) => (Math.abs(a.top - b.top) > img.height / 4 ? a.top - b.top : a.left - b.left));
  if (boxes.length === count) return boxes;
  // Last resort: equal columns at the emptiest valleys.
  return valleyColumns(prof, count).map(([x0, x1]) => bbox(img, x0, x1)).filter(Boolean);
}

/** If the top of the content is a long straight edge, fade the top 18 % of it out (in place). */
function softenFlatTop(frame) {
  const { data, width: w, height: h } = frame;
  let top = -1;
  for (let y = 0; y < h && top < 0; y += 1) for (let x = 0; x < w; x += 1) if (data[(y * w + x) * 4 + 3] > 128) { top = y; break; }
  if (top < 0) return false;
  let run = 0;
  let best = 0;
  for (let x = 0; x < w; x += 1) {
    if (data[(top * w + x) * 4 + 3] > 128) best = Math.max(best, ++run);
    else run = 0;
  }
  if (best < w * 0.25) return false;
  const fade = Math.round((h - top) * 0.18);
  for (let y = top; y < top + fade; y += 1) {
    const k = (y - top) / fade;
    const a = k * k * (3 - 2 * k);
    for (let x = 0; x < w; x += 1) data[(y * w + x) * 4 + 3] = Math.round(data[(y * w + x) * 4 + 3] * a);
  }
  return true;
}

/**
 * Remove a flat painted backing (e.g. a solid light cone behind a character) that reads as a
 * cut-out: flood in from the transparent outside through pixels of that colour only, so the
 * character itself (different colours, outlined) is never touched; a 1 px soft edge remains.
 */
function removeBacking(frame, isBacking) {
  const { data, width: w, height: h } = frame;
  const hit = new Uint8Array(w * h);
  const queue = [];
  const match = (i) => data[i * 4 + 3] > 0 && isBacking(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  for (let i = 0; i < w * h; i += 1) {
    if (data[i * 4 + 3] !== 0) continue;
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !hit[j] && match(j)) { hit[j] = 1; queue.push(j); }
  }
  while (queue.length) {
    const i = queue.pop();
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w, x > 0 ? i - w - 1 : -1, x < w - 1 ? i + w + 1 : -1]) {
      if (j >= 0 && j < w * h && !hit[j] && match(j)) { hit[j] = 1; queue.push(j); }
    }
  }
  // Enclosed patches of the backing colour near the floor (between the legs) go too; higher up the
  // same colour can be the character's own fur, so it is left alone.
  const seen = new Uint8Array(w * h);
  const floorY = Math.round(h * 0.8);
  for (let s = floorY * w; s < w * h; s += 1) {
    if (hit[s] || seen[s] || !match(s)) continue;
    const blob = [];
    const st = [s];
    seen[s] = 1;
    let high = false;
    while (st.length) {
      const i = st.pop();
      blob.push(i);
      if (i < floorY * w) high = true;
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !seen[j] && match(j)) { seen[j] = 1; st.push(j); }
    }
    if (!high && blob.length > 120) for (const i of blob) hit[i] = 1;
  }
  let removed = 0;
  for (let i = 0; i < w * h; i += 1) if (hit[i]) { data[i * 4 + 3] = 0; removed += 1; }
  // Thin leftover lines (the backing's anti-aliased outline): a morphological opening of the alpha
  // mask (erode 2 px, dilate 2 px) keeps every solid shape and drops lines a few pixels wide.
  const R = 2;
  const solid = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i += 1) solid[i] = data[i * 4 + 3] >= 40 ? 1 : 0;
  const eroded = new Uint8Array(w * h);
  for (let y = R; y < h - R; y += 1) {
    for (let x = R; x < w - R; x += 1) {
      let ok = 1;
      for (let dy = -R; dy <= R && ok; dy += 1) for (let dx = -R; dx <= R; dx += 1) if (!solid[(y + dy) * w + x + dx]) { ok = 0; break; }
      eroded[y * w + x] = ok;
    }
  }
  const opened = new Uint8Array(w * h);
  for (let y = R; y < h - R; y += 1) {
    for (let x = R; x < w - R; x += 1) {
      if (!eroded[y * w + x]) continue;
      for (let dy = -R; dy <= R; dy += 1) for (let dx = -R; dx <= R; dx += 1) opened[(y + dy) * w + x + dx] = 1;
    }
  }
  for (let i = 0; i < w * h; i += 1) if (solid[i] && !opened[i]) data[i * 4 + 3] = 0;
  return removed;
}

/** Share of leg pixels (lower 30 % of the canvas) that differ between two frames. */
function legDifference(a, b) {
  let diff = 0;
  let total = 0;
  for (let y = Math.floor(a.height * 0.7); y < a.height; y += 1) {
    for (let x = 0; x < a.width; x += 1) {
      const i = (y * a.width + x) * 4 + 3;
      const pa = a.data[i] > 128;
      const pb = b.data[i] > 128;
      if (pa || pb) {
        total += 1;
        if (pa !== pb) diff += 1;
      }
    }
  }
  return total ? diff / total : 0;
}

/**
 * The other walking step from one back view: only the LEGS are mirrored about x = footX (the feet
 * swap), the head, hair, arms and props above stay exactly as painted; a soft band joins the two.
 */
function mirrorAbout(frame, footX, baselineY) {
  const { width: w, height: h } = frame;
  const out = Buffer.from(frame.data);
  const bottom = baselineY;
  const split = Math.round(bottom - frame.contentHeight * 0.24); // the shins, below the hands
  const band = 2;
  for (let y = split - band; y < h; y += 1) {
    const k = y >= split ? 1 : (y - (split - band)) / band;
    for (let x = 0; x < w; x += 1) {
      const sx = Math.round(2 * footX - x);
      const i = (y * w + x) * 4;
      for (let c = 0; c < 4; c += 1) {
        const mirrored = sx >= 0 && sx < w ? frame.data[(y * w + sx) * 4 + c] : 0;
        out[i + c] = Math.round(frame.data[i + c] * (1 - k) + mirrored * k);
      }
    }
  }
  return removeSpecks({ ...frame, data: out });
}

/** Clear tiny isolated pixel islands (key/seam leftovers) — anything under 0.3 % of the figure. */
function removeSpecks(frame) {
  const { data, width: w, height: h } = frame;
  const seen = new Uint8Array(w * h);
  const islands = [];
  let total = 0;
  for (let start = 0; start < w * h; start += 1) {
    if (seen[start] || data[start * 4 + 3] < 24) continue;
    const pixels = [];
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop();
      pixels.push(i);
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= w * h || seen[j] || data[j * 4 + 3] < 24) continue;
        seen[j] = 1;
        stack.push(j);
      }
    }
    total += pixels.length;
    islands.push(pixels);
  }
  for (const island of islands) if (island.length < total * 0.003) for (const i of island) data[i * 4 + 3] = 0;
  return frame;
}

/** Put frames on one shared canvas aligned by feet so swapping frames never jumps. */
/**
 * Every separate piece of a sheet (a figure, a sparkle, a bat, a note) goes WHOLE to one cell — the
 * cell its centre falls in, else the nearest — instead of cutting the sheet in straight columns
 * (effects floating between two poses were split, or landed in the neighbour's frame). Soft edge
 * pixels go with the piece they border. Returns one isolated image + content box per cell.
 */
function assignPieces(img, boxes, names = []) {
  const { width: W, height: H, data } = img;
  const owner = new Int16Array(W * H).fill(-1);
  const pieces = [];
  const seen = new Uint8Array(W * H);
  const solid = (i) => data[i * 4 + 3] > 24;
  for (let start = 0; start < W * H; start += 1) {
    if (seen[start] || !solid(start)) continue;
    const pixels = [];
    const stack = [start];
    seen[start] = 1;
    let sx = 0, sy = 0;
    while (stack.length) {
      const p = stack.pop();
      pixels.push(p);
      const x = p % W, y = (p - x) / W;
      sx += x; sy += y;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const q = ny * W + nx;
          if (!seen[q] && solid(q)) { seen[q] = 1; stack.push(q); }
        }
      }
    }
    const cx = sx / pixels.length, cy = sy / pixels.length;
    let best = 0, bestD = Infinity;
    boxes.forEach((b, k) => {
      const dx = Math.max(b.left - cx, 0, cx - (b.left + b.width));
      const dy = Math.max(b.top - cy, 0, cy - (b.top + b.height));
      const d = Math.hypot(dx, dy) - (dx === 0 && dy === 0 ? 1e6 : 0);
      if (d < bestD) { bestD = d; best = k; }
    });
    let minX = W, minY = H, maxX = -1, maxY = -1;
    for (const p of pixels) {
      const x = p % W, y = (p - x) / W;
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    pieces.push({ pixels, cx, cy, cell: best, box: { minX, minY, maxX, maxY } });
  }
  // Floating effects (sparkles, notes, bats) belong to the reactions: a loose piece outside its
  // cell's body goes to the nearest happy / oops pose in reach (held things — coins, a bottle —
  // sit on the body and stay).
  const body = boxes.map((_, k) => pieces.filter((pc) => pc.cell === k).sort((a, b) => b.pixels.length - a.pixels.length)[0]);
  const effects = names.map((n, k) => (/(^|-)(happy|oops)$/.test(n) ? k : -1)).filter((k) => k >= 0);
  // Where each body is, grown by 3 px: a piece touching it is held (coins in a hand).
  const touch = new Int8Array(W * H).fill(-1);
  body.forEach((b, k) => {
    if (!b) return;
    for (const p of b.pixels) {
      const x = p % W, y = (p - x) / W;
      for (let dy = -3; dy <= 3; dy += 1) {
        for (let dx = -3; dx <= 3; dx += 1) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < W && ny < H) touch[ny * W + nx] = k;
        }
      }
    }
  });
  // Distance from a point to a body's pixels (sampled), for choosing the nearest reaction.
  const bodyDistance = (b, x, y) => {
    let d = Infinity;
    for (let i = 0; i < b.pixels.length; i += 7) {
      const p = b.pixels[i], px = p % W, py = (p - px) / W;
      const e = (px - x) ** 2 + (py - y) ** 2;
      if (e < d) d = e;
    }
    return Math.sqrt(d);
  };
  for (const pc of pieces) {
    const own = body[pc.cell];
    if (!own || pc === own || effects.length === 0) continue;
    if (pc.pixels.some((p) => touch[p] === pc.cell)) continue;
    let to = -1, toD = 260;
    for (const k of effects) {
      if (!body[k]) continue;
      const d = bodyDistance(body[k], pc.cx, pc.cy);
      if (d < toD) { toD = d; to = k; }
    }
    if (to >= 0) pc.cell = to;
  }
  for (const pc of pieces) for (const p of pc.pixels) owner[p] = pc.cell;
  // Faint edge pixels: the owner of a solid neighbour within 2 px.
  for (let i = 0; i < W * H; i += 1) {
    if (owner[i] !== -1 || data[i * 4 + 3] === 0) continue;
    const x = i % W, y = (i - x) / W;
    search: for (let r = 1; r <= 2; r += 1) {
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const o = owner[ny * W + nx];
          if (o !== -1 && solid(ny * W + nx)) { owner[i] = o; break search; }
        }
      }
    }
  }
  return boxes.map((_, k) => {
    const out = { width: W, height: H, data: Buffer.alloc(W * H * 4) };
    let minX = W, minY = H, maxX = -1, maxY = -1;
    for (let i = 0; i < W * H; i += 1) {
      if (owner[i] !== k) continue;
      data.copy(out.data, i * 4, i * 4, i * 4 + 4);
      const x = i % W, y = (i - x) / W;
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    return { img: out, box: { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 } };
  });
}

/** Frames on one shared canvas, feet aligned. `img` is the sheet, or one isolated image per box. */
function alignFrames(img, boxes) {
  const src = (i) => (Array.isArray(img) ? img[i] : img);
  const feet = boxes.map((box, i) => footCentre(src(i), box));
  const leftExtent = Math.max(...boxes.map((b, i) => feet[i] - b.left));
  const rightExtent = Math.max(...boxes.map((b, i) => b.left + b.width - feet[i]));
  const height = Math.max(...boxes.map((b) => b.height));
  const pad = 8;
  const width = Math.ceil(leftExtent + rightExtent) + pad * 2;
  const canvasHeight = height + pad * 2;
  const frames = boxes.map((box, i) => {
    const out = Buffer.alloc(width * canvasHeight * 4);
    const dx = Math.round(pad + leftExtent - (feet[i] - box.left));
    const dy = canvasHeight - pad - box.height; // bottoms aligned
    const from = src(i);
    for (let y = 0; y < box.height; y += 1) {
      from.data.copy(out, ((dy + y) * width + dx) * 4, ((box.top + y) * from.width + box.left) * 4, ((box.top + y) * from.width + box.left + box.width) * 4);
    }
    return { data: out, width, height: canvasHeight, top: dy, contentHeight: box.height };
  });
  return { frames, width, height: canvasHeight, footX: pad + leftExtent, baselineY: canvasHeight - pad };
}

// ---- animated sprite previews (GIF + WebP) ------------------------------------------------------

/** Build one animation frame by scaling/rotating/offsetting a base frame on a fixed canvas. */
async function poseFrame(base, { sx = 1, sy = 1, dx = 0, dy = 0, rot = 0 }, canvas) {
  const w = Math.max(1, Math.round(base.width * sx));
  const h = Math.max(1, Math.round(base.height * sy));
  let buf = await toSharp(base).resize(w, h, { fit: 'fill' }).png().toBuffer();
  let rw = w, rh = h;
  if (rot) {
    const rotated = await sharp(buf).rotate(rot, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer({ resolveWithObject: true });
    buf = rotated.data;
    rw = rotated.info.width;
    rh = rotated.info.height;
  }
  // Bottom-centred with a small floor margin; the canvas has headroom for bounces and tilts.
  const left = Math.max(0, Math.min(canvas.width - rw, Math.round((canvas.width - rw) / 2 + dx)));
  const top = Math.max(0, Math.min(canvas.height - rh, Math.round(canvas.height - 6 - rh + (rh - h) / 2 + dy)));
  return sharp({ create: { width: canvas.width, height: canvas.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: buf, left, top }])
    .png()
    .toBuffer();
}

const STATES = {
  idle: (i, n) => ({ frame: 'idle', sy: 1 + 0.018 * Math.sin((i / n) * Math.PI * 2), sx: 1 - 0.012 * Math.sin((i / n) * Math.PI * 2), rot: 0.8 * Math.sin((i / n) * Math.PI * 2 + 1) }),
  // Talking cycles three mouth shapes: closed → open → half-open (talk-b) when available.
  talk: (i, n) => ({ frame: ['idle', 'talk', 'talk-b', 'talk'][Math.floor(i / 3) % 4], sy: 1 + 0.012 * Math.sin((i / n) * Math.PI * 4), dy: -3 * Math.abs(Math.sin((i / n) * Math.PI * 4)), rot: 1.2 * Math.sin((i / n) * Math.PI * 2) }),
  drink: (i, n) => ({ frame: 'drink', rot: -2 * Math.sin((i / n) * Math.PI), dy: -3 * Math.sin((i / n) * Math.PI * 2) ** 2, sy: 1 + 0.015 * Math.sin((i / n) * Math.PI * 6) }),
  happy: (i, n) => {
    const t = (i / n) * Math.PI * 2;
    const up = Math.max(0, Math.sin(t));
    return { frame: 'happy', dy: -28 * up, sy: 1 + 0.06 * up - (up < 0.15 ? 0.05 : 0), sx: 1 - 0.03 * up };
  },
  oops: (i, n) => ({ frame: 'oops', dx: 9 * Math.sin((i / n) * Math.PI * 6) * (1 - i / n / 2), rot: 3 * Math.sin((i / n) * Math.PI * 6) }),
  // Walking alternates the two painted step frames (falls back to idle if a set has none).
  walk: (i, n) => ({ frame: Math.floor(i / 4) % 2 ? 'walk-b' : 'walk-a', rot: 2 * Math.sin((i / n) * Math.PI * 6), dy: -8 * Math.abs(Math.sin((i / n) * Math.PI * 6)) }),
  ring: (i, n) => ({ frame: 'idle', rot: 2.5 * Math.sin((i / n) * Math.PI * 6), dy: -6 * Math.abs(Math.sin((i / n) * Math.PI * 3)) }),
};

async function writeAnimations(id, frames, frameSize, stateNames = ['idle', 'talk', 'walk', 'drink', 'happy', 'oops']) {
  await mkdir(SPRITES, { recursive: true });
  const canvas = { width: Math.ceil(frameSize.width * 1.22), height: Math.ceil(frameSize.height * 1.2) + 40 };
  const n = 24;
  for (const state of stateNames) {
    const fn = STATES[state];
    const bufs = [];
    for (let i = 0; i < n; i += 1) {
      const pose = fn(i, n);
      bufs.push(await poseFrame(frames[pose.frame] ?? frames.idle, pose, canvas));
    }
    const preview = { width: Math.round(canvas.width / 2), height: Math.round(canvas.height / 2) };
    const small = await Promise.all(bufs.map((b) => sharp(b).resize(preview.width, preview.height).png().toBuffer()));
    const joined = sharp(small, { join: { animated: true } });
    await joined.clone().webp({ quality: 80, loop: 0, delay: Array(n).fill(55) }).toFile(path.join(SPRITES, `${id}-${state}.webp`));
    await joined.clone().gif({ loop: 0, delay: Array(n).fill(55), dither: 0.6 }).toFile(path.join(SPRITES, `${id}-${state}.gif`));
  }
}

// ---- jobs --------------------------------------------------------------------------------------

/**
 * Split one processed layer into parts by rectangles (fractions of the image), e.g. the shop bell
 * into the static bracket and the swinging bell. Each part keeps the full canvas, so parts line
 * up exactly; pixels outside a part's region become transparent.
 */
async function splitLayer(job, manifest) {
  const src = path.join(OUT, `${job.from}.webp`);
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const part of job.parts) {
    const out = Buffer.from(data);
    for (let y = 0; y < info.height; y += 1) {
      for (let x = 0; x < info.width; x += 1) {
        const fx = x / info.width, fy = y / info.height;
        const inside = part.keep.some(([x0, y0, x1, y1]) => fx >= x0 && fx < x1 && fy >= y0 && fy < y1);
        if (!inside) out[(y * info.width + x) * 4 + 3] = 0;
      }
    }
    manifest.layers[part.out] = await writeWebp({ data: out, width: info.width, height: info.height }, part.out);
  }
}

/**
 * Extra poses for an existing character: each pose is scaled so the character keeps its size
 * (the standing talk pose is the reference) and placed on the character's canvas by its feet.
 */
async function characterMoves(job, img, manifest) {
  const main = manifest.characters[job.id];
  if (!main) throw new Error(`run the ${job.id} character sheet first`);
  removeKeys(img, job.keys);
  const boxes = sliceComponents(img, job.frames.length);
  if (boxes.length !== job.frames.length) console.warn(`! ${job.src}: found ${boxes.length} poses`);
  const ref = boxes[job.frames.length - 1] ?? boxes[0];
  const scale = main.contentHeight / ref.height;
  const frameImgs = {};
  for (let i = 0; i < job.frames.length && i < boxes.length; i += 1) {
    const box = boxes[i];
    const cropped = crop(img, box);
    const w = Math.max(1, Math.round(box.width * scale));
    const h = Math.max(1, Math.round(box.height * scale));
    const { data } = await toSharp(cropped).resize(w, h, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
    const scaled = { data, width: w, height: h };
    const foot = footCentre(scaled, { left: 0, top: 0, width: w, height: h });
    // Place on the shared canvas: feet on the baseline, centred on footX (clipped to the canvas).
    const out = Buffer.alloc(main.width * main.height * 4);
    const left = Math.round(main.footX - foot);
    const top = Math.round(main.baselineY - h);
    for (let y = 0; y < h; y += 1) {
      const ty = top + y;
      if (ty < 0 || ty >= main.height) continue;
      for (let x = 0; x < w; x += 1) {
        const tx = left + x;
        if (tx < 0 || tx >= main.width) continue;
        data.copy(out, (ty * main.width + tx) * 4, (y * w + x) * 4, (y * w + x) * 4 + 4);
      }
    }
    const frame = { data: out, width: main.width, height: main.height };
    frameImgs[job.frames[i]] = frame;
    main.frames[job.frames[i]] = (await writeWebp(frame, `characters/${job.id}/${job.frames[i]}`)).src;
  }
  // Rebuild this character's animated sprites from every frame it now has.
  for (const name of ['idle', 'talk', 'happy', 'oops']) {
    if (frameImgs[name]) continue;
    const { data } = await sharp(path.join(OUT, `characters/${job.id}/${name}.webp`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    frameImgs[name] = { data, width: main.width, height: main.height };
  }
  await writeAnimations(job.id, frameImgs, { width: main.width, height: main.height });
  return frameImgs;
}

async function run() {
  const manifestPath = path.join(OUT, 'manifest.json');
  let manifest = { generatedBy: 'design/art/pipeline/process-art.mjs', characters: {}, layers: {} };
  try {
    manifest = { ...manifest, ...JSON.parse(await (await import('node:fs/promises')).readFile(manifestPath, 'utf8')) };
  } catch {
    /* first run */
  }
  const only = process.argv.slice(2);
  for (const job of JOBS) {
    const name = job.id ?? job.out ?? job.from ?? job.dir;
    if (only.length && !only.some((o) => name.includes(o) || job.src.includes(o))) continue;
    if (job.kind === 'split') {
      await splitLayer(job, manifest);
      console.log(`✓ split ${job.from}`);
      continue;
    }
    if (job.kind === 'mask') {
      // The bottle's liquid: light, unsaturated, opaque pixels in the bulb (below the neck).
      const file = path.join(OUT, `${job.from}.webp`);
      const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const out = Buffer.alloc(info.width * info.height * 4);
      const neck = Math.round(info.height * (job.top ?? 0.36));
      for (let y = neck; y < info.height; y += 1) {
        for (let x = 0; x < info.width; x += 1) {
          const i = (y * info.width + x) * 4;
          const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
          const max = Math.max(r, g, b);
          const sat = max === 0 ? 0 : (max - Math.min(r, g, b)) / max;
          if (a > 150 && sat < 0.22 && max > 120) {
            out[i] = out[i + 1] = out[i + 2] = 255;
            out[i + 3] = Math.min(255, a);
          }
        }
      }
      await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).blur(1.2).webp({ quality: 90, alphaQuality: 100 }).toFile(path.join(OUT, `${job.out}.webp`));
      manifest.layers[job.out] = { src: `assets/art/${job.out}.webp`, width: info.width, height: info.height };
      console.log(`✓ mask ${job.out}`);
      continue;
    }
    if (job.kind === 'light') {
      // Crop each element (with its black surround) and keep it opaque: black = no light.
      for (const [name, [x0, y0, x1, y1]] of Object.entries(job.boxes)) {
        const key = `${job.dir}/${name}`;
        const file = path.join(OUT, `${key}.webp`);
        // Feather every edge to pure black so a stretched, screen-blended light never shows a seam.
        const { data, info } = await sharp(path.join(SRC, job.src)).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        const fx = Math.max(8, Math.round(info.width * 0.14));
        const fy = Math.max(8, Math.round(info.height * 0.22));
        const ease = (v) => v * v * (3 - 2 * v);
        for (let y = 0; y < info.height; y += 1) {
          const ky = ease(Math.min(1, Math.min(y, info.height - 1 - y) / fy));
          for (let x = 0; x < info.width; x += 1) {
            const k = ky * ease(Math.min(1, Math.min(x, info.width - 1 - x) / fx));
            const i = (y * info.width + x) * info.channels;
            for (let c = 0; c < 3; c += 1) data[i + c] = Math.round(data[i + c] * k);
          }
        }
        await sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } }).webp({ quality: 84 }).toFile(file);
        manifest.layers[key] = { src: `assets/art/${key}.webp`, width: x1 - x0, height: y1 - y0 };
      }
      console.log(`✓ ${job.src}`);
      continue;
    }
    const img = await loadRgba(job.src);
    if (job.kind === 'opaque') {
      manifest.layers[job.out] = await writeWebp(img, job.out, { maxWidth: job.maxWidth, quality: job.quality ?? 82, alpha: false });
    } else if (job.kind === 'layer') {
      if (job.flood) floodKey(img);
      else removeKeys(img, job.keys, { glass: job.glass, hard: job.hard, neutral: job.neutral, despill: job.despill });
      if (job.ink) inkEdges(img, job.ink);
      if (job.holeRims) console.log(`  ${job.out}: cleaned ${cleanHoleRims(img)} hole-rim pixels`);
      const box = bbox(img, 0, img.width) ?? { left: 0, top: 0, width: img.width, height: img.height };
      // Full-bleed layers (wall, far forest) keep their full frame; objects are trimmed.
      const trimmed = job.out.includes('wall') ? img : crop(img, box);
      manifest.layers[job.out] = await writeWebp(trimmed, job.out, { maxWidth: job.maxWidth, exact: Boolean(job.holeRims) });
    } else if (job.kind === 'objects') {
      if (job.flood) floodKey(img);
      else removeKeys(img, job.keys, { despill: job.despill });
      if (job.ink) inkEdges(img, job.ink);
      const boxes = job.components ? sliceComponents(img, job.names.length) : sliceObjects(img, job.names.length, job.rowsFirst, job.gap);
      if (boxes.length !== job.names.length) console.warn(`! ${job.src}: found ${boxes.length} objects, expected ${job.names.length}`);
      if (job.align) {
        const aligned = alignFrames(img, boxes);
        for (let i = 0; i < job.names.length && i < aligned.frames.length; i += 1) {
          const frameSize = { width: aligned.width, height: aligned.height };
          const isRing = job.names[i].endsWith('-ring');
          await writeAnimations(`back-${job.names[i]}`, { idle: aligned.frames[i] }, frameSize, [isRing ? 'ring' : 'walk']);
          manifest.layers[`${job.dir}/${job.names[i]}`] = {
            ...(await writeWebp(aligned.frames[i], `${job.dir}/${job.names[i]}`)),
            contentHeight: aligned.frames[i].contentHeight,
            footX: aligned.footX,
            baselineY: aligned.baselineY,
          };
        }
      } else {
        for (let i = 0; i < job.names.length && i < boxes.length; i += 1) {
          if (job.names[i].startsWith('_')) continue; // sliced to keep order, not shipped
          const key = `${job.dir}/${job.names[i]}`;
          manifest.layers[key] = await writeWebp(crop(img, boxes[i]), key, { maxWidth: 900 });
        }
      }
    } else if (job.kind === 'split') {
      await splitLayer(job, manifest);
    } else if (job.kind === 'character-moves') {
      await characterMoves(job, img, manifest);
    } else if (job.kind === 'pose-sheet') {
      // Every pose of one character painted together: slice the 2 × 5 grid, align all frames on one
      // shared canvas by the feet, keep the scale (contentHeight) of the idle pose.
      const names = job.names ?? POSE_SHEET_FRAMES(job.id);
      if (job.keys.includes('flood')) floodKey(img);
      else removeKeys(img, job.keys, { despill: true });
      // Transparent sheets: one figure = one connected piece, so slice by figure (straight cuts
      // failed when rows are packed tight — Willa's waist-up café poses had no gap between rows).
      let boxes = job.wholePieces ? sliceComponents(img, names.length) : sliceObjects(img, names.length);
      if (boxes.length !== names.length) boxes = sliceComponents(img, names.length);
      if (boxes.length !== names.length) {
        console.warn(`! ${job.id}: found ${boxes.length} poses, expected ${names.length} — skipped`);
        continue;
      }
      // Transparent sheets: every separate piece (sparkles, bats, notes) whole, with its own pose.
      let sources = null;
      if (job.wholePieces) {
        const owned = assignPieces(img, boxes, names);
        boxes = owned.map((o) => o.box);
        sources = owned.map((o) => o.img);
      }
      const aligned = alignFrames(sources ?? img, boxes);
      // Each pose is only ~400 px tall in the sheet but shown much bigger: upscale once here with a
      // high-quality filter (crisper than the browser stretching it on screen). Colour and alpha are
      // scaled apart: the colour is first spread out under the transparent pixels (they still held
      // the key colour, which the filter blended into the edge as a magenta / green fringe) and
      // gently sharpened; the alpha is only resampled (sharpening it made jagged, ringing outlines).
      const k = job.upscale ?? 1.6;
      if (k !== 1) {
        const W = Math.round(aligned.width * k);
        const H = Math.round(aligned.height * k);
        for (const f of aligned.frames) {
          f.data = await upscaleFrame(f.data, f.width, f.height, W, H);
          f.width = W;
          f.height = H;
          f.top = Math.round(f.top * k);
          f.contentHeight = Math.round(f.contentHeight * k);
        }
        aligned.width = W;
        aligned.height = H;
        aligned.footX *= k;
        aligned.baselineY = Math.round(aligned.baselineY * k);
      }
      // Flat painted backings (Howlie's solid moonbeam cone) read as cut-outs: remove them.
      for (const [frameName, test] of Object.entries(job.backing ?? {})) {
        const fi = names.indexOf(frameName);
        if (fi >= 0) console.log(`  ${job.id}: removed the flat backing behind ${frameName} (${removeBacking(aligned.frames[fi], test)} px)`);
      }
      // A painted effect with a hard flat top (e.g. a light beam) reads as cropped: fade it in.
      aligned.frames.forEach((f, i) => {
        if (softenFlatTop(f)) console.log(`  ${job.id}: softened the flat top edge of ${names[i]}`);
      });
      const frames = {};
      for (let i = 0; i < names.length; i += 1) {
        // Characters are shown big: higher quality, lossless-quality alpha, and the bled colour under
        // the transparent pixels kept (exact), so lossy colour never pulls a dark rim into the edge.
        frames[names[i]] = (await writeWebp(aligned.frames[i], `characters/${job.id}/${names[i]}`, { quality: 92, exact: true })).src;
      }
      // A back-view walk needs two different steps. If the second painted step is missing (Bolt's
      // second back frame is his doorbell ring) or nearly the same as the first, use the first step
      // mirrored about the feet — from behind that swaps the forward foot, and it is the same painting.
      const backA = aligned.frames[names.indexOf('back-a')];
      const backBIndex = names.indexOf('back-b');
      const backB = backBIndex >= 0 ? aligned.frames[backBIndex] : null;
      if (backA && (!backB || legDifference(backA, backB) < 0.1)) {
        frames['back-b'] = (await writeWebp(mirrorAbout(backA, aligned.footX, aligned.baselineY), `characters/${job.id}/back-b`, { quality: 92, exact: true })).src;
        console.log(`  ${job.id}: back-b = mirrored back-a (${backB ? 'steps too similar' : 'no second back step'})`);
      }
      const idle = aligned.frames[0];
      manifest.characters[job.id] = {
        frames,
        width: aligned.width,
        height: aligned.height,
        footX: aligned.footX,
        baselineY: aligned.baselineY,
        contentHeight: idle.contentHeight,
        contentTop: idle.top,
        poseSheet: true,
      };
    } else if (job.kind === 'character') {
      removeKeys(img, job.keys);
      const boxes = sliceObjects(img, CHARACTER_FRAMES.length);
      if (boxes.length !== CHARACTER_FRAMES.length) console.warn(`! ${job.id}: found ${boxes.length} frames`);
      const aligned = alignFrames(img, boxes);
      const frames = {};
      const frameImgs = {};
      for (let i = 0; i < CHARACTER_FRAMES.length; i += 1) {
        const frameName = CHARACTER_FRAMES[i];
        const frame = aligned.frames[i] ?? aligned.frames[0];
        frameImgs[frameName] = frame;
        frames[frameName] = (await writeWebp(frame, `characters/${job.id}/${frameName}`)).src;
      }
      const idle = aligned.frames[0];
      // A fresh sheet replaces the character entry (rig-prep.mjs adds mouth data again).
      manifest.characters[job.id] = {
        frames,
        width: aligned.width,
        height: aligned.height,
        footX: aligned.footX,
        baselineY: aligned.baselineY,
        // The neutral pose's visible height, used to scale characters to their world height.
        contentHeight: idle.contentHeight,
        contentTop: idle.top,
      };
      void frameImgs; // GIF/WebP sprites come from the rig: export-sprites.mjs
    }
    console.log(`✓ ${job.src}`);
  }
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`manifest: ${Object.keys(manifest.characters).length} characters, ${Object.keys(manifest.layers).length} layers`);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
