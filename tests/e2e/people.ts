import { expect, type Browser, type BrowserContext, type Page, type WebSocketRoute } from '@playwright/test';

/** Several people at one table, each with a browser of their own. */

export interface PersonOptions {
  /** Shares the storage of this browser: another window of the same person. */
  context?: BrowserContext;
  /** This browser can't connect directly, so everything goes through the relay. */
  relayOnly?: boolean;
  /** Lets this browser use the public relays. The tests of the game itself need no strangers. */
  publicRelays?: boolean;
  game?: string;
  viewport?: { width: number; height: number };
}

/** Lines in the console that say nothing about our app. */
const NOISE =
  /cannot show 3D|WebGL|WebSocket connection to 'wss:|ERR_(TUNNEL|PROXY|NAME_NOT|INTERNET|CONNECTION)|Failed to load resource/i;

export async function person(browser: Browser, options: PersonOptions = {}): Promise<Page> {
  const { game = 'daggerheart', relayOnly = false, publicRelays = false, viewport = { width: 1440, height: 900 } } = options;
  const context = options.context ?? (await browser.newContext({ viewport }));
  await context.addInitScript(
    ([chosen, noDirect]) => {
      const preset = { 'graphics.quality': 'low', game: chosen };
      for (const [key, value] of Object.entries(preset)) {
        if (localStorage.getItem(`ttrpg.${key}`) === null) localStorage.setItem(`ttrpg.${key}`, JSON.stringify(value));
      }
      // These tests are about people, not about pictures. Without 3D they run many times faster.
      const real = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')!.value as (
        this: HTMLCanvasElement,
        kind: string,
        ...rest: unknown[]
      ) => unknown;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return kind.includes('webgl') ? null : real.call(this, kind, ...rest);
      } as typeof HTMLCanvasElement.prototype.getContext;
      if (noDirect) Reflect.deleteProperty(window, 'RTCPeerConnection');
    },
    [game, relayOnly] as const,
  );
  // Either the relay of this computer or those of strangers, never both, so that a test knows what it tests.
  if (!options.context) {
    await context.routeWebSocket(publicRelays ? /\/relay$/ : /^wss:/, (socket) => void socket.close());
  }
  const page = await context.newPage();
  watch(page);
  return page;
}

const problems = new WeakMap<Page, string[]>();

/** Remembers everything that goes wrong on this page. */
export function watch(page: Page): void {
  const list: string[] = [];
  problems.set(page, list);
  page.on('pageerror', (error) => list.push(error.stack ?? error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !NOISE.test(message.text())) list.push(message.text());
  });
}

export function expectNoProblems(...pages: Page[]): void {
  for (const page of pages) expect(problems.get(page) ?? []).toEqual([]);
}

/** Sets up a table and opens it to others. Leaves the invitation open. */
export async function hostTable(gm: Page, name = 'Mara'): Promise<{ code: string; link: string }> {
  await gm.goto('/#/play');
  await gm.getByRole('button', { name: /Set up a table/ }).first().click();
  await gm.getByRole('textbox', { name: /Name of the (Dungeon|Game)/i }).fill(name);
  await gm.getByRole('button', { name: 'Open the table' }).click();
  await gm.waitForURL(/#\/play\/.+/);
  await gm.getByRole('button', { name: 'Table', exact: true }).click();
  await gm.getByRole('menuitem', { name: /Invite people online/ }).click();
  const dialog = gm.getByRole('dialog', { name: /Invite/ });
  await expect(dialog.getByText('The table is open')).toBeVisible();
  const code = /[0-9A-Z]{4}-[0-9A-Z]{4}/.exec(await dialog.innerText())![0];
  await gm.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await dialog.getByRole('button', { name: 'Copy the invite link' }).click();
  const link = await gm.evaluate(() => navigator.clipboard.readText());
  return { code, link };
}

export async function fillIn(page: Page, name: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Your name' }).fill(name);
  await page.getByRole('button', { name: 'Join the table' }).click();
}

export async function join(page: Page, code: string, name: string): Promise<void> {
  await page.goto(`/#/join/${code}`);
  await fillIn(page, name);
  await page.waitForURL(/#\/play\/.+/);
}

/** Takes one of the finished heroes. Returns the name of the hero. */
export async function takeHero(page: Page, index = 0): Promise<string> {
  const dialog = page.getByRole('dialog', { name: 'Who do you play?' });
  const card = dialog.getByRole('listitem').nth(index).getByRole('button');
  const name = (await card.innerText()).split('\n')[0].trim();
  await card.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  return name;
}

export async function openTab(page: Page, name: 'Party' | 'Sheet' | 'Chat' | 'Handouts' | 'People'): Promise<void> {
  await page.getByRole('tab', { name: new RegExp(name) }).click();
}

export async function say(page: Page, text: string): Promise<void> {
  const chat = page.locator('form').filter({ has: page.getByRole('button', { name: 'Send', exact: true }) });
  const box = chat.getByRole('textbox').last();
  await box.fill(text);
  await box.press('Enter');
}

/** A cable that can be pulled out: call this before the page connects. Only for people with `relayOnly`. */
export async function cable(page: Page): Promise<{ pull(): Promise<void>; plugIn(): void }> {
  const open = new Set<WebSocketRoute>();
  let cut = false;
  await page.context().routeWebSocket(/\/relay$/, (socket) => {
    if (cut) {
      void socket.close();
      return;
    }
    const server = socket.connectToServer();
    open.add(server);
    open.add(socket);
  });
  return {
    async pull() {
      cut = true;
      for (const socket of open) await socket.close().catch(() => undefined);
      open.clear();
    },
    plugIn() {
      cut = false;
    },
  };
}
