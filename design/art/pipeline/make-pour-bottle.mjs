/**
 * Draws the POUR bottle as clean, crisp toon art (rendered at 2×), in the style of the painted
 * potion bottles: ink outline, round flask with soft shoulders, a see-through rolled glass lip
 * around the OPEN mouth (the potion shows in the neck and pours out over the lip), smooth curved glass highlights and a fresnel rim glow. The glass is see-through and
 * EMPTY: the game draws a live potion behind it (level with gravity, sloshing, draining).
 *  - ui/potion-bottle-glass.webp  — the glass (840 × 1172; geometry in 420 × 586 units)
 *  - ui/potion-bottle-cork.webp   — its matching cork, in the same frame (capped = glass + cork)
 *  - ui/potion-bottle-inside.webp — the interior mask for the live potion (same geometry)
 * Geometry used by src/components/PourFx.tsx: mouth y 136, body centre (210, 384), inner r 176.
 *   node design/art/pipeline/make-pour-bottle.mjs
 */
import sharp from 'sharp';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const ART = path.join(ROOT, 'public/assets/art');
const W = 420;
const H = 586;
const SCALE = 2;
const INK = '#2a1a4a';
const CX = 210;
const CY = 384;
const R = 190; // glass outer radius (with its ink outline it fits the 586 px frame)
const RIN = 176; // potion radius (inside the glass wall)

// Silhouette: neck + soft shoulders + round body.
const silhouette = (r, neckL, neckR, top) => {
  const sx = (x) => Math.sqrt(r * r - (x - CX) ** 2);
  const lx = neckL - 22;
  const rx = neckR + 22;
  const ly = CY - sx(lx);
  const ry = CY - sx(rx);
  return `M ${neckL} ${top} L ${neckL} ${ly - 30} Q ${neckL} ${ly - 4} ${lx} ${ly} A ${r} ${r} 0 1 0 ${rx} ${ry} Q ${neckR} ${ry - 4} ${neckR} ${ry - 30} L ${neckR} ${top} Z`;
};
const arc = (r, a0, a1) => {
  const p = (a) => [CX + r * Math.cos((a * Math.PI) / 180), CY + r * Math.sin((a * Math.PI) / 180)];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
};
const star = (x, y, s) => `M ${x} ${y - s} Q ${x + s * 0.16} ${y - s * 0.16} ${x + s} ${y} Q ${x + s * 0.16} ${y + s * 0.16} ${x} ${y + s} Q ${x - s * 0.16} ${y + s * 0.16} ${x - s} ${y} Q ${x - s * 0.16} ${y - s * 0.16} ${x} ${y - s} Z`;

const body = silhouette(R, 118, 302, 140);
const glassSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * SCALE}" height="${H * SCALE}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="rim" x1="0" x2="0" y1="118" y2="160" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="1" stop-color="#cfc6ee"/>
    </linearGradient>
    <filter id="soft" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feGaussianBlur stdDeviation="9"/></filter>
    <filter id="soft2" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feGaussianBlur stdDeviation="4"/></filter>
    <radialGradient id="glare" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="gloss" x1="${CX - R}" x2="${CX}" y1="${CY}" y2="${CY - R}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.55"/>
      <stop offset="0.45" stop-color="#ffffff" stop-opacity="0.98"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0.6"/>
    </linearGradient>
    <clipPath id="inside"><path d="${body}"/></clipPath>
  </defs>
  <!-- ink outline behind everything (the body + collar shapes stroked thick) -->
  <path d="${body}" fill="none" stroke="${INK}" stroke-width="16" stroke-linejoin="round"/>
  <rect x="100" y="132" width="220" height="30" rx="15" fill="none" stroke="${INK}" stroke-width="14"/>
  <!-- glass: a faint tint plus a soft fresnel glow inside every edge (no bands or blocks) -->
  <path d="${body}" fill="#f2eeff" fill-opacity="0.07"/>
  <path d="${body}" fill="none" stroke="#ffffff" stroke-width="44" stroke-opacity="0.34" filter="url(#soft)" clip-path="url(#inside)"/>
  <!-- inner edge of the glass wall -->
  <path d="${body}" fill="none" stroke="#e8e2fb" stroke-width="9" stroke-opacity="0.8" clip-path="url(#inside)"/>
  <!-- volume: soft inner shade at the base, a faint glare on the upper left -->
  <path d="${arc(R - 18, 40, 140)}" fill="none" stroke="${INK}" stroke-width="22" stroke-opacity="0.22" stroke-linecap="round" filter="url(#soft)" clip-path="url(#inside)"/>
  <ellipse cx="${CX - 70}" cy="${CY - 95}" rx="92" ry="70" fill="url(#glare)"/>
  <!-- glossy crescent highlight (soft glow + crisp core) and a round glint -->
  <path d="${arc(R - 30, 192, 246)}" fill="none" stroke="#ffffff" stroke-width="26" stroke-linecap="round" stroke-opacity="0.35" filter="url(#soft)"/>
  <path d="${arc(R - 30, 196, 242)}" fill="none" stroke="url(#gloss)" stroke-width="15" stroke-linecap="round"/>
  <circle cx="${CX + (R - 30) * Math.cos((256 * Math.PI) / 180)}" cy="${CY + (R - 30) * Math.sin((256 * Math.PI) / 180)}" r="8" fill="#ffffff" fill-opacity="0.95"/>
  <!-- rim light on the right and along the bottom -->
  <path d="${arc(R - 14, 318, 356)}" fill="none" stroke="#ffffff" stroke-width="10" stroke-linecap="round" stroke-opacity="0.35" filter="url(#soft)"/>
  <path d="${arc(R - 14, 324, 350)}" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" stroke-opacity="0.75"/>
  <path d="${arc(R - 11, 70, 115)}" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" stroke-opacity="0.4"/>
  <!-- neck highlight -->
  <rect x="134" y="166" width="12" height="38" rx="6" fill="#ffffff" fill-opacity="0.35" filter="url(#soft2)"/>
  <rect x="136" y="168" width="8" height="34" rx="4" fill="#ffffff" fill-opacity="0.85"/>
  <!-- rolled glass lip: a short solid rim (side band + top ring) around the open mouth; the
       opening is slightly see-through so the potion in the neck shows when the bottle tips -->
  <path d="M 104 134 L 104 152 A 106 20 0 0 0 316 152 L 316 134 Z" fill="url(#rim)" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M 112 141 L 112 151" stroke="#ffffff" stroke-width="6" stroke-linecap="round" stroke-opacity="0.85"/>
  <path d="M 128 160 Q 210 172 292 160" fill="none" stroke="#ffffff" stroke-width="3" stroke-opacity="0.5" stroke-linecap="round"/>
  <ellipse cx="210" cy="134" rx="106" ry="20" fill="#f6f3ff" stroke="${INK}" stroke-width="5"/>
  <ellipse cx="210" cy="135" rx="84" ry="12" fill="#2a1a4a" fill-opacity="0.42" stroke="${INK}" stroke-width="2.5" stroke-opacity="0.6"/>
  <path d="M 128 128.5 Q 152 120.5 186 119.2" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/>
  <!-- a twinkle -->
  <circle cx="322" cy="482" r="12" fill="#ffffff" fill-opacity="0.35" filter="url(#soft2)"/>
  <path d="${star(322, 482, 12)}" fill="#ffffff"/>
</svg>`;


// The cork (same frame as the glass, so it lines up exactly): a chunky toon cork pushed into the
// mouth — ink outline, warm tan with a darker band where it meets the glass, specks, a highlight.
const CORK = 'M 130 140 L 124 84 Q 123 62 148 60 L 272 60 Q 297 62 296 84 L 290 140 Q 210 153 130 140 Z';
const corkSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * SCALE}" height="${H * SCALE}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="ck" x1="0" x2="0" y1="58" y2="150" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#e6bd83"/>
      <stop offset="0.5" stop-color="#cc965c"/>
      <stop offset="1" stop-color="#a06c3d"/>
    </linearGradient>
    <linearGradient id="cks" x1="124" x2="296" y1="0" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#4a2c12" stop-opacity="0.4"/>
      <stop offset="0.22" stop-color="#4a2c12" stop-opacity="0"/>
      <stop offset="0.7" stop-color="#ffffff" stop-opacity="0.08"/>
      <stop offset="0.86" stop-color="#4a2c12" stop-opacity="0"/>
      <stop offset="1" stop-color="#4a2c12" stop-opacity="0.45"/>
    </linearGradient>
    <clipPath id="corkClip"><path d="${CORK}"/></clipPath>
  </defs>
  <path d="${CORK}" fill="url(#ck)"/>
  <g clip-path="url(#corkClip)">
    <path d="${CORK}" fill="url(#cks)"/>
    <ellipse cx="210" cy="64" rx="86" ry="11" fill="#f2d3a2"/>
    <ellipse cx="210" cy="64" rx="86" ry="11" fill="none" stroke="#b98450" stroke-width="2" stroke-opacity="0.6"/>
    <path d="M 120 112 Q 210 124 300 112" fill="none" stroke="#7d5230" stroke-width="4" stroke-opacity="0.35"/>
    <circle cx="168" cy="94" r="5.5" fill="#8a5a32" fill-opacity="0.85"/><circle cx="238" cy="90" r="4" fill="#8a5a32" fill-opacity="0.85"/>
    <circle cx="262" cy="118" r="5" fill="#8a5a32" fill-opacity="0.85"/><circle cx="198" cy="126" r="3.5" fill="#8a5a32" fill-opacity="0.85"/>
    <circle cx="150" cy="122" r="3" fill="#8a5a32" fill-opacity="0.85"/>
  </g>
  <path d="M 146 80 Q 150 70 174 69" fill="none" stroke="#fff6e4" stroke-width="4.5" stroke-linecap="round" stroke-opacity="0.9"/>
  <path d="${CORK}" fill="none" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
</svg>`;

const insideSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * SCALE}" height="${H * SCALE}" viewBox="0 0 ${W} ${H}">
  <path d="${silhouette(RIN, 130, 290, 136)}" fill="#ffffff"/>
  <ellipse cx="210" cy="135" rx="88" ry="10" fill="#ffffff"/>
</svg>`;

await sharp(Buffer.from(glassSvg)).webp({ quality: 94, alphaQuality: 100 }).toFile(path.join(ART, 'ui/potion-bottle-glass.webp'));
await sharp(Buffer.from(corkSvg)).webp({ quality: 94, alphaQuality: 100 }).toFile(path.join(ART, 'ui/potion-bottle-cork.webp'));
await sharp(Buffer.from(insideSvg)).webp({ quality: 90, alphaQuality: 100 }).toFile(path.join(ART, 'ui/potion-bottle-inside.webp'));

const manifestPath = path.join(ART, 'manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
manifest.layers['ui/potion-bottle-glass'] = { src: 'assets/art/ui/potion-bottle-glass.webp', width: W * SCALE, height: H * SCALE };
manifest.layers['ui/potion-bottle-cork'] = { src: 'assets/art/ui/potion-bottle-cork.webp', width: W * SCALE, height: H * SCALE };
manifest.layers['ui/potion-bottle-inside'] = { src: 'assets/art/ui/potion-bottle-inside.webp', width: W * SCALE, height: H * SCALE };
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log('wrote pour bottle glass + inside');
