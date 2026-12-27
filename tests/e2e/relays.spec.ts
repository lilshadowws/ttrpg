import { expect, test } from '@playwright/test';
import { expectNoProblems, hostTable, join, openTab, person, say, takeHero } from './people';

/**
 * The same with the public relays that a published app uses. It needs the internet and strangers' servers, so it only
 * runs when asked: PUBLIC_RELAYS=1 npm run e2e -- relays
 */
test.skip(!process.env.PUBLIC_RELAYS, 'Set PUBLIC_RELAYS=1 to try the public relays.');

/** The relay that comes with `npm run preview` stays out of it. */
const withoutOwnRelay = (page: Awaited<ReturnType<typeof person>>) =>
  page.context().routeWebSocket(/\/relay$/, (socket) => void socket.close());

test('the public relays answer', async ({ browser }) => {
  const page = await person(browser);
  await withoutOwnRelay(page);
  await page.goto('/#/online');
  await page.getByText('Test it before the game').click();
  await page.getByRole('button', { name: 'Test the connection' }).click();
  const verdict = page.locator('details').getByRole('status').last();
  await expect(verdict).toHaveText(/ready for an online game|can play online|No relay answers/, { timeout: 20_000 });
  const lines = (await page.locator('details').getByRole('listitem').allInnerTexts()).map((line) => line.replace(/\s+/g, ' '));
  console.log([...lines, await verdict.innerText()].join('\n'));
  expect(lines.filter((line) => / ms$/.test(line)).length).toBeGreaterThan(1);
});

for (const relayOnly of [false, true]) {
  test(`people meet through the public relays${relayOnly ? ' and stay on them' : ' and connect directly'}`, async ({ browser }) => {
    const gm = await person(browser);
    await withoutOwnRelay(gm);
    const { code } = await hostTable(gm);
    await gm.keyboard.press('Escape');
    const ana = await person(browser, { relayOnly });
    await withoutOwnRelay(ana);
    const start = Date.now();
    await join(ana, code, 'Ana');
    console.log(`In after ${Date.now() - start} ms`);
    const hero = await takeHero(ana);
    await openTab(gm, 'Party');
    await expect(gm.getByText(hero).first()).toBeVisible();
    for (const page of [gm, ana]) await openTab(page, 'Chat');
    await say(ana, 'Hello across the net');
    await expect(gm.getByText('Hello across the net')).toBeVisible();
    await ana.waitForTimeout(3_000);
    await ana.getByRole('button', { name: /^Online table/ }).click();
    const connection = ana.getByText(relayOnly ? /^Relay, / : /^Direct, /);
    await expect(connection).toBeVisible();
    console.log(await connection.innerText());
    expectNoProblems(gm, ana);
  });
}
