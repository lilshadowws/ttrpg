import type { Entity, EntityAction, RollSpec, Size, Vital } from '../types';
import { hasOwnLook, lookOf } from '../dnd5e/looks';
import { slug } from '../shared/packs';
import { readHint, sizeOf } from '../shared/bestiary';
import data from './data/monsters.json';
import { CATEGORIES, FLYING, OWN_LOOKS, SQUARES } from './looks';
import { ABILITIES, damage, GAME } from './rolls';

/** A creature the way the data file holds it. */
interface PlainMonster {
  id: string;
  name: string;
  hp: number;
  ar?: number;
  str: number;
  dex: number;
  wil: number;
  /** "claws (d6+d6), bite (d8), detachment" */
  at?: string;
  t?: string[];
}

const invert = (lists: Record<string, string>) => new Map(Object.entries(lists).flatMap(([key, list]) => list.split(' ').map((id) => [id, key] as const)));
const categoryOf = invert(CATEGORIES);
const squaresOf = invert(SQUARES as unknown as Record<string, string>);

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const readable = (text: string) => text.replace(/_([^_]+)_/g, '*$1*');

interface Attack {
  name: string;
  dice: number[];
  notes: string[];
}

/** Reads "bite (d8) or fire breath (d6, blast), detachment". */
export function readAttacks(text = ''): Attack[] {
  return [...text.matchAll(/([a-zA-Z][^(),]*?)\s*\((d\d+(?:\+d\d+)?)([^)]*)\)/g)].map(([, name, dice, notes]) => ({
    name: capital(name.replace(/^(or|and) /, '').trim()),
    dice: dice.split('+').map((die) => Number(die.slice(1))),
    notes: notes.split(',').map((note) => note.trim()).filter(Boolean),
  }));
}

const FAR = /bow|sling|rock|squirt|spray|spike|breath|flare|clods/i;

function attackAction(attack: Attack, many: boolean): EntityAction {
  const best = attack.dice.length > 1;
  const blast = many || attack.notes.includes('blast');
  const dice = many ? [12] : attack.dice;
  const lines = [
    best && !many ? 'Roll both dice and keep the higher one.' : '',
    many ? 'There are so many of them that they roll a d12, against everybody they can reach.' : '',
    blast ? 'Blast: hits everybody in the area. Roll for each target.' : '',
    attack.notes.includes('ignores armor') ? 'Ignores Armor.' : '',
  ].filter(Boolean);
  const roll: RollSpec = damage(attack.name, dice);
  return {
    id: slug(attack.name),
    name: attack.name,
    kind: 'action',
    text: lines.join(' ') || 'Hits by itself. Roll the damage and take off Armor.',
    damage: [roll],
    ...(FAR.test(attack.name) ? { rangeFeet: 120 } : { reachFeet: 5 }),
    ...(blast ? { area: { shape: 'sphere' as const, feet: 10 } } : {}),
  };
}

/**
 * How dangerous something is, for sorting and for a first guess at a fight. The rules don't have such a number.
 * It is the root of (rounds it stands) times (damage it does in one).
 */
export function dangerOf(hp: number, armor: number, dice: number[][], detachment: boolean, blast: boolean): number {
  const rounds = (hp + 4) / (detachment ? 1.5 : [4.5, 3.5, 2.6, 1.9][Math.min(3, armor)]);
  const hits = dice.map((attack) => {
    const sides = detachment ? 12 : Math.max(...attack);
    const mean = attack.length > 1 && !detachment ? (2 * sides) / 3 : (sides + 1) / 2;
    return Math.max(0.5, mean - 1);
  });
  const strongest = Math.max(0.5, ...hits) * (blast || detachment ? 2 : 1);
  return Math.sqrt(rounds * strongest);
}

function toEntity(foe: PlainMonster, source: string): Entity {
  const detachment = /\bdetachment\b/.test(foe.at ?? '');
  const attacks = readAttacks(foe.at);
  const lines = (foe.t ?? []).map(readable);
  const named: EntityAction[] = [];
  const plain: string[] = [];
  for (const line of lines) {
    const special = /^\*\*([^*]+)\*\*:\s*(.+)$/.exec(line);
    const critical = /^\**Critical [Dd]amage\**:?\**\s*:?\s*(.+)$/.exec(line);
    if (critical) named.push({ id: 'critical-damage', name: 'Critical damage', kind: 'passive', text: `When somebody fails the STR save against critical damage: ${critical[1]}` });
    else if (special) {
      const save = /\b(STR|DEX|WIL) save/.exec(special[2]);
      named.push({ id: slug(special[1]), name: special[1], kind: save ? 'action' : 'passive', text: capital(special[2]) });
    } else plain.push(line);
  }
  const armor = foe.ar ?? 0;
  const danger = dangerOf(foe.hp, armor, attacks.map((attack) => attack.dice), detachment, attacks.some((attack) => attack.notes.includes('blast')));
  const squares = Number(squaresOf.get(foe.id) ?? 1);
  const sizeName = (['medium', 'medium', 'large', 'huge', 'gargantuan'] as Size[])[squares];
  const model = OWN_LOOKS[foe.id] ? readHint(OWN_LOOKS[foe.id]) : lookOf(foe.id, 'humanoid', sizeName);
  // The names of dragons say nothing about their age, so the size decides.
  if (model.archetype === 'dragon' && squares > 2) model.heightFeet = squares === 4 ? 18 : 14;
  const category = categoryOf.get(foe.id) ?? 'Monster';
  const seen = new Set<string>();
  const actions = [...attacks.map((attack) => attackAction(attack, detachment)), ...named].filter((action) => !seen.has(action.id) && seen.add(action.id));
  if (detachment) {
    actions.push({ id: 'detachment', name: 'Counts as many', kind: 'passive', text: 'A single attacker does only d4 damage to it, except with a blast. Its own attacks roll a d12 and hit everybody in reach. After critical damage it is beaten back, and at 0 STR it is destroyed.' });
  }
  const summary = (plain[0] ?? named[0]?.text ?? '').replace(/[*_]/g, '').replace(/\s*\(.*?\)/g, '');
  return {
    id: foe.id,
    gameId: GAME,
    name: foe.name,
    summary: /^.*?[.!?](?= |$)/.exec(summary)?.[0] ?? summary,
    category,
    size: sizeOf(squares, model.heightFeet),
    squares,
    challenge: { label: 'Danger', value: Math.round(danger * 10) / 10, text: danger < 1.5 ? 'Low' : danger < 3 ? 'Fair' : danger < 5 ? 'High' : 'Deadly' },
    tags: [category.toLowerCase(), ...(detachment ? ['detachment'] : [])],
    source,
    model,
    ...(plain.length ? { description: plain.join('\n\n') } : {}),
    vitals: foeVitals(foe),
    stats: [{ id: 'armor', label: 'Armor', value: String(armor), detail: 'Comes off every hit.' }],
    traits: ABILITIES.map(({ id, label, short }) => ({ id, label, short, score: foe[id], modifier: foe[id] })),
    speedFeet: 40,
    ...(FLYING[foe.id] ? { speeds: { fly: FLYING[foe.id] } } : {}),
    actions,
  };
}

const foeVitals = (foe: PlainMonster): Vital[] => [
  { id: 'hp', label: 'Hit Protection', max: foe.hp, start: foe.hp, style: 'pool', display: foe.hp > 12 ? 'bar' : 'pips', color: '#d64545', help: 'Luck and skill. When it is gone, hits go to STR.' },
  { id: 'str', label: 'STR', max: Math.max(1, foe.str), start: Math.max(1, foe.str), style: 'pool', display: 'bar', color: '#c9853f', help: 'After every hit that lowers it: a STR save, or it is out of the fight. At 0 it is dead.' },
];

/** What our adventures need and the book does not have. */
const OWN: PlainMonster[] = [
  { id: 'bandit-leader', name: 'Bandit Leader', hp: 8, ar: 2, str: 13, dex: 12, wil: 13, at: 'long sword (d10) or crossbow (d8)', t: ['Wears chainmail and gives the orders. As long as the leader stands, the others save against fear with this WIL.', 'Would rather talk than bleed.', '**Order**: Two bandits attack the same target at once. Roll all dice and keep the highest.'] },
  { id: 'cliff-griffon', name: 'Cliff Griffon', hp: 8, str: 14, dex: 14, wil: 11, at: 'claws (d8+d8)', t: ['Lives alone high in the mountains and raises one chick at a time.', 'Follows the smell of its young for days, through any storm.', '**Snatch**: A target that fails a STR save is lifted up and dropped 20 ft away: d6 damage.'] },
  { id: 'cellar-rat', name: 'Cellar Rat', hp: 2, str: 4, dex: 13, wil: 5, at: 'bite (d6)', t: ['As big as a dog, and always hungry.', 'Runs from fire and loud noise.', 'Critical damage: the wound is infected. The target can’t get back STR until somebody cleans it.'] },
  { id: 'well-toad', name: 'Well Toad', hp: 6, str: 14, dex: 8, wil: 6, at: 'bite (d8)', t: ['As big as a cow, and very sure that this is its home.', 'Eats whatever is small and moves. Can be led away with food.', '**Swallow**: A target with 0 HP makes a DEX save, or it is inside the toad. It gets out when the toad takes critical damage.'] },
];

export const FOES: Entity[] = [...OWN.map((foe) => toEntity(foe, 'app')), ...(data as PlainMonster[]).map((foe) => toEntity(foe, 'cairn'))].sort((a, b) => a.name.localeCompare(b.name));

/** The dog that comes with the ranger's gear. */
export const HOUND: Entity = toEntity({ id: 'hunting-dog', name: 'Bloodhound', hp: 2, str: 8, dex: 12, wil: 10, at: 'bite (d6)', t: ['Follows a trail for days, and you for the rest of its life.'] }, 'cairn');

/** For the test: every creature should have its own look. */
export const plainLooks = () => FOES.filter((foe) => !OWN_LOOKS[foe.id] && !hasOwnLook(foe.id)).map((foe) => foe.id);
