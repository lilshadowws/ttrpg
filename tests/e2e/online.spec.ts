import { expect, test } from '@playwright/test';
import {
  cable,
  expectNoProblems,
  fillIn,
  hostTable,
  join,
  openTab,
  person,
  say,
  takeHero,
} from './people';

/**
 * Online play with a browser for each person. They find each other through the relay that `npm run preview` brings
 * along, so this needs no internet. Whether the public relays answer is checked in `relays.spec.ts`.
 */

test('three people play together', async ({ browser }) => {
  const gm = await person(browser);
  const { code, link } = await hostTable(gm);
  await gm.keyboard.press('Escape');

  // One follows the link, the other types the code.
  const ana = await person(browser);
  await ana.goto(link);
  await fillIn(ana, 'Ana');
  await ana.waitForURL(/#\/play\/.+/);
  const anasHero = await takeHero(ana, 0);

  const ben = await person(browser);
  await ben.goto('/#/online');
  await ben.getByRole('textbox', { name: 'Table code' }).pressSequentially(code.replace('-', '').toLowerCase());
  await ben.getByRole('button', { name: 'Join', exact: true }).click();
  await fillIn(ben, 'Ben');
  await ben.waitForURL(/#\/play\/.+/);
  const bensHero = await takeHero(ben, 1);
  expect(bensHero).not.toBe(anasHero);

  await openTab(gm, 'Party');
  await expect(gm.getByText(anasHero).first()).toBeVisible();
  await expect(gm.getByText(bensHero).first()).toBeVisible();
  await expect(gm.getByRole('button', { name: 'Online table, 2 connected' })).toBeVisible();

  // Talk, and a whisper that not everyone gets to read.
  for (const page of [gm, ana, ben]) await openTab(page, 'Chat');
  await say(ana, 'Hello from Ana');
  await expect(ben.getByText('Hello from Ana')).toBeVisible();
  await say(gm, '/w Ana The ring is cursed');
  await expect(ana.getByText('The ring is cursed')).toBeVisible();
  await say(gm, 'Who opens the gate?');
  await expect(ben.getByText('Who opens the gate?')).toBeVisible();
  await expect(ben.getByText('The ring is cursed')).toHaveCount(0);

  // Dice: the table decides, and everyone sees the same number.
  await say(ben, '/r 3d6+2 Climbing');
  const slip = (page: typeof gm) => page.getByRole('button', { name: /Climbing/ }).first();
  await expect(slip(ben)).toBeVisible();
  const total = async (page: typeof gm) => /\n(\d+)\s*$/.exec(await slip(page).innerText())?.[1];
  await expect.poll(() => total(ben), { timeout: 20_000 }).toMatch(/^\d+$/);
  await expect.poll(() => total(ana), { timeout: 20_000 }).toBe(await total(ben));
  await expect.poll(() => total(gm), { timeout: 20_000 }).toBe(await total(ben));

  // The spotlight goes to whoever asks for it.
  await gm.getByRole('button', { name: 'Track the spotlight' }).click();
  await ana.getByRole('button', { name: 'Ask for the spotlight' }).click();
  await gm.getByRole('button', { name: 'Give it' }).click();
  await expect(ana.getByText('Your turn')).toBeVisible();
  await expect(ana.getByRole('button', { name: 'Ask for the spotlight' })).toBeVisible();

  // Taking back is for the game master's own doing. What Ana said stays.
  await gm.getByRole('button', { name: 'Undo the last change' }).click();
  await expect(ana.getByText('Your turn')).toHaveCount(0);
  await expect(ben.getByText('Hello from Ana')).toBeVisible();
  expectNoProblems(gm, ana, ben);
});

test('a reload brings everyone back to the table', async ({ browser }) => {
  const gm = await person(browser);
  const { code } = await hostTable(gm);
  await gm.keyboard.press('Escape');
  const ana = await person(browser);
  await join(ana, code, 'Ana');
  const hero = await takeHero(ana);

  await ana.reload();
  await expect(ana.getByRole('heading', { name: hero })).toBeVisible();
  await expect(ana.getByRole('dialog', { name: 'Who do you play?' })).toHaveCount(0);

  // The table itself goes away and opens again under the same code.
  await gm.reload();
  await expect(gm.getByRole('button', { name: 'Online table, 1 connected' })).toBeVisible({ timeout: 40_000 });
  await openTab(gm, 'Chat');
  await openTab(ana, 'Chat');
  await say(gm, 'Everyone still here?');
  await expect(ana.getByText('Everyone still here?')).toBeVisible();

  // Leaving and coming back keeps the seat and the hero.
  await ana.getByRole('button', { name: /^Online table/ }).click();
  await ana.getByText('Leave the table', { exact: true }).click();
  await ana.getByRole('dialog', { name: 'Leave the table?' }).getByRole('button', { name: 'Leave the table' }).click();
  await expect(gm.getByRole('button', { name: 'Online table, 0 connected' })).toBeVisible();
  await ana.getByRole('button', { name: 'Go to the table' }).click();
  await ana.waitForURL(/#\/play\/.+/);
  await openTab(ana, 'Sheet');
  await expect(ana.getByRole('heading', { name: hero })).toBeVisible();

  // The game goes on without the others, and they are told.
  await gm.getByRole('button', { name: /^Online table/ }).click();
  await gm.getByRole('button', { name: 'Stop', exact: true }).click();
  await gm.getByRole('dialog').getByRole('button', { name: 'Stop playing online' }).click();
  await expect(ana.getByText('The table is closed')).toBeVisible();
  // The hero went home with the player.
  await ana.goto('/#/characters');
  await expect(ana.getByText(hero).first()).toBeVisible();
  expectNoProblems(gm, ana);
});

test('without a direct connection the relay carries everything, and a lost connection heals', async ({ browser }) => {
  const gm = await person(browser);
  const { code } = await hostTable(gm);
  await gm.keyboard.press('Escape');
  const ana = await person(browser, { relayOnly: true });
  const line = await cable(ana);
  await join(ana, code, 'Ana');
  await takeHero(ana);
  await ana.getByRole('button', { name: /^Online table/ }).click();
  await expect(ana.getByText(/^Relay/)).toBeVisible();
  await ana.keyboard.press('Escape');
  for (const page of [gm, ana]) await openTab(page, 'Chat');

  await line.pull();
  await expect(ana.getByText(/This device is offline|Connection lost/)).toBeVisible({ timeout: 40_000 });
  // What people do meanwhile is not lost.
  await say(ana, 'Written in the tunnel');
  await say(gm, 'We wait for you');
  line.plugIn();
  await expect(gm.getByText('Written in the tunnel')).toBeVisible({ timeout: 40_000 });
  await expect(ana.getByText('We wait for you')).toBeVisible();
  await expect(ana.getByText(/This device is offline|Connection lost/)).toHaveCount(0);
  expectNoProblems(gm, ana);
});

test('the game master decides who comes in', async ({ browser }) => {
  const gm = await person(browser);
  const { code } = await hostTable(gm);
  const invitation = gm.getByRole('dialog', { name: /Invite/ });
  await invitation.getByText('Ask me before someone comes in').click();
  await gm.keyboard.press('Escape');

  const eve = await person(browser);
  await eve.goto(`/#/join/${code}`);
  await fillIn(eve, 'Eve');
  await expect(eve.getByRole('heading', { name: 'At the door' })).toBeVisible();
  await gm.getByRole('button', { name: 'Turn away' }).click();
  await expect(eve.getByText('You were not let in')).toBeVisible();

  const ana = await person(browser);
  await ana.goto(`/#/join/${code}`);
  await fillIn(ana, 'Ana');
  await gm.getByRole('button', { name: 'Let in' }).click();
  await ana.waitForURL(/#\/play\/.+/);

  // Locked for new people, open for those who belong here.
  await openTab(gm, 'People');
  await gm.getByText('Let nobody new in').click();
  await eve.getByRole('button', { name: /Go in as Eve/ }).click();
  await expect(eve.getByText('This table lets nobody new in')).toBeVisible();
  await ana.reload();
  await expect(ana.getByRole('button', { name: 'Online table: Connected' })).toBeVisible();

  await gm.getByRole('button', { name: 'More about Ana' }).click();
  await gm.getByRole('menuitem', { name: 'Remove Ana' }).click();
  await gm.getByRole('dialog', { name: 'Remove Ana?' }).getByRole('button', { name: 'Remove Ana' }).click();
  await expect(ana.getByText('You are no longer at this table')).toBeVisible();
  await expect(gm.getByText('One person was removed')).toBeVisible();
  expectNoProblems(gm, ana, eve);
});

test('letters reach only those they are for, and the big screen shows no secrets', async ({ browser }) => {
  const gm = await person(browser);
  const { code } = await hostTable(gm);
  await gm.keyboard.press('Escape');
  const ana = await person(browser);
  await join(ana, code, 'Ana');
  await takeHero(ana, 0);
  const ben = await person(browser);
  await join(ben, code, 'Ben');
  await takeHero(ben, 1);

  // A TV, where somebody typed the code.
  const tv = await person(browser, { viewport: { width: 1280, height: 720 } });
  await tv.goto('/#/watch');
  await tv.getByRole('textbox', { name: 'Table code' }).fill(code);
  await tv.getByRole('button', { name: 'Show', exact: true }).click();
  await tv.waitForURL(/#\/play\/.+/);

  await openTab(gm, 'Handouts');
  const write = async (title: string, text: string, only?: string) => {
    await gm.getByRole('button', { name: 'New handout' }).click();
    const editor = gm.getByRole('dialog', { name: 'New handout' });
    await editor.getByRole('textbox', { name: 'Title' }).fill(title);
    await editor.getByRole('textbox', { name: 'Text' }).fill(text);
    if (only) {
      await editor.getByText('Some players').click();
      await editor.getByRole('button', { name: only }).click();
    }
    await editor.getByRole('button', { name: 'Save and show it now' }).click();
    await expect(editor).toBeHidden();
  };
  await write('A letter with a black seal', 'Come alone.', 'Ana');
  await expect(ana.getByRole('dialog', { name: 'A letter with a black seal' })).toBeVisible();
  await expect(ben.getByText('A letter with a black seal')).toHaveCount(0);
  await expect(tv.getByText('A letter with a black seal')).toHaveCount(0);
  await ana.keyboard.press('Escape');

  await write('Wanted', 'Five hundred gold, dead or alive.');
  for (const page of [ana, ben]) await expect(page.getByRole('dialog', { name: 'Wanted' })).toBeVisible();
  await expect(tv.getByRole('heading', { name: 'Wanted' })).toBeVisible();
  // What a device should not know is not on it, visible or not.
  const known = (page: typeof tv) =>
    page.evaluate(async () => {
      const databases = await indexedDB.databases();
      return JSON.stringify([databases.map((one) => one.name), { ...localStorage }, document.documentElement.outerHTML]);
    });
  for (const page of [ben, tv]) expect(await known(page)).not.toContain('black seal');
  expectNoProblems(gm, ana, ben, tv);
});

test('a second window of the game master shows the table without secrets', async ({ browser }) => {
  const gm = await person(browser);
  await gm.goto('/#/play');
  await gm.getByRole('button', { name: /Set up a table/ }).first().click();
  await gm.getByRole('button', { name: 'Open the table' }).click();
  await gm.waitForURL(/#\/play\/.+/);
  await gm.getByRole('button', { name: 'Table', exact: true }).click();
  const [second] = await Promise.all([
    gm.context().waitForEvent('page'),
    gm.getByRole('menuitem', { name: /Second screen/ }).click(),
  ]);
  await second.waitForURL(/#\/play\/.+/);
  await expect(second.getByRole('tab')).toHaveCount(0);
  await gm.getByRole('button', { name: 'Gain 1 Fear' }).click();
  await expect(second.getByText(/^Fear/).locator('..')).toContainText('1');
  // It closes together with the table.
  await gm.goto('about:blank');
  await expect(second.getByText(/closed|reloading/).first()).toBeVisible({ timeout: 30_000 });
});
