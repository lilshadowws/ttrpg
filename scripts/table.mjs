// node scripts/table.mjs <game> <out prefix> : a table with hurt heroes; takes pictures of rests, ideas, sound, pause, recap
import { chromium } from '@playwright/test';
const [, , game = 'twilight-sword', prefix = '/tmp/table', only = ''] = process.argv;
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|KHR_parallel/.test(m.text())) logs.push(`[${m.type()}] ${m.text()}`.slice(0, 900)); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.stack}`.slice(0, 900)));
await page.addInitScript((id) => { localStorage.setItem('ttrpg.graphics.quality', '"low"'); localStorage.setItem('ttrpg.game', JSON.stringify(id)); }, game);
await page.goto('http://localhost:5199/#/settings');
await page.waitForTimeout(800);
const id = await page.evaluate(async (gameId) => {
  const { loadRuleset } = await import('/src/rules/index.ts');
  const { createSessionState, startLocalSession, dispatch } = await import('/src/core/session/index.ts');
  const rules = await loadRuleset(gameId);
  let seed = 7;
  const pick = (n) => (seed = (seed * 16807) % 2147483647) % n;
  const state = createSessionState({ gameId, name: 'The Hollow Lantern', gm: { name: 'Sam', color: '#6d4bd8' }, players: [{ name: 'Anna', color: '#e0574f' }, { name: 'Bo', color: '#3f8fd6' }] });
  const seats = Object.values(state.participants).filter((p) => p.role === 'player');
  await startLocalSession(state);
  const names = [['Mira Oakenfold', '#e0574f', 0], ['Tobin Ashdown', '#3f8fd6', 1], ['Sable', '#46a36b', 1]];
  for (const [name, color, seat] of names) {
    const choices = rules.quickBuild(pick);
    const sheet = rules.derive(choices);
    const vitals = Object.fromEntries(sheet.vitals.map((v) => [v.id, v.style === 'damage' ? Math.min(v.max, 3) : Math.floor(v.start / 3)]));
    const character = { id: `hero-${name.slice(0, 4).trim()}`, name, gameId, createdAt: 1, updatedAt: 1, v: 1, level: sheet.level, headline: sheet.headline, choices, sheet: { vitals, uses: Object.fromEntries(sheet.features.filter((f) => f.uses).map((f) => [f.id, 1])), conditions: [], inventory: [], coins: {}, ready: {}, notes: '', extra: {} }, appearance: { builder: 'humanoid', params: {} }, color };
    await dispatch({ type: 'characters/add', payload: { character, ownerId: seats[seat].id } });
  }
  return state.id;
}, game);
const step = async (name, wait = 600) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${prefix}-${name}.png` }); };
const want = (name) => !only || only.split(',').includes(name);
try {
  await page.evaluate((to) => { location.hash = `/play/${to}`; }, id);
  await page.getByRole('heading', { name: 'The table is ready' }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  if (want('rest')) {
    await page.getByRole('button', { name: 'Rest', exact: true }).click();
    await step('1-rest-menu', 300);
    await page.getByRole('menuitem').first().click();
    await step('2-rest', 500);
    const moves = page.locator('dialog button[aria-pressed]');
    if (await moves.count()) { await moves.nth(0).click(); await moves.nth(1).click(); await moves.nth(5).click(); await step('3-rest-chosen', 300); }
    await page.getByRole('button', { name: 'Rest now' }).click();
    await step('4-rested', 700);
  }
  if (want('gm')) {
    await page.getByRole('tab', { name: 'Secret' }).click();
    await step('5-story', 400);
    const ideas = page.getByRole('radio', { name: 'Ideas' });
    if (await ideas.count()) {
      await ideas.click();
      await page.getByRole('button', { name: 'Name', exact: true }).click().catch(() => {});
      await step('6-ideas', 500);
    }
    await page.getByRole('radio', { name: 'Heroes' }).click();
    await step('7-heroes', 300);
    await page.getByRole('radio', { name: 'Tips' }).click();
    await step('8-tips', 300);
  }
  if (want('sound')) {
    await page.getByRole('button', { name: 'Sound of the scene' }).click();
    await page.getByRole('button', { name: 'Campfire' }).click();
    await step('9-sound', 900);
    await page.keyboard.press('Escape');
  }
  if (want('sheet')) {
    await page.getByRole('tab', { name: 'Party' }).click();
    await page.getByRole('tab', { name: 'Sheet' }).click();
    await page.waitForTimeout(300);
    const show = page.getByRole('button', { name: 'Show the party' });
    if (await show.count()) { await show.click(); await page.getByText('Mira Oakenfold').first().click(); }
    await step('10-sheet', 500);
  }
  if (want('recap')) {
    await page.getByRole('tab', { name: 'Log' }).click();
    await step('11-log', 400);
    await page.getByRole('button', { name: 'The story so far' }).click();
    await step('12-recap', 500);
    await page.keyboard.press('Escape');
  }
  if (want('pause')) {
    await page.getByRole('button', { name: /^Pause for everyone/ }).click();
    await step('13-pause', 700);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await step('14-pause-after-escape', 300);
    await page.getByRole('button', { name: 'Go on' }).click();
    await step('15-goes-on', 400);
  }
} catch (error) { logs.push(String(error).slice(0, 2600)); await step('fail', 100); }
console.log([...new Set(logs)].slice(0, 12).join('\n') || 'no console problems');
await browser.close();
