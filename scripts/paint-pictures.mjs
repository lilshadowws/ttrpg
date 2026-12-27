/**
 * Paints the small pictures of peoples and callings that the character creator shows on its cards, with the app's own
 * figures. Start the app first, then: node scripts/paint-pictures.mjs [http://localhost:5173] [only these ids or folders, or new]
 * With "new" it paints what has no picture yet, and names the hero pictures that nobody uses any more.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [, , base = 'http://localhost:5173', only] = process.argv;
const out = new URL('../src/features/characters/pictures/', import.meta.url).pathname;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.goto(`${base}/#/settings`);

/** Who shows a calling. Everybody can be anything, so they are a mixed crowd. */
const FACES = {
  warrior: ['human', 12], berserker: ['orc', 5], bard: ['halfling', 21], cleric: ['dwarf', 8], priest: ['human', 33], druid: ['firbolg', 4], monk: ['human', 41], brawler: ['half-orc', 9],
  guardian: ['human', 27], ranger: ['elf', 14], assassin: ['drow', 3], rogue: ['tiefling', 17], pirate: ['human', 52], duelist: ['half-elf', 23], warlock: ['tiefling', 31], sorcerer: ['dragonborn', 6],
  necromancer: ['elf', 37], witch: ['human', 64], wizard: ['gnome', 11], engineer: ['dwarf', 19], knight: ['human', 71], paladin: ['human', 83], seraph: ['aasimar', 10], traveller: ['halfling', 40],
};

const jobs = await page.evaluate(async (faces) => {
  const { PEOPLES, ROLES } = await import('/src/figures/humanoid/index.ts');
  return [...[...PEOPLES.keys()].map((id) => ({ folder: 'people', id })), ...Object.keys(ROLES).map((id) => ({ folder: 'roles', id, face: faces[id] ?? ['human', 1] }))];
}, FACES);

jobs.push(
  ...(await page.evaluate(async () => {
    const { loadRuleset, GAMES } = await import('/src/rules/index.ts');
    const { readyHeroes, characterFrom } = await import('/src/features/characters/index.ts');
    const { seedFrom } = await import('/src/core/random.ts');
    const list = [];
    const named = (game, id) => (id.startsWith(`${game}-`) ? id : `${game}-${id}`);
    for (const { id } of GAMES) {
      const rules = await loadRuleset(id);
      for (const round of [0, 1]) for (const hero of readyHeroes(rules, round)) list.push({ folder: 'heroes', id: named(id, hero.id), spec: hero.spec, color: hero.draft.color });
      for (const hero of (rules.adventures ?? []).flatMap((adventure) => adventure.heroes)) {
        const { appearance, color } = await characterFrom(rules, hero.choices, { name: hero.name, seed: seedFrom(hero.id) % 100000, portrait: false });
        list.push({ folder: 'heroes', id: named(id, hero.id), spec: appearance, color });
      }
    }
    return list.filter((one, i) => list.findIndex((other) => other.id === one.id) === i);
  })),
);

const done = [];
if (only === 'new') {
  const used = new Set(jobs.filter((job) => job.folder === 'heroes').map((job) => `${job.id}.webp`));
  console.log('Not used:', readdirSync(`${out}heroes`).filter((name) => !used.has(name)).join(' '));
}
for (const job of jobs) {
  if (only === 'new' ? existsSync(`${out}${job.folder}/${job.id}.webp`) :
    only && !only.split(',').some((one) => one === job.id || one === job.folder)) continue;
  const started = Date.now();
  const data = await page.evaluate(async ({ folder, id, face, spec, color }) => {
    const { speciesLook, randomLook, dressAs, roleColors, figureSpec, patchLook } = await import('/src/figures/humanoid/index.ts');
    const { takePicture } = await import('/src/features/characters/stage/portrait.ts');
    let look;
    if (folder === 'heroes') look = null;
    else if (folder === 'people') look = patchLook(speciesLook(id), { pose: 'relaxed', gear: { main: 'none', off: 'none', back: 'none' } });
    else {
      const colors = roleColors(id, face[1]);
      look = dressAs(randomLook(face[0], face[1]), id, colors ? { outfit: { ...colors, capeColor: colors.second } } : undefined);
    }
    const blob = await takePicture(spec ?? figureSpec(look), { width: 320, height: 320, framing: folder === 'people' ? 'face' : 'half', transparent: true, color: color ?? '#ffe0b0', type: 'image/webp', turn: 0.36 });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let text = '';
    for (const byte of bytes) text += String.fromCharCode(byte);
    return btoa(text);
  }, job);
  const bytes = Buffer.from(data, 'base64');
  done.push([job, bytes]);
  console.log(`${job.folder}/${job.id}.webp ${Math.round(bytes.length / 1024)} kB in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}
await browser.close();
// All at the end, because a new picture makes the running app load itself again.
for (const [job, bytes] of done) {
  mkdirSync(`${out}${job.folder}`, { recursive: true });
  writeFileSync(`${out}${job.folder}/${job.id}.webp`, bytes);
}
