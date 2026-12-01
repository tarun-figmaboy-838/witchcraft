/**
 * Builds the voice-over clips with Kokoro-82M (open-weight TTS, Apache-2.0), run locally via
 * kokoro-js — no account, no network after the first model download (~90 MB, cached by
 * @huggingface/transformers).
 *
 *   npm run assets:voice                       (all lines)
 *   node design/audio/build-voice.mjs nibbles  (only ids containing "nibbles")
 *
 * Reads the line catalogue from src/content/voice.ts (Node ≥ 23 runs TypeScript directly), speaks
 * each line's spoken form with the speaker's Kokoro voice and speed, converts to AAC (.m4a, mono
 * 48 kbps, macOS `afconvert`) in public/assets/audio/vo/, and writes manifest.json with durations.
 * Character pitch comes from the runtime playback rate in VOICE_CAST.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { registerHooks } from 'node:module';
import { KokoroTTS } from 'kokoro-js';

// The content files use extension-less TypeScript imports (bundler style); add ".ts" for Node.
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith('.') && !path.extname(specifier)) return nextResolve(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const OUT = path.join(ROOT, 'public/assets/audio/vo');
const { VOICE_LINES, VOICE_CAST, speakable } = await import(path.join(ROOT, 'src/content/voice.ts'));

mkdirSync(OUT, { recursive: true });
const tmp = path.join(os.tmpdir(), 'pp-voice');
mkdirSync(tmp, { recursive: true });
const only = process.argv.slice(2);
const manifestPath = path.join(OUT, 'manifest.json');
const manifest = only.length && existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};

const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });

for (const line of VOICE_LINES) {
  if (only.length && !only.some((o) => line.id.includes(o))) continue;
  const cast = VOICE_CAST[line.speaker];
  const wav = path.join(tmp, `${line.id}.wav`);
  const m4a = path.join(OUT, `${line.id}.m4a`);
  const spoken = speakable(line.text);
  const audio = await tts.generate(spoken, { voice: cast.voice, speed: cast.speed });
  await audio.save(wav);
  execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-c', '1', '-b', '48000', wav, m4a]);
  const info = execFileSync('afinfo', [m4a]).toString();
  const duration = Number(/estimated duration: ([\d.]+)/.exec(info)?.[1] ?? 0);
  manifest[line.id] = { speaker: line.speaker, voice: cast.voice, duration: Math.round(duration * 100) / 100, text: line.text, spoken };
  rmSync(wav, { force: true });
  console.log(`✓ ${line.id.padEnd(18)} ${cast.voice.padEnd(12)} ${duration.toFixed(1)}s  ${spoken}`);
}

// Drop clips for lines that no longer exist (e.g. a renamed character).
if (!only.length) {
  const ids = new Set(VOICE_LINES.map((l) => l.id));
  for (const file of execFileSync('ls', [OUT]).toString().split('\n')) {
    if (file.endsWith('.m4a') && !ids.has(file.slice(0, -4))) rmSync(path.join(OUT, file), { force: true });
  }
}
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`${Object.keys(manifest).length} voice lines`);
