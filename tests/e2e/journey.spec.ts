import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

/**
 * Browser tests against the production build (`npm run build`, served by `vite preview`).
 * Reduced motion is emulated so looping CSS animations settle and elements are clickable;
 * game timings are unchanged.
 */

type Step = readonly ['add' | 'remove', string];

/** One verified solution per order, by card label. */
const SOLUTIONS: ReadonlyArray<readonly Step[]> = [
  [['add', '4/8'], ['add', '1/8']],
  [['remove', '4/10']],
  [['add', '5/9'], ['add', '2/9']],
  [['add', '9/12'], ['remove', '2/12']],
  [['add', '4/5'], ['remove', '3/5']],
  [['add', '3/3'], ['add', '1/3']],
  [['add', '5/6'], ['remove', '1/6']],
  [['add', '5/7'], ['remove', '2/7']],
];

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function tap(locator: Locator) {
  await expect(locator).toBeEnabled();
  await locator.click();
}

async function startGame(page: Page) {
  await page.goto('/');
  await tap(page.getByTestId('start'));
  await tap(page.getByTestId('skip-intro'));
  await tap(page.getByTestId('skip-tutorial'));
  await expect(page.getByTestId('cafe')).toBeVisible();
}

async function pour(page: Page, [op, label]: Step) {
  await tap(page.getByTestId(`mode-${op}`));
  await tap(page.getByTestId(`card-${label}`));
  // The card is used once the pour commits; input returns after the short pour.
  await expect(page.getByTestId(`card-${label}`)).toBeDisabled();
  await expect(page.getByTestId(`mode-${op}`)).toBeEnabled();
}

async function serveAndCollect(page: Page, expectedCoins: number, last = false) {
  await tap(page.getByTestId('serve'));
  await tap(page.getByTestId('collect-coins'));
  // After the last order the game moves to the ending screen (checked separately).
  if (!last) await expect(page.getByTestId('coins')).toHaveAttribute('aria-label', `${expectedCoins} coins`);
}

test('full journey: all eight orders, ending at 8/8 and exactly 24 coins', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await startGame(page);
  for (let i = 0; i < SOLUTIONS.length; i += 1) {
    for (const step of SOLUTIONS[i]!) await pour(page, step);
    await serveAndCollect(page, (i + 1) * 3, i === SOLUTIONS.length - 1);
  }
  // The closing cutscene plays outside the café (3D); Skip lands on the end card. Without WebGL
  // the end card shows at once (no Skip).
  await expect(page.getByTestId('results')).toBeVisible();
  const skip = page.getByTestId('skip-ending');
  if (await skip.isVisible()) await skip.click();
  await expect(page.getByTestId('final-stats')).toHaveText('Orders 8/8 · Coins 24');
  await expect(page.getByTestId('play-again')).toBeFocused();
  expect(errors).toEqual([]);
  // Play again starts a fresh game (the intro).
  await page.getByTestId('play-again').click();
  await expect(page.getByTestId('skip-intro')).toBeVisible();
});

test('wrong serve shows the target and gap, resets the jug, escalates hints, never costs coins', async ({ page }) => {
  await startGame(page);
  const miss = async () => {
    await pour(page, ['add', '4/8']);
    await pour(page, ['add', '2/8']);
    await tap(page.getByTestId('serve'));
    await expect(page.getByTestId('instruction')).toContainText('Count Nibbles wanted 5/8. You made 6/8. That is too much. Try again.');
    await expect(page.getByTestId('target-tag')).toContainText('Target 5/8');
    await expect(page.getByTestId('gap-tag')).toHaveText('1 part too much');
    await tap(page.getByTestId('try-again'));
    await expect(page.getByTestId('recipe')).toContainText('The jug is empty.');
    await expect(page.getByTestId('card-4/8')).toBeEnabled();
  };
  await miss();
  await miss();
  await expect(page.getByTestId('instruction')).toHaveText('No portion is 5/8. Which two make 5/8?');
  await miss();
  await expect(page.getByTestId('ghost-hand')).toHaveAttribute('data-active', 'true');
  await expect(page.getByTestId('coins')).toHaveAttribute('aria-label', '0 coins');
});

test('own-jug order resets to its starting fill after a wrong serve', async ({ page }) => {
  await startGame(page);
  for (const step of SOLUTIONS[0]!) await pour(page, step);
  await serveAndCollect(page, 3);
  await expect(page.getByTestId('recipe')).toContainText('7/10');
  await pour(page, ['remove', '5/10']);
  await tap(page.getByTestId('serve'));
  await expect(page.getByTestId('instruction')).toContainText('too little');
  await tap(page.getByTestId('try-again'));
  await expect(page.getByTestId('recipe')).toHaveText(/7\/10$/);
  await expect(page.getByTestId('vessel-0')).toHaveAttribute('data-units', '7');
});

test('a refresh always returns to the title banner', async ({ page }) => {
  await startGame(page);
  for (const step of SOLUTIONS[0]!) await pour(page, step);
  await tap(page.getByTestId('serve'));
  await expect(page.getByTestId('collect-coins')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('title-screen')).toBeVisible();
  await expect(page.getByTestId('start')).toBeVisible();
});

test('pause and Help keep the exact game state', async ({ page }) => {
  await startGame(page);
  await pour(page, ['add', '4/8']);
  await tap(page.getByTestId('pause-button'));
  await expect(page.getByTestId('dialog')).toBeVisible();
  // Help practice from the pause menu
  await page.getByRole('button', { name: /How to pour/ }).click();
  const help = page.getByTestId('dialog');
  await expect(help.getByTestId('practice')).toBeVisible();
  await tap(help.getByTestId('mode-add'));
  await tap(help.getByTestId('card-3/4'));
  await tap(help.getByTestId('practice-done'));
  await expect(page.getByTestId('dialog')).toHaveCount(0);
  await expect(page.getByTestId('recipe')).toContainText('4/8');
  await expect(page.getByTestId('vessel-0')).toHaveAttribute('data-units', '4');
  await expect(page.getByTestId('mode-add')).toHaveAttribute('aria-pressed', 'true');
});

test('keyboard only: choose, pour, serve and collect', async ({ page }) => {
  await startGame(page);
  await expect(page.getByTestId('mode-add')).toBeEnabled();
  await page.keyboard.press('a');
  await page.keyboard.press('4');
  await expect(page.getByTestId('card-4/8')).toBeDisabled();
  await expect(page.getByTestId('mode-add')).toBeEnabled();
  await page.keyboard.press('1');
  await expect(page.getByTestId('card-1/8')).toBeDisabled();
  await expect(page.getByTestId('serve')).toBeEnabled();
  await page.keyboard.press('s');
  await expect(page.getByTestId('collect-coins')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('coins')).toHaveAttribute('aria-label', '3 coins');
});

test('plays without audio when Web Audio is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    // @ts-expect-error simulate a browser without Web Audio
    delete window.AudioContext;
    // @ts-expect-error simulate a browser without Web Audio
    delete window.webkitAudioContext;
  });
  await startGame(page);
  await pour(page, ['add', '4/8']);
  await expect(page.getByTestId('recipe')).toContainText('4/8');
});

test('still playable when painted art fails to load', async ({ page }) => {
  await page.route('**/assets/art/**', (route) => route.abort());
  await startGame(page);
  await pour(page, ['add', '4/8']);
  await pour(page, ['add', '1/8']);
  await tap(page.getByTestId('serve'));
  await expect(page.getByTestId('collect-coins')).toBeVisible();
});
