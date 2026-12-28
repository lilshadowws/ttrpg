import { expect, test, type Page } from '@playwright/test';
import { expectNoProblems, person, watch } from './people';

/** The game master puts a board and creatures on the table, and somebody gets hurt. */

const GAMES = ['daggerheart', 'twilight-sword', 'dnd5e-2024', 'dnd5e-2014', 'cairn', 'basic-fantasy', 'dungeon-world'];

async function table(page: Page) {
  await page.goto('/#/play');
  await page.getByRole('button', { name: 'Set up a table' }).first().click();
  const setup = page.getByRole('dialog', { name: 'Set up a table' });
  await setup.getByRole('textbox', { name: 'Name of player 1' }).fill('Anna');
  await setup.getByRole('textbox', { name: 'Name of player 2' }).fill('Bo');
  await setup.getByRole('button', { name: 'Give everyone a ready hero' }).click();
  await setup.getByRole('button', { name: 'Open the table' }).click();
  await page.waitForURL(/#\/play\/.+/);
}

async function putBoard(page: Page, words: string, name: string) {
  await page.getByRole('tab', { name: 'Board' }).click();
  await page.getByRole('button', { name: 'Choose a board' }).click();
  const picker = page.getByRole('dialog', { name: 'Put a board on the table' });
  await picker.getByPlaceholder(/Tavern/).fill(words);
  await picker.getByRole('listitem').getByRole('button', { name: new RegExp(name) }).first().click();
  await expect(picker.getByRole('heading', { name })).toBeVisible();
  await picker.getByRole('button', { name: 'Put it on the table' }).click();
  await expect(picker).toBeHidden();
  await expect(page.getByRole('heading', { name })).toBeVisible();
}

async function addFirstCreature(page: Page): Promise<string> {
  await page.getByText('Add creatures', { exact: true }).click();
  const add = page.getByRole('button', { name: /^Add .+ near the heroes$/ }).first();
  const name = /^Add (.+) near the heroes$/.exec((await add.getAttribute('aria-label')) ?? '')![1]!;
  await add.click();
  await page.getByText('Figures', { exact: true }).click();
  await expect(page.getByRole('region', { name: 'Foes' }).getByRole('listitem')).toHaveCount(1);
  return name;
}

for (const game of GAMES) {
  test(`a board, a foe and a wound in ${game}`, async ({ browser }) => {
    const page = await person(browser, { game });
    await table(page);
    await putBoard(page, 'tavern', 'The Kettle and Crow');
    await expect(page.getByRole('region', { name: 'Heroes' }).getByRole('listitem')).toHaveCount(2);
    const name = await addFirstCreature(page);

    const foes = page.getByRole('region', { name: 'Foes' });
    const row = foes.getByRole('button', { name: new RegExp(`^${name.replace(/[^\w ]/g, '.')}`) }).first();
    const before = await row.innerText();
    await row.click({ modifiers: ['Control'] });
    await page.getByRole('button', { name: 'Damage', exact: true }).click();
    const card = page.getByRole('region', { name: 'Damage' });
    await card.getByRole('spinbutton', { name: 'How much' }).fill('99');
    await card.getByRole('button', { name: 'Apply' }).click();
    await expect(card).toBeHidden();
    await expect(page.getByText(/^Defeated: /)).toBeVisible();

    await page.getByRole('button', { name: 'Undo the last change' }).click();
    await expect(row).toHaveText(before.replace(/\n/g, ''));
    expectNoProblems(page);
    await page.context().close();
  });
}

test('a board that is made new each time', async ({ browser }) => {
  const page = await person(browser, { game: 'dnd5e-2024' });
  await table(page);
  await page.getByRole('tab', { name: 'Board' }).click();
  await page.getByRole('button', { name: 'Choose a board' }).click();
  const picker = page.getByRole('dialog', { name: 'Put a board on the table' });
  const made = picker.locator('section').filter({ has: page.getByRole('heading', { name: 'Made new each time' }) });
  await made.getByRole('button').first().click();
  await picker.getByRole('button', { name: 'Lay it out differently' }).click();
  await picker.getByRole('button', { name: 'Put it on the table' }).click();
  await expect(picker).toBeHidden();
  await expect(page.getByRole('region', { name: 'Heroes' })).toBeVisible();
  expectNoProblems(page);
  await page.context().close();
});

test('the board is drawn in 3D with everybody on it', async ({ page }) => {
  test.slow();
  await page.addInitScript(() => {
    localStorage.setItem('ttrpg.graphics.quality', '"low"');
    localStorage.setItem('ttrpg.game', '"dnd5e-2024"');
  });
  watch(page);
  await table(page);
  await putBoard(page, 'red ring', 'The Red Ring');
  const stage = page.locator('main canvas').first();
  await expect(stage).toBeVisible();
  // Names of heroes stand over their figures once these are on the board.
  await addFirstCreature(page);
  await expect(page.getByText('The table did not open')).toHaveCount(0);
  const picture = await stage.screenshot();
  expect(picture.byteLength).toBeGreaterThan(40_000);
  expectNoProblems(page);
});

test('a hero comes onto the board with the button', async ({ browser }) => {
  test.setTimeout(300_000);
  const context = await browser.newContext({ viewport: { width: 1200, height: 700 }, deviceScaleFactor: 0.5 });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('ttrpg.graphics.quality', '"low"');
    localStorage.setItem('ttrpg.game', '"dnd5e-2024"');
  });
  watch(page);
  await table(page);
  await putBoard(page, 'tavern', 'The Kettle and Crow');
  const heroes = page.getByRole('region', { name: 'Heroes' }).getByRole('listitem');
  await expect(heroes).toHaveCount(2);

  // Somebody from the list of finished heroes joins.
  await page.getByRole('button', { name: /^Add hero/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Add a hero to the board' });
  await dialog.locator('section').filter({ has: page.getByRole('heading', { name: 'Ready heroes' }) }).getByRole('listitem').getByRole('button').last().click();
  await expect(dialog).toBeHidden({ timeout: 60_000 });
  await expect(heroes).toHaveCount(3);
  expectNoProblems(page);
  await context.close();
});

test('a new board starts with a river, and a path is drawn over it', async ({ browser }) => {
  test.setTimeout(240_000);
  const context = await browser.newContext({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 0.5 });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('ttrpg.graphics.quality', '"low"');
    localStorage.setItem('ttrpg.game', '"dnd5e-2024"');
  });
  watch(page);
  await page.goto('/#/boards');
  await page.getByRole('button', { name: 'New board' }).click();
  await page.getByRole('button', { name: 'River' }).click();
  await page.getByRole('button', { name: 'Draw on it' }).click();
  await page.waitForURL(/#\/boards\/.+/);
  const undo = page.getByRole('button', { name: /^Undo/ });
  await expect(undo).toBeDisabled();
  await page.getByRole('toolbar', { name: 'Drawing tools' }).getByRole('button', { name: 'Paths' }).click();
  await page.waitForTimeout(2000);
  await page.mouse.move(480, 330);
  await page.mouse.down();
  await page.mouse.move(560, 350, { steps: 3 });
  await page.mouse.move(700, 420, { steps: 3 });
  await page.mouse.up();
  await expect(undo).toBeEnabled({ timeout: 20_000 });
  expectNoProblems(page);
  await context.close();
});
