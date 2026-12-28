import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { expectNoProblems, person, watch } from './people';

/** The way of a new person through the app, without internet, and with everything saved on the device. */

const GAMES = ['daggerheart', 'twilight-sword', 'dnd5e-2024', 'dnd5e-2014', 'cairn', 'basic-fantasy', 'dungeon-world', 'homebrew'];
const SCREENS = ['/', '/play', '/characters', '/characters/new', '/dice', '/dice/workshop', '/boards', '/compendium', '/learn', '/online', '/settings', '/credits'];

test('from the first visit to the first turn, and back the next day', async ({ page }) => {
  test.setTimeout(240_000);
  await page.addInitScript(() => localStorage.setItem('ttrpg.graphics.quality', '"low"'));
  watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: /^Twilight Sword/ }).first().click();
  await page.getByRole('link', { name: 'Play', exact: true }).click();
  await page.getByRole('button', { name: 'Set up a table' }).first().click();

  const setup = page.getByRole('dialog', { name: 'Set up a table' });
  await setup.getByRole('textbox', { name: 'Name of the table' }).fill('The Hollow Lantern');
  await setup.getByRole('textbox', { name: 'Name of player 1' }).fill('Anna');
  await setup.getByRole('textbox', { name: 'Name of player 2' }).fill('Bo');
  await setup.getByRole('button', { name: 'Give everyone a ready hero' }).click();
  await setup.getByRole('button', { name: 'Open the table' }).click();
  await page.waitForURL(/#\/play\/.+/);

  await page.getByRole('tab', { name: 'Notes' }).click();
  await page.getByRole('button', { name: 'New page' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('The old mill');
  await page.getByRole('textbox', { name: 'Text' }).fill('Someone is *still* living there.');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Someone is still living there.')).toBeVisible();

  // The next day.
  await page.goto('/#/play');
  await page.reload();
  await page.getByRole('link', { name: 'The Hollow Lantern' }).click();
  await page.getByRole('tab', { name: 'Notes' }).click();
  await expect(page.getByText('The old mill')).toBeVisible();
  expectNoProblems(page);
});

for (const game of GAMES) {
  test(`every screen opens for ${game}`, async ({ browser }) => {
    const page = await person(browser, { game });
    for (const screen of SCREENS) {
      await page.goto(`/#${screen}`);
      const main = page.locator('main, [role=main]').first();
      await expect(main.getByRole('heading').first(), screen).toBeVisible();
      await expect(main.getByText('Loading', { exact: true }), screen).toHaveCount(0);
      await expect(page.getByText('This screen did not open'), screen).toHaveCount(0);
    }
    expectNoProblems(page);
    await page.context().close();
  });
}

test('a board is drawn, saved, and played on', async ({ browser }) => {
  // The one test that needs the real 3D board, in a small window because software draws it slowly.
  test.setTimeout(240_000);
  const context = await browser.newContext({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 0.5 });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('ttrpg.graphics.quality', '"low"');
    localStorage.setItem('ttrpg.game', '"dnd5e-2024"');
  });
  watch(page);
  await page.goto('/#/boards?show=blank:open-field');
  await page.getByRole('button', { name: 'Draw on it' }).click();
  await page.waitForURL(/#\/boards\/.+/);
  const undo = page.getByRole('button', { name: /^Undo/ });
  await expect(undo).toBeDisabled();
  await page.getByRole('toolbar', { name: 'Drawing tools' }).getByRole('button', { name: 'Room' }).click();
  await page.waitForTimeout(2000);
  await page.mouse.move(560, 330);
  await page.mouse.down();
  await page.mouse.move(640, 380, { steps: 3 });
  await page.mouse.move(700, 420, { steps: 3 });
  await page.mouse.up();
  await expect(undo).toBeEnabled({ timeout: 20_000 });
  await undo.click();
  await expect(undo).toBeDisabled();
  await page.getByRole('button', { name: /^Redo/ }).click();
  await expect(undo).toBeEnabled();

  await page.getByRole('button', { name: 'Size and place' }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('The stone hut');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Add heroes and play' }).click();
  const setup = page.getByRole('dialog', { name: 'Set up a table' });
  await expect(setup.getByText('The stone hut')).toBeVisible();
  await setup.getByRole('button', { name: 'Open the table' }).click();
  await page.waitForURL(/#\/play\/.+/);
  await page.getByRole('tab', { name: 'Board' }).click();
  await expect(page.getByRole('heading', { name: 'The stone hut' })).toBeVisible({ timeout: 30_000 });

  await page.goto('/#/boards');
  await expect(page.getByRole('button', { name: 'The stone hut' })).toBeVisible();
  expectNoProblems(page);
  await context.close();
});

test('characters move to another browser as one file', async ({ browser }) => {
  const old = await person(browser, { game: 'dnd5e-2024' });
  await old.goto('/#/characters/new');
  await old.getByRole('button', { name: /^Take / }).first().click();
  await old.getByRole('button', { name: 'Save hero' }).click();
  await old.waitForURL(/#\/characters\/(?!new).+/);
  const name = (await old.getByRole('heading', { level: 1 }).first().innerText()).trim();
  await old.goto('/#/settings');
  const [download] = await Promise.all([old.waitForEvent('download'), old.getByRole('button', { name: 'Save a backup' }).click()]);
  const file = await download.path();
  expect(readFileSync(file).length).toBeGreaterThan(500);

  const fresh = await person(browser, { game: 'dnd5e-2024' });
  await fresh.goto('/#/settings');
  const [chooser] = await Promise.all([fresh.waitForEvent('filechooser'), fresh.getByRole('button', { name: 'Open a file' }).click()]);
  await chooser.setFiles({ name: download.suggestedFilename(), mimeType: 'application/octet-stream', buffer: readFileSync(file) });
  await fresh.getByRole('dialog').getByRole('button', { name: 'Save on this device' }).click();
  await expect(fresh.getByRole('dialog')).toBeHidden();
  await fresh.goto('/#/characters');
  await expect(fresh.getByText(name).first()).toBeVisible();
  expectNoProblems(old, fresh);
  await old.context().close();
  await fresh.context().close();
});

test.describe('without internet', () => {
  test.use({ serviceWorkers: 'allow' });

  test('the app opens again and keeps working', async ({ page, context }) => {
    await page.addInitScript(() => localStorage.setItem('ttrpg.graphics.quality', '"low"'));
    watch(page);
    await page.goto('/');
    await page.getByRole('button', { name: /^Cairn/ }).first().click();
    await page.goto('/#/settings');
    await expect(page.getByText('Ready. Everything is on this device.')).toBeVisible({ timeout: 60_000 });

    await context.setOffline(true);
    await page.goto('/#/compendium');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Compendium' })).toBeVisible();
    await page.getByRole('link', { name: 'Learn' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expectNoProblems(page);
  });
});
