/**
 * Draws the POUR bottle as clean, crisp toon art (rendered at 2×), in the style of the painted
 * potion bottles: ink outline, round flask with soft shoulders, a see-through rolled glass lip
 * around the OPEN mouth (the potion shows in the neck and pours out over the lip), smooth curved glass highlights and a fresnel rim glow. The glass is see-through and
 * EMPTY: the game draws a live potion behind it (level with gravity, sloshing, draining).
 *  - ui/potion-bottle-glass.webp  — the glass (840 × 1172; geometry in 420 × 586 units)
 *  - ui/potion-bottle-inside.webp — the interior mask for the live potion (same geometry)
 * Geometry used by src/components/PourFx.tsx: mouth y 136, body centre (210, 390), inner r 186.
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
const CY = 390;
const R = 200; // glass outer radius
const RIN = 186; // potion radius (inside the glass wall)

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
    <filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="9"/></filter>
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
  <!-- rim light along the bottom and a soft glow on the right -->
  <path d="${arc(R - 13, 62, 122)}" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" stroke-opacity="0.45"/>
  <path d="${arc(R - 14, 330, 352)}" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round" stroke-opacity="0.55"/>
  <!-- big curved highlight upper-left + a dash, and a small one on the right -->
  <path d="${arc(R - 34, 196, 244)}" fill="none" stroke="#ffffff" stroke-width="20" stroke-linecap="round" stroke-opacity="0.92"/>
  <path d="${arc(R - 34, 253, 262)}" fill="none" stroke="#ffffff" stroke-width="13" stroke-linecap="round" stroke-opacity="0.85"/>
  <path d="${arc(R - 30, 300, 318)}" fill="none" stroke="#ffffff" stroke-width="9" stroke-linecap="round" stroke-opacity="0.6"/>
  <!-- neck highlight -->
  <rect x="134" y="168" width="13" height="40" rx="6.5" fill="#ffffff" fill-opacity="0.85"/>
  <!-- rolled lip: a see-through glass collar and ring around the OPEN mouth (the potion inside
       the neck shows through, and pours out over the lip) -->
  <rect x="100" y="132" width="220" height="30" rx="15" fill="url(#rim)" fill-opacity="0.42"/>
  <rect x="108" y="151" width="204" height="4" rx="2" fill="#ffffff" fill-opacity="0.75"/>
  <rect x="112" y="140" width="10" height="16" rx="5" fill="#ffffff" fill-opacity="0.8"/>
  <ellipse cx="210" cy="134" rx="104" ry="17" fill="none" stroke="${INK}" stroke-width="5"/>
  <ellipse cx="210" cy="134" rx="95" ry="13" fill="none" stroke="url(#rim)" stroke-width="13"/>
  <ellipse cx="210" cy="135" rx="87" ry="9.5" fill="none" stroke="${INK}" stroke-width="2.5" stroke-opacity="0.55"/>
  <path d="M 124 129 Q 150 121 186 119.5" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/>
  <!-- a twinkle -->
  <path d="${star(322, 486, 11)}" fill="#ffffff" fill-opacity="0.9"/>
</svg>`;

const insideSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * SCALE}" height="${H * SCALE}" viewBox="0 0 ${W} ${H}">
  <path d="${silhouette(RIN, 130, 290, 136)}" fill="#ffffff"/>
  <ellipse cx="210" cy="135" rx="88" ry="10" fill="#ffffff"/>
</svg>`;

await sharp(Buffer.from(glassSvg)).webp({ quality: 94, alphaQuality: 100 }).toFile(path.join(ART, 'ui/potion-bottle-glass.webp'));
await sharp(Buffer.from(insideSvg)).webp({ quality: 90, alphaQuality: 100 }).toFile(path.join(ART, 'ui/potion-bottle-inside.webp'));

const manifestPath = path.join(ART, 'manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
manifest.layers['ui/potion-bottle-glass'] = { src: 'assets/art/ui/potion-bottle-glass.webp', width: W * SCALE, height: H * SCALE };
manifest.layers['ui/potion-bottle-inside'] = { src: 'assets/art/ui/potion-bottle-inside.webp', width: W * SCALE, height: H * SCALE };
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log('wrote pour bottle glass + inside');
