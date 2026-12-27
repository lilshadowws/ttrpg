import { expect, test, type Page } from '@playwright/test';
import { expectNoProblems, fillIn, hostTable, openTab, person, say, takeHero } from './people';

/**
 * The same with the public relays that a published app uses. It needs the internet and strangers' servers, so it only
 * runs when asked: PUBLIC_RELAYS=1 npm run e2e -- relays
 */
test.skip(!process.env.PUBLIC_RELAYS, 'Set PUBLIC_RELAYS=1 to try the public relays.');

test('the public relays answer', async ({ browser }) => {
  const page = await person(browser, { publicRelays: true });
  await page.goto('/#/online');
  await page.getByText('Test it before the game').click();
  await page.getByRole('button', { name: 'Test the connection' }).click();
  const verdict = page.locator('details').getByRole('status').last();
  await expect(verdict).toHaveText(/ready for an online game|can play online|No relay answers/, { timeout: 30_000 });
  // The slow ones get their time as well.
  await expect(page.getByRole('button', { name: 'Test again' })).toBeEnabled({ timeout: 30_000 });
  const lines = (await page.locator('details').getByRole('listitem').allInnerTexts()).map((line) => line.replace(/\s+/g, ' '));
  console.log([...lines, await verdict.innerText()].join('\n'));
  expect(lines.filter((line) => / ms$/.test(line)).length).toBeGreaterThan(3);
});

/** Writes down when each relay first answers and what comes over it after that. */
function timeline(page: Page): (since: number) => string {
  const lines: [at: number, text: string][] = [];
  page.on('websocket', (socket) => {
    const { host } = new URL(socket.url());
    const count = { sent: 0, received: 0 };
    lines.push([Date.now(), `${host} dials`]);
    const note = (kind: 'sent' | 'received') => () => {
      if (++count[kind] <= 6) lines.push([Date.now(), `${host} ${kind} ${count[kind]}`]);
    };
    socket.on('framesent', note('sent'));
    socket.on('framereceived', note('received'));
    socket.on('close', () => lines.push([Date.now(), `${host} closed`]));
  });
  return (since) => lines.map(([at, text]) => `${String(at - since).padStart(7)} ${text}`).join('\n');
}

for (const variant of ['control', 'calm', 'no wake lock', 'control again']) {
  const relayOnly = variant === 'never';
  test(`${variant}: people meet through the public relays${relayOnly ? ' and stay on them' : ' and connect directly'}`, async ({ browser }) => {
    const gm = await person(browser, { publicRelays: true });
    const gmLines = timeline(gm);
    const { code } = await hostTable(gm);
    await gm.keyboard.press('Escape');
    const ana = await person(browser, { relayOnly, publicRelays: true });
    const anaLines = timeline(ana);
    const notes: string[] = [];
    if (variant === 'calm') await ana.emulateMedia({ reducedMotion: 'reduce' });
    if (variant === 'no wake lock') {
      await ana.addInitScript(() => Object.defineProperty(navigator, 'wakeLock', { value: undefined }));
    }
    await ana.addInitScript(() => {
      let last = performance.now();
      const say = (text: string) => console.log(`T ${Date.now()} ${text}`);
      setInterval(() => {
        const now = performance.now();
        if (now - last > 200) say(`blocked ${Math.round(now - last)}`);
        last = now;
      }, 20);
      addEventListener('click', () => say('click'), true);
      const Real = window.WebSocket;
      window.WebSocket = class extends Real {
        constructor(url: string | URL, protocols?: string | string[]) {
          say(`new ${String(url)}`);
          super(url, protocols);
          this.addEventListener('open', () => say(`open ${String(url)}`));
        }
      };
    });
    ana.on('console', (message) => {
      if (message.text().startsWith('T ')) notes.push(message.text());
    });
    const cdp = await ana.context().newCDPSession(ana);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.start');
    await ana.goto(`/#/join/${code}`);
    await ana.getByRole('textbox', { name: 'Your name' }).waitFor();
    const start = Date.now();
    await fillIn(ana, 'Ana');
    await ana.waitForURL(/#\/play\/.+/);
    console.log(`At the table after ${Date.now() - start} ms`);
    const { profile } = await cdp.send('Profiler.stop');
    const self = new Map<number, number>();
    profile.samples!.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + profile.timeDeltas![i]));
    const top = profile.nodes
      .map((node) => ({ ms: Math.round((self.get(node.id) ?? 0) / 1000), at: node.callFrame }))
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 14)
      .map(({ ms, at }) => `${ms} ms ${at.functionName} ${at.url.split('/').pop()}:${at.columnNumber}`);
    console.log(top.join('\n'));
    console.log(notes.map((note) => note.replace(/T (\d+)/, (_all, at: string) => String(Number(at) - start))).join('\n'));
    void gmLines;
    void anaLines;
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
