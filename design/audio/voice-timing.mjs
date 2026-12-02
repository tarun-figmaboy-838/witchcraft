/**
 * Where the speech is in every voice clip: the clip's loud stretches between pauses, so the game
 * can reveal each word when the voice reaches it (src/audio/wordTiming.ts) instead of spreading
 * the words evenly. Writes `speech: [[start, end], …]` (seconds, at 1× speed) into
 * public/assets/audio/vo/manifest.json. Runs after build-voice.mjs (npm run assets:voice).
 *
 *   node design/audio/voice-timing.mjs            (every clip)
 *   node design/audio/voice-timing.mjs tut-       (only ids containing "tut-")
 *
 * Decodes with macOS `afconvert` (the same tool the voice build uses to encode).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const VO = path.join(ROOT, 'public/assets/audio/vo');
const manifestPath = path.join(VO, 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const only = process.argv.slice(2);
const tmp = path.join(os.tmpdir(), 'pp-voice-timing');
mkdirSync(tmp, { recursive: true });

const FRAME = 0.01; // seconds per loudness frame
const MIN_GAP = 0.12; // a pause at least this long splits the speech
const MIN_SPEECH = 0.05; // shorter blips are not speech

/** 16-bit PCM WAV → mono samples (-1…1) and the sample rate. */
function readWav(file) {
  const b = readFileSync(file);
  let offset = 12;
  let rate = 24000;
  let channels = 1;
  while (offset < b.length - 8) {
    const id = b.toString('ascii', offset, offset + 4);
    const size = b.readUInt32LE(offset + 4);
    if (id === 'fmt ') {
      channels = b.readUInt16LE(offset + 10);
      rate = b.readUInt32LE(offset + 12);
    } else if (id === 'data') {
      const n = Math.floor(size / 2 / channels);
      const out = new Float32Array(n);
      for (let i = 0; i < n; i += 1) out[i] = b.readInt16LE(offset + 8 + i * 2 * channels) / 32768;
      return { samples: out, rate };
    }
    offset += 8 + size + (size % 2);
  }
  throw new Error(`no audio data in ${file}`);
}

function speechSpans(samples, rate) {
  const step = Math.round(rate * FRAME);
  const rms = [];
  for (let i = 0; i + step <= samples.length; i += step) {
    let s = 0;
    for (let k = i; k < i + step; k += 1) s += samples[k] * samples[k];
    rms.push(Math.sqrt(s / step));
  }
  const loud = [...rms].sort((a, b) => a - b)[Math.floor(rms.length * 0.95)] ?? 0;
  const threshold = Math.max(0.006, loud * 0.08);
  const spans = [];
  let start = -1;
  let quiet = 0;
  rms.forEach((v, i) => {
    if (v >= threshold) {
      if (start < 0) start = i;
      quiet = 0;
    } else if (start >= 0) {
      quiet += 1;
      if (quiet * FRAME >= MIN_GAP) {
        spans.push([start, i - quiet + 1]);
        start = -1;
        quiet = 0;
      }
    }
  });
  if (start >= 0) spans.push([start, rms.length - quiet]);
  return spans
    .filter(([a, b]) => (b - a) * FRAME >= MIN_SPEECH)
    .map(([a, b]) => [Math.round(a * FRAME * 100) / 100, Math.round(b * FRAME * 100) / 100]);
}

let done = 0;
for (const id of Object.keys(manifest)) {
  if (only.length && !only.some((o) => id.includes(o))) continue;
  const wav = path.join(tmp, `${id}.wav`);
  execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16', '-c', '1', path.join(VO, `${id}.m4a`), wav]);
  const { samples, rate } = readWav(wav);
  manifest[id].speech = speechSpans(samples, rate);
  rmSync(wav, { force: true });
  done += 1;
}
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`speech timing for ${done} clips`);
