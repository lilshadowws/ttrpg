import type { Entity, EntityAction, GameId, RollSpec, Size, Vital } from '../types';
import { signed } from '../shared/roll';
import { ABILITIES, abilityName, capital, d20Roll, DAMAGE_TYPES, diceRoll, modifierOf, proficiencyAt, skillName, xpOf } from './core';
import { lookOf } from './looks';

/** A creature the way the data files hold it: short names, empty things left out. */
export interface PlainMonster {
  id: string;
  n: string;
  s: string;
  t: string;
  st?: string;
  al: string;
  ac: number;
  acn?: string;
  hp: number;
  hd: string;
  sp: Record<string, number | boolean>;
  ab: number[];
  sv?: Record<string, number>;
  sk?: Record<string, number>;
  res?: string[];
  imm?: string[];
  vul?: string[];
  ci?: string[];
  se?: Record<string, string>;
  pp?: number;
  la?: string;
  cr?: number;
  xp?: number;
  in?: number;
  tr?: Line[];
  a?: Line[];
  b?: Line[];
  r?: Line[];
  le?: Line[];
}
/** Name, text, and how often it can be used. */
type Line = [string, string, string?];

const SQUARES: Record<Size, number> = { tiny: 1, small: 1, medium: 1, large: 2, huge: 3, gargantuan: 4 };
const CHALLENGE: Record<string, string> = { '0.125': '1/8', '0.25': '1/4', '0.5': '1/2' };
export const challengeText = (value: number) => CHALLENGE[String(value)] ?? String(value);

const ATTACK = /Attack(?: Roll)?: \+(\d+)/;
const DAMAGE = /(\d+) \((\d+d\d+(?:\s*[+−–-]\s*\d+)?)\) ([A-Za-z, ]{3,60}?) damage/g;
const TYPES = new RegExp(DAMAGE_TYPES.join('|'));
const SAVE_NEW = /(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+)/i;
const SAVE_OLD = /DC (\d+) (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) sav/i;
const AREAS: [pattern: RegExp, shape: NonNullable<EntityAction['area']>['shape']][] = [
  [/(\d+)-foot[- ]cone/i, 'cone'],
  [/(\d+)-foot[- ](?:long[^.]{0,30} )?line/i, 'line'],
  [/line that is (\d+) feet long/i, 'line'],
  [/(\d+)-foot[- ]radius(?:[^.]{0,20}) sphere/i, 'sphere'],
  [/(\d+)-foot[- ]radius(?:[^.]{0,30}) cylinder/i, 'cylinder'],
  [/(\d+)-foot[- ]cube/i, 'cube'],
  [/(\d+)-foot[- ]emanation/i, 'emanation'],
  [/within (\d+) feet of (?:it|the|him|her|that)/i, 'emanation'],
];
const capitalAbility = (name: string) => name.slice(0, 3).toLowerCase();

/** Finds the attack, the damage, the saving throw and the area in the text of an action, so that they become buttons. */
export function readAction(gameId: GameId, id: string, kind: EntityAction['kind'], [name, text, often]: Line): EntityAction {
  const title = name.replace(/ \(.*\)$/, '');
  const action: EntityAction = { id, name: title, kind, text };
  if (kind === 'legendary') action.cost = { resource: 'legendary', amount: Number(name.match(/Costs (\d)/)?.[1] ?? 1) };
  else if (title !== name && !often) action.recharge = name.slice(title.length + 2, -1).replace('Recharge ', '');
  const attack = text.match(ATTACK);
  if (attack) action.attack = d20Roll(gameId, 'attack', title, [{ label: 'Attack', value: Number(attack[1]) }]);
  const damage: RollSpec[] = [];
  for (const match of text.matchAll(DAMAGE)) {
    const words = match[3].trim().toLowerCase();
    if (/hit points|temporary/.test(words)) continue;
    const type = TYPES.test(words) ? words : undefined;
    const start = match.index ?? 0;
    const instead = /\bor $/.test(text.slice(Math.max(0, start - 6), start));
    const after = text.slice(start + match[0].length, start + match[0].length + 70);
    // "7 (1d8 + 3), or 8 (1d10 + 3) if used with two hands" are two ways to roll, not two rolls.
    const label = instead ? `${title}, ${/two hands/.test(after) ? 'two hands' : /half|bloodied/i.test(after) ? 'when bloodied' : 'or'}` : damage.length ? `${title}, ${type ?? 'more'}` : title;
    damage.push(diceRoll(gameId, 'damage', label, match[2].replace(/[−–]/g, '-').replace(/\s/g, ''), [], type));
  }
  if (damage.length) action.damage = damage.slice(0, 4);
  const save = text.match(SAVE_NEW);
  const old = save ? null : text.match(SAVE_OLD);
  if (save) action.save = { trait: capitalAbility(save[1]), target: Number(save[2]) };
  else if (old) action.save = { trait: capitalAbility(old[2]), target: Number(old[1]) };
  const reach = text.match(/reach (\d+)/i);
  if (reach) action.reachFeet = Number(reach[1]);
  const range = text.match(/range (\d+)/i);
  if (range) action.rangeFeet = Number(range[1]);
  if (action.save && !attack) {
    for (const [pattern, shape] of AREAS) {
      const found = text.match(pattern);
      if (!found) continue;
      action.area = { shape, feet: Number(found[1]) };
      break;
    }
  }
  if (often) action.recharge = often.replace('–', '-');
  return action;
}

const SENSES: Record<string, string> = { darkvision: 'Darkvision', blindsight: 'Blindsight', tremorsense: 'Tremorsense', truesight: 'Truesight' };
const SPEEDS: Record<string, string> = { fly: 'flies', swim: 'swims', climb: 'climbs', burrow: 'burrows' };

function summaryOf(monster: PlainMonster, size: Size): string {
  const kind = monster.t.startsWith('swarm') ? `Swarm of tiny ${monster.t.split(' ').pop()}` : `${capital(size)} ${monster.t}`;
  const ways = Object.keys(SPEEDS).filter((way) => monster.sp[way]);
  const many = monster.t.startsWith('swarm');
  const move = ways.length ? ` that ${ways.map((way) => (many ? way : SPEEDS[way])).join(' and ')}` : '';
  const actions = (monster.a ?? []).map(([name]) => name.replace(/ \(.*\)$/, '')).filter((name) => !/^(Multiattack|Spellcasting|Shape-?Shift|Change Shape)/i.test(name));
  const shown = [...new Set(actions)].slice(0, 3);
  const casts = [...(monster.a ?? []), ...(monster.tr ?? [])].some(([name]) => /spellcasting/i.test(name));
  const does = [...shown, ...(casts ? ['spells'] : [])];
  return `${kind}${move}.${does.length ? ` Fights with ${does.length > 1 ? `${does.slice(0, -1).join(', ')} and ${does[does.length - 1]}` : does[0]}.` : ''}`;
}

function vitalsOf(monster: PlainMonster): Vital[] {
  const vitals: Vital[] = [
    { id: 'hp', label: 'Hit Points', max: monster.hp, start: monster.hp, style: 'pool', display: 'bar', color: '#d8483f', help: `Rolled, that would be ${monster.hd.replace('-', ' − ').replace('+', ' + ')}.` },
  ];
  const resistance = monster.tr?.find(([name]) => /^Legendary Resistance/.test(name));
  const often = Number((resistance?.[2] ?? resistance?.[0] ?? '').match(/\d+/)?.[0] ?? 0);
  if (monster.le?.length) {
    vitals.push({ id: 'legendary', label: 'Legendary actions', max: 3, start: 3, style: 'pool', display: 'pips', color: '#e2a93b', help: 'Spend one after somebody else’s turn. All of them come back when its own turn begins.' });
  }
  if (often) {
    vitals.push({ id: 'legendary-resistance', label: 'Legendary Resistance', max: often, start: often, style: 'pool', display: 'pips', color: '#8f7bd9', help: 'Spend one to turn a failed saving throw into a success.', recovers: 'long rest' });
  }
  return vitals;
}

export function readMonster(gameId: GameId, source: string, monster: PlainMonster): Entity {
  const size = (monster.s in SQUARES ? monster.s : 'medium') as Size;
  const swarm = monster.t.startsWith('swarm');
  const kind = swarm ? 'swarm' : monster.t.split(' ')[0];
  const challenge = monster.cr ?? 0;
  const bonus = proficiencyAt(Math.max(1, challenge));
  const dex = modifierOf(monster.ab[1]);
  const initiative = monster.in ?? dex;
  const list = (items: string[] | undefined) => (items ?? []).map(capital).join(', ');
  const senses = [...Object.entries(monster.se ?? {}).map(([sense, range]) => `${SENSES[sense] ?? capital(sense)} ${range}`), ...(monster.pp ? [`passive Perception ${monster.pp}`] : [])].join(', ');
  const more = Object.entries(monster.sp).filter((entry): entry is [string, number] => entry[0] !== 'walk' && typeof entry[1] === 'number' && entry[1] > 0);
  const seen = new Set<string>();
  const lines = (kindOf: EntityAction['kind'], items: Line[] | undefined) =>
    (items ?? []).map((line) => {
      const base = `${line[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || kindOf}`;
      let id = base;
      for (let count = 2; seen.has(id); count++) id = `${base}-${count}`;
      seen.add(id);
      return readAction(gameId, id, kindOf, line);
    });
  const stats: Entity['stats'] = [
    { id: 'ac', label: 'Armor Class', value: String(monster.ac), ...(monster.acn ? { detail: monster.acn } : {}) },
    { id: 'initiative', label: 'Initiative', value: signed(initiative) },
    { id: 'speed', label: 'Speed', value: [`${Number(monster.sp.walk ?? 0)} ft.`, ...more.map(([way, feet]) => `${way} ${feet} ft.`)].join(', ') },
  ];
  const add = (id: string, label: string, value: string) => value && stats.push({ id, label, value });
  add('saves', 'Saving throws', Object.entries(monster.sv ?? {}).map(([id, value]) => `${id.toUpperCase()} ${signed(value)}`).join(', '));
  add('skills', 'Skills', Object.entries(monster.sk ?? {}).map(([id, value]) => `${skillName(id)} ${signed(value)}`).join(', '));
  add('resistances', 'Resists', list(monster.res));
  add('immunities', 'Immune to', list(monster.imm));
  add('vulnerabilities', 'Vulnerable to', list(monster.vul));
  add('condition-immunities', 'Can’t be', list(monster.ci));
  add('senses', 'Senses', senses);
  add('languages', 'Languages', monster.la ?? '');
  stats.push({ id: 'xp', label: 'Experience', value: `${(monster.xp ?? xpOf(challenge)).toLocaleString('en')} XP` }, { id: 'proficiency', label: 'Proficiency Bonus', value: signed(bonus) });

  return {
    id: monster.id,
    gameId,
    name: monster.n,
    summary: summaryOf(monster, size),
    category: swarm ? 'Swarm' : capital(kind),
    size,
    squares: swarm ? Math.max(1, SQUARES[size]) : SQUARES[size],
    challenge: { label: 'CR', value: challenge, text: challengeText(challenge) },
    tags: [...new Set([kind, ...(monster.st ? monster.st.toLowerCase().split(/, ?/) : []), monster.al, ...more.map(([way]) => way), ...(monster.le ? ['legendary'] : [])])].filter(Boolean),
    source,
    model: lookOf(monster.id, kind, size),
    vitals: vitalsOf(monster),
    stats,
    traits: ABILITIES.map((ability, index) => ({ id: ability.id, label: ability.label, short: ability.short, score: monster.ab[index], modifier: modifierOf(monster.ab[index]) })),
    speedFeet: Number(monster.sp.walk ?? 0) || Math.max(0, ...more.map(([, feet]) => feet)),
    ...(more.length ? { speeds: Object.fromEntries(more) } : {}),
    actions: [...lines('trait', monster.tr), ...lines('action', monster.a), ...lines('bonus', monster.b), ...lines('reaction', monster.r), ...lines('legendary', monster.le)],
  };
}

/** "Dexterity save, DC 15", for texts. */
export const saveText = (save: { trait: string; target: number }) => `${abilityName(save.trait)} save, DC ${save.target}`;
