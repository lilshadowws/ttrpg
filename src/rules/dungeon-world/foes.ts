import type { Entity, EntityAction, ModelHint, Size, Vital } from '../types';
import { hasOwnLook, lookOf } from '../dnd5e/looks';
import { readHint, sizeOf } from '../shared/bestiary';
import { slug } from '../shared/packs';
import { average } from '../shared/roll';
import data from './data/monsters.json';
import { FLYING, HOMES, OWN_LOOKS } from './looks';
import { damageRoll, GAME } from './rolls';

interface PlainMonster { id: string; name: string; tags?: string[]; home?: string; attack?: string; dice?: string; hp: number; armor: number; reach?: string; q?: string; t: string; instinct?: string; moves: string[] }

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "=wolf*1.4|club" borrows the look of the wolf, makes it larger and gives it a club. */
function modelOf(id: string, size: Size): ModelHint {
  const line = OWN_LOOKS[id];
  if (!line) return lookOf(id, 'monstrosity', size);
  if (!line.startsWith('=')) return readHint(line);
  const [, other, factor, held] = /^=([a-z0-9-]+)(?:\*([\d.]+))?(?:\|(.+))?$/.exec(line)!;
  const model = lookOf(other, 'monstrosity', size);
  return { ...model, heightFeet: Math.round(model.heightFeet * Number(factor ?? 1) * 10) / 10, ...(held ? { held: held.split(',') } : {}) };
}

/** Tags say how many come and how large they are. */
const NUMBERS: Record<string, string> = { Horde: 'Comes in large numbers.', Group: 'Comes with a few others.', Solitary: 'Comes alone.' };

/** The rules have no number for how dangerous something is. This is (how long it stands) times (how much it hurts), and the root of that. */
function dangerOf(foe: PlainMonster, hurt: number): number {
  if (!foe.hp) return 0;
  const stands = Math.max(1, foe.hp / Math.max(1.5, 6 - foe.armor));
  return Math.sqrt(stands * Math.max(1, hurt - 1));
}

function toEntity(foe: PlainMonster, source: string): Entity {
  const tags = foe.tags ?? [];
  const squares = tags.includes('Huge') ? 3 : tags.includes('Large') ? 2 : 1;
  const model = modelOf(foe.id, (['medium', 'medium', 'large', 'huge'] as Size[])[squares]);
  const [dice = '', ...notes] = (foe.dice ?? '').split(/ ?damage,? ?/);
  const extra = notes.join(' ').trim();
  const attack = foe.attack && dice ? damageRoll(foe.attack, dice) : undefined;
  const hurt = attack ? average(attack.dice, attack.modifier) : 0;
  const danger = Math.round(dangerOf(foe, hurt) * 10) / 10;
  const reach = (foe.reach ?? '').split(', ').filter(Boolean);
  const far = reach.includes('Far') ? 120 : reach.includes('Near') ? 40 : 0;
  const hp = foe.hp || 3; // The rules give no number to somebody who doesn’t fight.
  const vitals: Vital[] = [{ id: 'hp', label: 'Hit points', max: hp, start: hp, style: 'pool', display: hp > 12 ? 'bar' : 'pips', color: '#d64545', help: foe.hp ? 'At 0 it is out of the fight.' : 'The rules give no number for this one. We put 3.' }];
  const plain = foe.t.replace(/[*_]/g, '');
  const swims = /aquatic|amphibious/i.test(foe.q ?? '');
  const actions: EntityAction[] = [
    ...(attack ? [{ id: slug(foe.attack!), name: capital(foe.attack!), kind: 'action' as const, text: `${extra ? `${capital(extra)}. ` : ''}It never rolls to hit. It does its damage when a hero rolls badly, or gives it a perfect chance.`, damage: [attack], ...(far ? { rangeFeet: far } : { reachFeet: reach.includes('Reach') ? 10 : 5 }) }] : []),
    ...foe.moves.map((move) => ({ id: slug(move).slice(0, 40), name: move, kind: 'action' as const, text: 'One of the things it does when it is your turn to make a move.' })),
  ];
  const seen = new Set<string>();
  return {
    id: foe.id,
    gameId: GAME,
    name: foe.name,
    summary: /^.*?[.!?](?=[”"]? |$)/.exec(plain)?.[0] || `${foe.name}. ${foe.instinct ? `It wants ${foe.instinct.toLowerCase()}.` : ''}`.trim(),
    category: HOMES[foe.home ?? ''] ?? 'Our own',
    size: sizeOf(squares, tags.includes('Tiny') ? Math.min(2, model.heightFeet) : model.heightFeet),
    squares,
    challenge: { label: 'Danger', value: danger, text: !foe.hp ? 'No fighter' : danger < 2 ? 'Low' : danger < 3.5 ? 'Fair' : danger < 5.5 ? 'High' : 'Deadly' },
    tags: tags.map((tag) => tag.toLowerCase()),
    source,
    model,
    description: [foe.t, ...(foe.instinct ? [`**Instinct:** ${foe.instinct}.`] : [])].join('\n\n'),
    vitals,
    stats: [
      { id: 'armor', label: 'Armor', value: String(foe.armor), detail: 'Comes off every hit.' },
      ...(foe.instinct ? [{ id: 'instinct', label: 'Instinct', value: foe.instinct }] : []),
      ...(foe.q ? [{ id: 'qualities', label: 'Special', value: foe.q }] : []),
      ...(reach.length ? [{ id: 'reach', label: 'Range', value: reach.join(', ') }] : []),
      ...(tags.some((tag) => NUMBERS[tag]) ? [{ id: 'number', label: 'How many', value: tags.find((tag) => NUMBERS[tag])!, detail: NUMBERS[tags.find((tag) => NUMBERS[tag])!] }] : []),
    ],
    traits: [],
    speedFeet: squares > 2 ? 50 : 30,
    ...(FLYING[foe.id] || swims ? { speeds: { ...(FLYING[foe.id] ? { fly: FLYING[foe.id] } : {}), ...(swims ? { swim: 40 } : {}) } } : {}),
    actions: actions.filter((action) => !seen.has(action.id) && seen.add(action.id)),
  };
}

const OWN: PlainMonster[] = [
  { id: 'well-toad', name: 'Well Toad', tags: ['Solitary', 'Large'], attack: 'Tongue and jaws', dice: 'd8 damage', hp: 10, armor: 1, reach: 'Close, Reach', q: 'Amphibious', t: 'As big as a cow, and very sure that this is its home. It eats whatever is small and moves, and can be led away with food.', instinct: 'To sit in its well', moves: ['Pull somebody in with its tongue', 'Swallow something important', 'Make the whole room slippery'] },
];

export const FOES: Entity[] = [...OWN.map((foe) => toEntity(foe, 'app')), ...(data as PlainMonster[]).map((foe) => toEntity(foe, 'dungeon-world'))].sort((a, b) => a.name.localeCompare(b.name));

/** For the test: every creature should have a look of its own. */
export const plainLooks = () => FOES.filter(({ id }) => { const line = OWN_LOOKS[id]; return line?.startsWith('=') ? !hasOwnLook(/^=([a-z0-9-]+)/.exec(line)![1]) : !line && !hasOwnLook(id); }).map(({ id }) => id);
export const unknownLooks = () => Object.keys(OWN_LOOKS).filter((id) => !FOES.some((foe) => foe.id === id));
