import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { expectNoProblems, person, watch } from './people';

/** The way of a new person through the app, without internet, and with everything saved on the device. */

const GAMES = ['daggerheart', 'twilight-sword', 'dnd5e-2024', 'dnd5e-2014', 'cairn', 'basic-fantasy', 'dungeon-world', 'homebrew'];
const SCREENS = ['/', '/play', '/characters', '/characters/new', '/dice', '/dice/workshop', '/boards', '/compendium', '/learn', '/online', '/settings', '/credits'];

test('from the first visit to the first turn, and back the next day', async ({ page }) => {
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
