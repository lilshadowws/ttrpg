/**
 * Paints the small pictures of peoples and callings that the character creator shows on its cards, with the app's own
 * figures. Start the app first, then: node scripts/paint-pictures.mjs [http://localhost:5173] [only this id]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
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

for (const job of jobs) {
  if (only && !only.split(',').includes(job.id)) continue;
  const started = Date.now();
  const data = await page.evaluate(async ({ folder, id, face }) => {
    const { speciesLook, randomLook, dressAs, roleColors, figureSpec, patchLook } = await import('/src/figures/humanoid/index.ts');
    const { takePicture } = await import('/src/features/characters/stage/portrait.ts');
    let look;
    if (folder === 'people') look = patchLook(speciesLook(id), { pose: 'relaxed', gear: { main: 'none', off: 'none', back: 'none' } });
    else {
      const colors = roleColors(id, face[1]);
      look = dressAs(randomLook(face[0], face[1]), id, colors ? { outfit: { ...colors, capeColor: colors.second } } : undefined);
    }
    const blob = await takePicture(figureSpec(look), { width: 320, height: 320, framing: folder === 'people' ? 'face' : 'half', transparent: true, color: '#ffe0b0', type: 'image/webp', turn: 0.36 });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let text = '';
    for (const byte of bytes) text += String.fromCharCode(byte);
    return btoa(text);
  }, job);
  mkdirSync(`${out}${job.folder}`, { recursive: true });
  const bytes = Buffer.from(data, 'base64');
  writeFileSync(`${out}${job.folder}/${job.id}.webp`, bytes);
  console.log(`${job.folder}/${job.id}.webp ${Math.round(bytes.length / 1024)} kB in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}
await browser.close();
