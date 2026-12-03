import { describe, expect, it } from 'vitest';

/**
 * WCAG contrast for the colour pairs the UI actually uses (text on its background).
 * Painted-button label colours were measured against the button art itself (worst case across
 * the label area) — see docs/QA_REPORT.md "Contrast"; their sampled face colours are pinned here.
 */
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const channel = (v: number) => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = (h: string) => {
  const [r, g, b] = hex(h).map(channel) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

/** [label, text, background, minimum] — 4.5 for normal text, 3 for large bold text. */
const PAIRS: ReadonlyArray<readonly [string, string, string, number]> = [
  ['body text on parchment', '#221c33', '#f6ebd8', 4.5],
  ['secondary text on parchment', '#4a4160', '#f6ebd8', 4.5],
  ['denominator on recipe strip', '#574d6e', '#eedcb7', 4.5],
  ['instruction on top bar', '#f6ebd8', '#1f1734', 4.5],
  ['hint instruction on top bar', '#d9ccff', '#1f1734', 4.5],
  ['error instruction on top bar', '#ffd9de', '#1f1734', 4.5],
  ['jug label (ink on parchment)', '#221c33', '#f6ebd8', 4.5],
  ['target tag', '#3a1f03', '#ffe59a', 4.5],
  ['gap tag', '#6b1a2c', '#ffd9de', 4.5],
  ['amount chip', '#2d1f55', '#e5d9fb', 4.5],
  ['focus word: amount (oops bubble + marker, worst case)', '#5a24a8', '#e2bdd6', 4.5],
  ['focus word: + Add (oops bubble + marker, worst case)', '#0f5c32', '#d7c5c5', 4.5],
  ['focus word: − Remove (oops bubble + marker, worst case)', '#8f1730', '#e9bbc5', 4.5],
  ['focus word: Undo / Serve (oops bubble + marker, worst case)', '#164c82', '#d8c3d0', 4.5],
  ['focus word: idea (oops bubble + marker, worst case)', '#733900', '#e5c0be', 4.5],
  ['focus word: potion name (oops bubble + marker, worst case)', '#7a2280', '#e6bdd0', 4.5],
  ['coin counter', '#fff3d0', '#271c45', 4.5],
  ['caption on intro scrim', '#fff3d6', '#0a081c', 4.5],
  // Ending subtitles and sound captions on their dark plates (night sky behind the plate).
  ['ending line on its plate', '#fff3d6', '#0a081c', 4.5],
  ['ending speaker name', '#ffd66b', '#0a081c', 4.5],
  ['ending sound caption', '#e9e0ff', '#0a081c', 4.5],
  ['end card title on parchment', '#3a2760', '#ecdab4', 4.5],
  ['dev screen-jump button', '#fff3d6', '#1f1734', 4.5],
  // Painted buttons: label colour vs the darkest/lightest sampled face pixel in the label zone.
  ['gold button label (worst case)', '#1d1531', '#fcb203', 4.5],
  ['mint button label (worst case)', '#1d1531', '#35ce74', 4.5],
  ['rose button label (worst case)', '#1d1531', '#f74053', 4.5],
  ['parchment button label', '#1d1531', '#f0cfab', 4.5],
  ['plum button label', '#fffaf0', '#8b52a3', 4.5],
];

describe('colour contrast (WCAG AA)', () => {
  it.each(PAIRS)('%s: %s on %s', (_label, text, background, minimum) => {
    expect(ratio(text, background)).toBeGreaterThanOrEqual(minimum);
  });
});
