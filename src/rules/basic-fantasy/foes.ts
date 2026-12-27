import type { Entity, EntityAction, ModelHint, Size, Vital } from '../types';
import { hasOwnLook, lookOf } from '../dnd5e/looks';
import { readHint, sizeOf } from '../shared/bestiary';
import { slug } from '../shared/packs';
import { savesAt } from './classes';
import data from './data/monsters.json';
import { CATEGORIES, OWN_LOOKS, SQUARES } from './looks';
import { attackRoll, damageRoll, GAME, SAVES } from './rolls';

/** A creature the way the data file holds it. See tools/build.py. */
interface PlainMonster {
  id: string;
  name: string;
  ac: number;
  /** Only silver (s) or magic (m) hurts it. */
  need?: string;
  hd: number;
  plus?: number;
  hp?: number;
  sp?: number;
  ab?: number;
  at?: (string | number)[][];
  mv?: Record<string, number>;
  no?: string;
  sv?: string;
  ml?: number;
  tt?: string;
  xp?: number;
  t?: string[];
}

const invert = (lists: Record<string, string>) => new Map(Object.entries(lists).flatMap(([key, list]) => list.split(' ').map((id) => [id, key] as const)));
const categoryOf = invert(CATEGORIES);
const squaresOf = invert(SQUARES as unknown as Record<string, string>);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Reads our own list of looks. "=wolf*1.4|club" borrows the look of the wolf, makes it larger and gives it a club. */
const GROWN: Record<string, number> = { lesser: 0.75, common: 1, greater: 1.35 };
function modelOf(id: string, size: Size): ModelHint {
  const elemental = /^(lesser|common|greater)-(\w+-elemental)$/.exec(id);
  if (elemental) {
    const model = modelOf(elemental[2], size);
    return { ...model, heightFeet: Math.round(model.heightFeet * GROWN[elemental[1]]) };
  }
  const line = OWN_LOOKS[id];
  if (!line) return lookOf(id, 'monstrosity', size);
  if (!line.startsWith('=')) return readHint(line);
  const [, other, factor, held] = /^=([a-z0-9-]+)(?:\*([\d.]+))?(?:\|(.+))?$/.exec(line)!;
  const model = lookOf(other, 'monstrosity', size);
  return { ...model, heightFeet: Math.round(model.heightFeet * Number(factor ?? 1) * 10) / 10, ...(held ? { held: held.split(',') } : {}) };
}

const FAR = /breath|spray|rock|spikes/i;
const NAMES: Record<string, string> = { attack: 'Slam', strike: 'Touch', special: 'Special', 'bite or breath': 'Bite', 'dragon bite or breath': 'Dragon bite', 'claw or bite': 'Claw or bite' };

function actionsOf(foe: PlainMonster): EntityAction[] {
  const text = (foe.t ?? []).join(' ');
  const attacks = (foe.at ?? []).filter(([name, , dice]) => name !== 'special' || dice);
  const list = attacks.map(([rawName, rawTimes, rawDice, rawExtra]): EntityAction => {
    const [name, times, dice, extra] = [String(rawName), Number(rawTimes), String(rawDice), String(rawExtra)];
    const title = capital(NAMES[name] ?? name.replace(/ or Weapon/, ' or weapon').replace(/ or Fist/, ' or fist'));
    const lines = [times > 1 ? `${times} of these each round.` : '', extra && !/^or breath$|^None$|^See below$/i.test(extra) ? `${capital(extra)}.` : '', !dice ? 'What it does stands in the description.' : ''].filter(Boolean);
    return {
      id: slug(title),
      name: title,
      kind: 'action',
      text: lines.join(' ') || 'One attack each round.',
      attack: attackRoll(title, [{ label: 'Attack bonus', value: foe.ab ?? 0 }]),
      ...(/\d/.test(dice) ? { damage: [damageRoll(title, dice)] } : {}),
      ...(FAR.test(name) ? { rangeFeet: 60 } : { reachFeet: 5 }),
    };
  });
  if (/breath/i.test(JSON.stringify(foe.at ?? '')) && !list.some((action) => action.id === 'breath')) {
    list.push({ id: 'breath', name: 'Breath', kind: 'action', text: `${/dragon/.test(foe.id) ? 'The damage is as high as the hit points it has left, and it can do this three times a day. ' : ''}Everybody in the area makes a save against Dragon Breath for half. The description says more.`, rangeFeet: 60 });
  }
  if (/undead/i.test(text) && /Turned/.test(text)) list.push({ id: 'undead', name: 'Undead', kind: 'passive', text: 'A Cleric can turn it. Sleep, charm and hold magic do nothing to it.' });
  const seen = new Set<string>();
  return list.filter((action) => !seen.has(action.id) && seen.add(action.id));
}

function savesOf(line = ''): { value: string; detail: string } | undefined {
  if (/normal man/i.test(line)) return { value: 'Normal Man', detail: SAVES.map(({ label }, index) => `${label} ${savesAt('fighter', 0)[index]}`).join(', ') };
  const [, name, level] = /(Fighter|Magic-User):\s*(\d+)/.exec(line) ?? [];
  if (!level) return line && line !== 'N/A' ? { value: line, detail: 'See the class for the numbers.' } : undefined;
  return { value: `${name} ${level}`, detail: SAVES.map(({ label }, index) => `${label} ${savesAt(name.toLowerCase(), Number(level))[index]}`).join(', ') };
}

const hitDice = (foe: PlainMonster) => (foe.hp ? '1 hit point' : `${foe.hd || '½'}${foe.plus ? (foe.plus > 0 ? `+${foe.plus}` : `−${-foe.plus}`) : ''}`);

function toEntity(foe: PlainMonster, source: string): Entity {
  const squares = Number(squaresOf.get(foe.id) ?? 1);
  const sizeName = (['medium', 'medium', 'large', 'huge', 'gargantuan'] as Size[])[squares];
  const model = modelOf(foe.id, sizeName);
  const hp = foe.hp ?? Math.max(1, Math.floor(foe.hd ? foe.hd * 4.5 + (foe.plus ?? 0) : 2.5));
  const vitals: Vital[] = [{ id: 'hp', label: 'Hit points', max: hp, start: hp, style: 'pool', display: hp > 12 ? 'bar' : 'pips', color: '#d64545', help: 'At 0 it is dead, or as good as dead.' }];
  const { walk, unarmored, fly, swim, burrow, web } = foe.mv ?? {};
  const speeds = Object.fromEntries(Object.entries({ fly, swim, burrow, climb: web }).filter((entry): entry is [string, number] => Boolean(entry[1])));
  const saves = savesOf(foe.sv);
  const category = categoryOf.get(foe.id) ?? (/elemental/.test(foe.id) ? 'Elemental' : 'Animal');
  const first = (foe.t?.[0] ?? '').replace(/[*_]/g, '').replace(/\s*\(.*?\)/g, '');
  const summary = /^.*?[.!?](?= [A-Z“]|$)/.exec(first)?.[0] || first || `${foe.name}, ${category.toLowerCase()}.`;
  return {
    id: foe.id,
    gameId: GAME,
    name: foe.name,
    summary,
    category,
    size: sizeOf(squares, model.heightFeet),
    squares,
    challenge: { label: 'Hit Dice', value: foe.hd || 0.5, text: `${hitDice(foe)}${'*'.repeat(foe.sp ?? 0)}` },
    tags: [category.toLowerCase(), ...(foe.need ? ['needs silver or magic'] : [])],
    source,
    model,
    ...(foe.t ? { description: foe.t.join('\n\n') } : {}),
    vitals,
    stats: [
      { id: 'ac', label: 'Armor Class', value: String(foe.ac), ...(foe.need ? { detail: foe.need === 's' ? 'Only silver or magic weapons hurt it.' : 'Only magic weapons hurt it.' } : {}) },
      { id: 'morale', label: 'Morale', value: String(foe.ml ?? 12), detail: (foe.ml ?? 12) >= 12 ? 'Never runs.' : 'Roll 2d6. More than this, and it runs.' },
      ...(saves ? [{ id: 'saves', label: 'Saves as', ...saves }] : []),
      ...(foe.xp ? [{ id: 'xp', label: 'Experience', value: foe.xp.toLocaleString('en-US'), detail: 'For all heroes together.' }] : []),
      ...(foe.no ? [{ id: 'number', label: 'How many', value: foe.no }] : []),
      ...(foe.tt && foe.tt !== 'None' ? [{ id: 'treasure', label: 'Treasure type', value: foe.tt }] : []),
    ],
    traits: [],
    speedFeet: walk ?? unarmored ?? (foe.mv?.['human form'] ?? 0),
    ...(Object.keys(speeds).length ? { speeds } : {}),
    actions: actionsOf(foe),
  };
}

/** What our adventures need and the rules do not have, in our own words. */
const OWN: PlainMonster[] = [
  { id: 'bandit', name: 'Bandit', ac: 13, hd: 1, ab: 1, at: [['shortsword', 1, '1d6', ''], ['sling', 1, '1d4', 'up to 90 ft']], mv: { walk: 30 }, no: '2d6', sv: 'Fighter: 1', ml: 7, tt: 'Q', xp: 25, t: ['Somebody who has decided that work is for others. Wears leather armor and a scarf over the face.', 'Bandits want coins, not graves. When it gets hard, they give up or run.'] },
  { id: 'bandit-captain', name: 'Bandit Captain', ac: 15, hd: 3, ab: 3, at: [['longsword', 1, '1d8+1', ''], ['crossbow', 1, '1d6', 'up to 180 ft']], mv: { walk: 20 }, no: '1', sv: 'Fighter: 3', ml: 9, tt: 'Q, S', xp: 145, t: ['Wears chain mail and gives the orders. As long as the captain stands, the others use a morale of 9.', 'Would rather talk than bleed, and always has a way out.'] },
  { id: 'well-toad', name: 'Well Toad', ac: 13, hd: 2, ab: 2, at: [['bite', 1, '1d6+1', 'and it holds on']], mv: { walk: 30, swim: 40 }, no: '1', sv: 'Fighter: 2', ml: 8, tt: 'None', xp: 75, t: ['As big as a cow, and very sure that this is its home.', 'Its tongue reaches 15 ft and pulls in whatever is small and moves. Can be led away with food.'] },
];

const RULES = data as unknown as PlainMonster[];
export const FOES: Entity[] = [...OWN.map((foe) => toEntity(foe, 'app')), ...RULES.map((foe) => toEntity(foe, 'basic-fantasy'))].sort((a, b) => a.name.localeCompare(b.name));

/** For the test: every creature should have a look of its own. */
export const plainLooks = () => FOES.filter(({ id: full }) => { const id = full.replace(/^(lesser|common|greater)-(?=\w+-elemental$)/, ''); const line = OWN_LOOKS[id]; return line?.startsWith('=') ? !hasOwnLook(/^=([a-z0-9-]+)/.exec(line)![1]) : !line && !hasOwnLook(id); }).map(({ id }) => id);
export const unknownLooks = () => [...Object.keys(OWN_LOOKS), ...categoryOf.keys(), ...squaresOf.keys()].filter((id) => !FOES.some((foe) => foe.id === id || foe.id === `common-${id}`));
