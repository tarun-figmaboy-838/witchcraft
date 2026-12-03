/**
 * All player-facing words outside the intro timeline. Short, clear, Grade 7 friendly.
 * Edit text here; engine code only fills in names and numbers.
 */
import type { CustomerId, Operation } from '../game/types';

export interface OrderRequest {
  /** Highlighted amount chip in the speech bubble, e.g. "5/8 cup". */
  readonly amount: string;
  /** The rest of the request. */
  readonly text: string;
  /** Shorter line shown again after a mistake. */
  readonly retryText: string;
}

export const ORDER_REQUESTS: Readonly<Record<CustomerId, OrderRequest>> = {
  nibbles: { amount: '5/8 cup', text: 'of Bat-Flap Potion, please? I want to fly!', retryText: 'of Bat-Flap Potion. Can I try again?' },
  bolt: { amount: '3/10 cup', text: 'My jug has too much. Can you make it just right?', retryText: 'Still too buzzy! Just right, please?' },
  tutu: { amount: '7/9 cup', text: 'of Snug-Wrap Potion, please! I’m unravelling!', retryText: 'of Snug-Wrap Potion. Can I try again?' },
  howlie: { amount: '7/12 cup', text: 'of Moon-Howl Potion, please! I can only yip.', retryText: 'of Moon-Howl Potion. Can I try again?' },
  bonnie: { amount: '1/5 cup', text: 'of Giggle Potion. Just a tiny bit!', retryText: 'of Giggle Potion. Just a tiny bit!' },
  zuzu: { amount: '4/3 cups', text: 'of Zoomies Potion, please! I’m sooo slow.', retryText: 'of Zoomies Potion… yawn… try again?' },
  snaggle: { amount: '5/6 cup', text: 'My jug has too little. Can you make it just right?', retryText: 'Still too little! Just right, please?' },
  hissa: { amount: '4/7 cup', text: 'My jug has too little. Can you make it just right?', retryText: 'Sss… still too little. Just right, please?' },
};

/**
 * Focus words in speech bubbles (coloured, bold, a soft marker — components/emphasis.ts): amounts
 * (any fraction) are found by themselves; these are the actions (the "+" / "−" before Add / Remove
 * go with them) and the ideas (two-word phrases). A potion's name ("… Potion") stands out too.
 */
export const EMPHASIS = {
  add: ['add'],
  remove: ['remove'],
  action: ['undo', 'serve'],
  ideas: [['too', 'much'], ['too', 'little'], ['too', 'many'], ['just', 'right'], ['top', 'number'], ['bottom', 'number'], ['equal', 'parts'], ['1', 'cup']],
} as const;

/** Second-miss hints (one per customer), from the concept sheet. */
export const SECOND_MISS_HINTS: Readonly<Record<CustomerId, string>> = {
  nibbles: 'No portion is 5/8. Which two make 5/8?',
  bolt: 'The jug has 7/10. Bolt wants 3/10. How much must come out?',
  tutu: 'No portion is 7/9. Which portions make 7/9?',
  howlie: 'Which two portions make 7/12? Or: start big, then take some away.',
  bonnie: 'No portion is 1/5. Add one portion, then take one away.',
  zuzu: '4/3 is more than one jug. One full jug is 3/3. How much more?',
  snaggle: 'The jug has 1/6. Snaggle wants 5/6. How much more?',
  hissa: 'You need 3/7 more. There is no 3/7. Add one portion, then take one away.',
};

/** The game's name (title sign, page title). Change it here. */
export const GAME_TITLE = 'Willa’s Potion Café';
/** How it is split over the two lines of the café's signboard. */
export const GAME_TITLE_LINES = ['Willa’s', 'Potion Café'] as const;

export const INSTRUCTIONS = {
  firstOrder: 'First choose + Add or − Remove. Then tap a portion. Each portion works once.',
  default: 'Match the order, then Serve.',
  ownJug: 'Fix their jug, then Serve.',
  modeChosen: (mode: Operation) => (mode === 'add' ? 'Tap a portion to pour it in.' : 'Tap a portion to scoop it out.'),
  readyToServe: 'Looks right? Serve!',
  chooseMode: 'First choose + Add or − Remove.',
  notEnough: 'The jug does not have that much.',
  tooFull: 'The jugs can’t hold that much.',
  serving: 'Serving…',
  pouring: 'Pouring…',
  ghostHand: 'Follow the ghost hand!',
  secondJug: 'The first jug is full. The rest flows into the next one.',
} as const;

export const REQUESTED_HINTS = {
  step: (mode: Operation, card: string) => `Try ${mode === 'add' ? '+ Add' : '− Remove'} ${card}.`,
  serve: 'It already matches. Serve it!',
  undo: (target: string) => `These cards can’t make ${target} now. Try Undo.`,
} as const;

/** "5/8 cup" → "5/8" (the sheet's narrator says just the fraction). */
const bare = (amount: string) => amount.replace(/\s+cups?$/, '');

/** A wrong serve is told in three sentences; each is its own voice clip (see voice.ts). */
const wanted = (name: string, target: string) => `${name} wanted ${bare(target)}.`;
const made = (result: string) => `You made ${bare(result)}.`;
const verdict = (tooMuch: boolean) => `That is too ${tooMuch ? 'much' : 'little'}. Try again.`;

export const FEEDBACK = {
  wanted,
  made,
  verdict,
  wrong: (name: string, target: string, result: string, tooMuch: boolean) => `${wanted(name, target)} ${made(result)} ${verdict(tooMuch)}`,
  tryAgain: 'Try again',
  resetNote: 'The jug and cards will reset.',
  right: 'Just right!',
} as const;

export const REWARD = {
  firstOrder: (name: string) => `${name} left you coins. Tap the coins.`,
  later: 'Tap the coins!',
} as const;

// The ending's lines, timeline and end card are in ending.ts.

