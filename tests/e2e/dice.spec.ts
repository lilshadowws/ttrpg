import { expect, test, type Page } from '@playwright/test';

/** Opens a page with a chosen game, low picture quality and quick throws. */
async function open(page: Page, path: string, game = 'daggerheart') {
  await page.addInitScript((id) => {
    if (localStorage.getItem('ttrpg.game')) return;
    localStorage.setItem('ttrpg.game', JSON.stringify(id));
    localStorage.setItem('ttrpg.graphics.quality', '"low"');
    localStorage.setItem('ttrpg.dice.motion', '"short"');
  }, game);
  await page.goto(`/#${path}`);
}

const card = (page: Page) => page.locator('.plaque-frame.pointer-events-auto');

test('a roll shows its result, lands in the history and can be saved', async ({ page }) => {
  await open(page, '/dice');
  await page.getByRole('button', { name: 'Roll', exact: true }).click();
  await expect(card(page)).toContainText(/with Hope|with Fear|Critical/, { timeout: 40_000 });
  await page.getByRole('tab', { name: 'History' }).click();
  await expect(page.getByText('Action roll').first()).toBeVisible();

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('textbox', { name: 'Name of this roll' }).fill('Leap over the gap');
  await page.getByRole('textbox', { name: 'Name of this roll' }).press('Enter');
  await expect(page.getByText('Leap over the gap', { exact: true })).toBeVisible();
});

test('values of real dice are read by the rules of the game', async ({ page }) => {
  await open(page, '/dice', 'twilight-sword');
  await page.getByRole('button', { name: /real dice/i }).click();
  await page.locator('form input[inputmode=numeric]').first().fill('1');
  await page.getByRole('button', { name: 'Read the dice' }).click();
  await expect(card(page)).toContainText('a perfect roll', { timeout: 40_000 });
});

test('own dice are saved by themselves and used for the game', async ({ page }) => {
  await open(page, '/dice/workshop');
  await page.getByRole('radio', { name: 'Glass', exact: true }).click();
  await page.getByRole('textbox', { name: 'Name of these dice' }).fill('Sea of glass');
  await page.getByRole('button', { name: 'Use these dice' }).click();
  await expect(page.getByRole('link', { name: 'Go and roll' })).toBeVisible();
  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Name of these dice' })).toHaveValue('Sea of glass');
  await expect(page.getByRole('radio', { name: 'Glass', exact: true })).toBeChecked();
  await page.getByRole('link', { name: 'Go and roll' }).click();
  await expect(page.getByRole('button', { name: 'Sea of glass' })).toBeVisible();
});

test('a tray can be made, taken back and thrown on', async ({ page }) => {
  await open(page, '/dice/workshop?part=tray');
  await page.getByRole('radio', { name: 'Hexagon' }).click();
  await page.getByRole('tab', { name: 'Floor' }).click();
  await page.getByRole('radio', { name: 'Lava' }).click();
  await page.getByRole('button', { name: 'Take back' }).click();
  await expect(page.getByRole('radio', { name: 'Lava' })).not.toBeChecked();
  await page.getByRole('button', { name: 'Do it again' }).click();
  await expect(page.getByRole('radio', { name: 'Lava' })).toBeChecked();
  await page.getByRole('button', { name: 'Throw', exact: true }).click();
  await expect(page.getByRole('button', { name: 'My Duality' })).toBeVisible();
});
