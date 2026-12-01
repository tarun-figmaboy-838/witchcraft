/**
 * Character roster: names, reaction lines and voice "blip" settings.
 * Artwork layers, artboards and pivots come from `public/assets/characters/manifest.json`
 * (see `src/content/assets.ts` and `design/characters/SPEC.md`).
 */
import type { CharacterId, CustomerId } from '../game/types';

export interface CharacterProfile {
  readonly id: CharacterId;
  readonly name: string;
  /** Short description used in alt text and captions. */
  readonly description: string;
  /** Synth voice blips for speech (the game ships without recorded voice). */
  readonly voice: { readonly pitch: number; readonly wave: OscillatorType };
}

export interface CustomerProfile extends CharacterProfile {
  readonly id: CustomerId;
  /** Said after a correct potion. */
  readonly successLine: string;
  /** Said after a wrong potion (a short, harmless, reversible mishap). */
  readonly mishapLine: string;
  /** What the mishap/success looks like, for captions and screen readers. */
  readonly mishapCaption: string;
  readonly successCaption: string;
}

export const WILLA: CharacterProfile = {
  id: 'willa',
  name: 'Willa',
  description: 'Willa Wisteria, the witch who runs the café',
  voice: { pitch: 330, wave: 'triangle' },
};

export const CUSTOMERS: Readonly<Record<CustomerId, CustomerProfile>> = {
  nibbles: {
    id: 'nibbles',
    name: 'Count Nibbles',
    description: 'Count Nibbles, a tiny vampire kid in a very big cape',
    voice: { pitch: 300, wave: 'triangle' },
    successLine: 'Flap flap! I can fly!',
    mishapLine: 'Mmmf! I’m a cape burrito!',
    successCaption: 'Nibbles flaps into the air, cape spread like bat wings.',
    mishapCaption: 'Nibbles’ cape wraps him up like a burrito.',
  },
  bolt: {
    id: 'bolt',
    name: 'Bolt',
    description: 'Bolt, a small patchwork monster with neck bolts',
    voice: { pitch: 150, wave: 'sawtooth' },
    successLine: 'Bzzt! Just the right zap!',
    mishapLine: 'BZZT! My hair zapped up!',
    successCaption: 'Bolt’s neck bolts glow with happy golden sparks.',
    mishapCaption: 'Bolt’s hair stands up, crackling with static.',
  },
  tutu: {
    id: 'tutu',
    name: 'Tutu',
    description: 'Tutu, a tiny mummy with glowing amber eyes',
    voice: { pitch: 420, wave: 'sine' },
    successLine: 'All wrapped up — with a bow!',
    mishapLine: 'Wheee! I’m unravelling!',
    successCaption: 'Tutu’s bandages wrap up neatly, with a bow on top.',
    mishapCaption: 'Tutu’s bandages unravel into a spinning tangle.',
  },
  howlie: {
    id: 'howlie',
    name: 'Howlie',
    description: 'Howlie, a fluffy werewolf pup',
    voice: { pitch: 260, wave: 'triangle' },
    successLine: 'AWOOO! I can howl!',
    mishapLine: 'Poof! I’m a fluffball!',
    successCaption: 'Howlie howls proudly in a soft moonbeam.',
    mishapCaption: 'Howlie’s fur puffs up into a giant poofball.',
  },
  bonnie: {
    id: 'bonnie',
    name: 'Bonnie Bones',
    description: 'Bonnie Bones, a cheerful little skeleton with a flower crown',
    voice: { pitch: 520, wave: 'sine' },
    successLine: 'Hee hee! I can’t stop giggling!',
    mishapLine: 'Clatter! My bones are jumbled!',
    successCaption: 'Bonnie giggles and dances a little jig.',
    mishapCaption: 'Bonnie’s bones jumble and rattle like a xylophone.',
  },
  zuzu: {
    id: 'zuzu',
    name: 'Zuzu',
    description: 'Zuzu, a sleepy little zombie in a purple hoodie',
    voice: { pitch: 200, wave: 'square' },
    successLine: 'ZOOM! I’m super fast!',
    mishapLine: 'Zzz… I fell asleep!',
    successCaption: 'Zuzu zooms around with sparks and speed streaks.',
    mishapCaption: 'Zuzu dozes off standing up, blowing snore bubbles.',
  },
  snaggle: {
    id: 'snaggle',
    name: 'Snaggle',
    description: 'Snaggle, a mischievous gremlin with huge ears',
    voice: { pitch: 340, wave: 'square' },
    successLine: 'Beep boop! It works!',
    mishapLine: 'Pfft! Steam from my ears!',
    successCaption: 'Snaggle holds up a glowing, fixed gadget.',
    mishapCaption: 'Steam puffs out of Snaggle’s ears.',
  },
  hissa: {
    id: 'hissa',
    name: 'Hissa',
    description: 'Hissa, a little gorgon with friendly snakes for hair and sunglasses',
    voice: { pitch: 380, wave: 'triangle' },
    successLine: 'Sss… my snakes are dancing!',
    mishapLine: 'Hisss! My snakes are in a knot!',
    successCaption: 'Hissa’s snakes sway happily, like a dance.',
    mishapCaption: 'Hissa’s snakes tie themselves into knots.',
  },
};

export function getCharacterProfile(id: CharacterId): CharacterProfile {
  if (id === 'willa') return WILLA;
  return CUSTOMERS[id];
}
