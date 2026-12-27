// node scripts/adventure.mjs <game> <out prefix> : a made-up adventure, from the set-up to the last scene
import { chromium } from '@playwright/test';
const [, , game = 'twilight-sword', prefix = '/tmp/adv'] = process.argv;
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|KHR_parallel/.test(m.text())) logs.push(`[${m.type()}] ${m.text()}`.slice(0, 900)); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.stack}`.slice(0, 900)));
await page.addInitScript((id) => { localStorage.setItem('ttrpg.graphics.quality', '"low"'); localStorage.setItem('ttrpg.game', JSON.stringify(id)); }, game);
await page.goto('http://localhost:5199/#/settings');
await page.waitForTimeout(800);
await page.evaluate(async (gameId) => {
  const { loadRuleset } = await import('/src/rules/index.ts');
  const rules = await loadRuleset(gameId);
  if (rules.adventures?.length) return;
  let seed = 7;
  const pick = (n) => (seed = (seed * 16807) % 2147483647) % n;
  const hero = (id, name, pitch) => ({ id, name, pitch, choices: rules.quickBuild(pick) });
  const trait = rules.derive(rules.quickBuild(pick)).traits[1];
  rules.adventures = [{
    id: 'mill', name: 'The mill that hums', summary: 'A mill turns without wind, and the flour glows at night.', level: 1, players: '3 to 5', minutes: 120,
    background: 'A **star** fell into the mill pond. It is afraid of the dark and turns the wheel to stay awake.', prepare: ['Read the three scenes once.', 'Put out a bowl of sweets.'],
    opening: 'Autumn smells of apples. For three nights the village has not slept, because the old mill hums a song that nobody taught it.',
    scenes: [
      { id: 'a', title: 'A village without sleep', kind: 'talk', minutes: 25, readAloud: 'The miller stands in the middle of the road, white from hat to shoes, and holds up a lantern in broad daylight.', notes: 'She is **ashamed**: she heard something cry in the pond and ran away.\n\n- Whoever is friendly hears about the pond.\n- Children know the melody.', checks: [{ label: 'Calm the miller', when: 'Somebody asks what she is hiding.', trait: trait.id, roll: { ...trait.roll, modifier: 0 }, success: 'She tells about the crying in the pond.', failure: 'She tells it too, but first she wants help with the horses.' }], foes: [], boardTags: ['village'], next: [{ label: 'Go to the mill', scene: 'b' }] },
      { id: 'b', title: 'The mill', kind: 'fight', minutes: 40, readAloud: 'The wheel turns against the water. Flour hangs in the air like fog, and in the fog something with too many elbows is dancing.', notes: 'They only want to dance.', checks: [], foes: [{ entity: rules.entities[0]?.id ?? 'x', count: 1, perHero: 1, note: 'They run when the music stops.' }], boardTags: ['mill'], treasure: 'A sack of glowing flour. Whoever eats bread from it dreams of the sky.', next: [{ label: 'Look into the pond', scene: 'c' }, { label: 'Go home and lock the door', scene: 'a' }] },
      { id: 'c', title: 'The star in the pond', kind: 'ending', minutes: 20, readAloud: 'At the bottom of the pond lies a light, no larger than a hand, and it is crying.', notes: 'Let everybody say what they do.', checks: [], foes: [], boardTags: ['river'], next: [] },
    ],
    people: [{ id: 'p', name: 'Bena', role: 'the miller', wants: 'Sleep, and nobody to laugh at her.', voice: 'Fast, with flour in the throat.' }],
    heroes: [hero('h1', 'Lio', 'Quick paws and quicker excuses'), hero('h2', 'Marga', 'Carries everybody, also in a fight'), hero('h3', 'Oswin', 'Talks to birds and gets answers')],
    hooks: ['The star had a sister.', 'Who taught the children the song?'],
  }];
}, game);
const step = async (name, wait = 600) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${prefix}-${name}.png` }); };
try {
  await page.evaluate(() => { location.hash = '/play'; });
  await page.getByRole('button', { name: 'Set up a table' }).first().click();
  const first = page.getByRole('radio').nth(1);
  await first.click();
  await page.getByRole('button', { name: 'Give everyone a ready hero' }).click();
  await step('1-setup', 400);
  await page.getByRole('button', { name: 'Open the table' }).click();
  await page.getByRole('heading', { name: 'The table is ready' }).waitFor({ timeout: 20000 });
  await page.getByRole('tab', { name: 'Secret' }).click();
  await step('2-scene', 1500);
  await page.locator('[role=tabpanel]').last().evaluate((el) => el.scrollTo(0, 620));
  await step('3-scene-below', 300);
  const roll = page.getByRole('tabpanel').getByRole('button', { name: 'Roll', exact: true }).last();
  await roll.click();
  await step('4-who', 300);
  await page.getByRole('menuitem').first().click();
  await step('5-rolled', 9000);
  await page.keyboard.press('Escape');
  const next = page.getByRole('tabpanel').getByRole('button').filter({ hasText: /mill|next/i }).last();
  await next.click();
  await page.locator('[role=tabpanel]').last().evaluate((el) => el.scrollTo(0, 400));
  await step('6-next', 600);
  await page.getByRole('button', { name: 'The adventure' }).click();
  await step('7-menu', 300);
  await page.getByRole('menuitem', { name: /About this adventure/ }).click();
  await step('8-cover', 400);
} catch (error) { logs.push(String(error).slice(0, 2600)); await step('fail', 100); }
console.log([...new Set(logs)].slice(0, 12).join('\n') || 'no console problems');
await browser.close();
