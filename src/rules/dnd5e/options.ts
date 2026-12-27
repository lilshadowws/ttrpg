import type { Condition, RuleOption } from '../types';
import { abilityName, capital } from './core';

/** Turns the short records of the data files into options that the app can list, filter and show. */

export interface PlainSpell {
  id: string;
  n: string;
  l?: number;
  s: string;
  c?: string[];
  ct: string;
  rc?: string;
  r: string;
  v: string;
  m?: string;
  d: string;
  conc?: boolean;
  rit?: boolean;
  atk?: boolean;
  sv?: string;
  dr?: string;
  dt?: string[];
  heal?: boolean;
  mod?: boolean;
  up?: Record<string, string>;
  nr?: number;
  nu?: Record<string, number>;
  sh?: [string, number];
  t: string;
  h?: string;
}
export interface PlainThing {
  id: string;
  n: string;
  k: string;
  cost?: string;
  lb?: number;
  t?: string;
  g?: string;
  in?: [string, number][];
  dmg?: string;
  dt?: string;
  two?: string;
  martial?: boolean;
  ranged?: boolean;
  p?: string[];
  rng?: number[];
  thr?: number[];
  ms?: string;
  ac?: number;
  dex?: boolean;
  max?: number;
  w?: string;
  str?: number;
  loud?: boolean;
}
export interface PlainMagicItem {
  id: string;
  n: string;
  k: string;
  ra: string;
  at?: boolean;
  by?: string;
  of?: string;
  va?: boolean;
  t: string;
}
export interface PlainPage {
  id: string;
  n: string;
  g?: string;
  k?: string;
  of?: string;
  t: string;
}

/** The first sentence, without Markdown, not longer than a line or two. */
export function firstSentence(text: string, most = 150): string {
  const plain = text.replace(/^\*Prerequisite[^*]*\*\s*/, '').replace(/^\*Cost[^*]*\*\s*/, '').replace(/[*_#|]/g, '').replace(/\s+/g, ' ').trim();
  const end = plain.search(/[.:!?](\s|$)/);
  const sentence = end > 0 ? plain.slice(0, end + 1).replace(/:$/, '.') : plain;
  if (sentence.length <= most) return sentence;
  const cut = sentence.slice(0, most);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;]$/, '')} …`;
}

const joined = (words: readonly string[], last = 'and') => (words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} ${last} ${words[words.length - 1]}`);

function spellSummary(spell: PlainSpell): string {
  const dice = spell.dr?.replace('+', ' + ');
  if (dice && spell.heal) return `Heals ${dice}${spell.mod ? ' plus your spellcasting ability' : ''}.`;
  if (dice && spell.dt?.length) {
    const how = spell.atk ? 'Spell attack, ' : '';
    const times = spell.nr && spell.nr > 1 ? `${spell.nr} times ` : '';
    const save = spell.sv ? `. ${abilityName(spell.sv)} save` : '';
    return `${how}${times}${dice}${spell.mod ? ' plus your spellcasting ability' : ''} ${joined(spell.dt, 'or')} damage${save}.`;
  }
  return firstSentence(spell.t);
}

const LETTERS: Record<string, string> = { V: 'words', S: 'gestures', M: 'material' };

export function spellOption(spell: PlainSpell, source: string): RuleOption {
  const level = spell.l ?? 0;
  const components = [...spell.v].map((letter) => (letter === 'M' && spell.m ? `material (${spell.m})` : LETTERS[letter])).join(', ');
  const head = [
    `*${level ? `Level ${level} ${spell.s}` : `${capital(spell.s)} cantrip`}${spell.rit ? ', ritual' : ''}*`,
    `**Casting time:** ${spell.ct}${spell.rc ? `, ${spell.rc}` : ''}\\\n**Range:** ${spell.r}\\\n**You need:** ${components}\\\n**Lasts:** ${spell.conc ? `concentration, up to ${spell.d.toLowerCase()}` : spell.d}`,
  ];
  const more = spell.h ? [`**${level ? 'With a higher-level slot' : 'Later on'}.** ${spell.h}`] : [];
  const { t: _text, h: _higher, id, n, ...data } = spell;
  void _text;
  void _higher;
  return {
    id,
    name: n,
    summary: spellSummary(spell),
    text: [...head, spell.t, ...more].join('\n\n'),
    source,
    tags: [spell.s, ...(spell.c ?? []), ...(spell.dt ?? []), ...(spell.heal ? ['healing'] : []), ...(spell.conc ? ['concentration'] : []), ...(spell.rit ? ['ritual'] : [])],
    facets: {
      level,
      school: capital(spell.s),
      classes: (spell.c ?? []).map(capital),
      time: spell.ct,
      ...(spell.dt?.length ? { damage: spell.dt.map(capital) } : {}),
      ...(spell.sv ? { save: abilityName(spell.sv) } : {}),
      concentration: Boolean(spell.conc),
      ritual: Boolean(spell.rit),
    },
    data: { ...data, l: level },
  };
}

/** Gold pieces, for sorting: "5 SP" is 0.5. */
export function goldOf(cost: string | undefined): number {
  const match = cost?.replace(/,/g, '').match(/([\d.]+) (\w+)/);
  if (!match) return 0;
  return Number(match[1]) * ({ CP: 0.01, SP: 0.1, EP: 0.5, GP: 1, PP: 10 }[match[2]] ?? 1);
}

const PROPERTY: Record<string, string> = { 'two-handed': 'Two-Handed' };
const propertyName = (id: string) => PROPERTY[id] ?? id.split('-').map(capital).join(' ');

export function weaponOption(thing: PlainThing, source: string, bonus = 0): RuleOption {
  const properties = (thing.p ?? []).map(propertyName);
  const reach = thing.rng?.length ? `Range ${thing.rng.join('/')} feet` : thing.thr?.length ? `Can be thrown ${thing.thr.join('/')} feet` : thing.p?.includes('reach') ? 'Reach 10 feet' : '';
  const plus = bonus ? ` +${bonus}` : '';
  const summary = [`${thing.dmg ? `${thing.dmg}${bonus ? ` + ${bonus}` : ''} ${thing.dt} damage` : 'Holds its target'}${thing.two ? `, ${thing.two} with two hands` : ''}.`, reach && `${reach}.`, thing.ms && `Mastery: ${capital(thing.ms)}.`].filter(Boolean).join(' ');
  return {
    id: bonus ? `${thing.id}-${bonus}` : thing.id,
    name: `${thing.n}${plus}`,
    summary,
    text: [
      `**${thing.martial ? 'Martial' : 'Simple'} ${thing.ranged ? 'ranged' : 'melee'} weapon**${thing.cost && !bonus ? `, ${thing.cost}` : ''}${thing.lb ? `, ${thing.lb} lb.` : ''}`,
      ...(bonus ? [`Magic: +${bonus} to attack and damage rolls.`] : []),
      properties.length ? `**Properties:** ${properties.join(', ')}` : '',
      thing.ms ? `**Mastery:** ${capital(thing.ms)}` : '',
      thing.t ?? '',
    ].filter(Boolean).join('\n\n'),
    source,
    tags: [thing.martial ? 'martial' : 'simple', thing.ranged ? 'ranged' : 'melee', ...(thing.p ?? []), ...(thing.ms ? [thing.ms] : [])],
    facets: {
      kind: `${thing.martial ? 'Martial' : 'Simple'} ${thing.ranged ? 'ranged' : 'melee'}`,
      damage: thing.dt ? capital(thing.dt) : 'None',
      properties,
      ...(thing.ms ? { mastery: capital(thing.ms) } : {}),
      ...(bonus ? { bonus } : { price: goldOf(thing.cost) }),
    },
    data: {
      base: thing.id,
      damage: thing.dmg ?? '',
      type: thing.dt ?? '',
      two: thing.two ?? '',
      martial: Boolean(thing.martial),
      ranged: Boolean(thing.ranged),
      properties: thing.p ?? [],
      range: thing.rng ?? thing.thr ?? [],
      mastery: thing.ms ?? '',
      bonus,
      weight: thing.lb ?? 0,
    },
  };
}

export function armorOption(thing: PlainThing, source: string, bonus = 0): RuleOption {
  const shield = thing.w === 'shield';
  const base = (thing.ac ?? 10) + bonus;
  const dex = shield ? '' : thing.w === 'light' ? ' plus Dexterity' : thing.w === 'medium' ? ' plus Dexterity, up to 2' : '';
  return {
    id: bonus ? `${thing.id}-${bonus}` : thing.id,
    name: `${thing.n}${bonus ? ` +${bonus}` : ''}`,
    summary: [`${shield ? `+${base} to Armor Class` : `Armor Class ${base}${dex}`}.`, thing.str && `Needs Strength ${thing.str}.`, thing.loud && 'Loud: Disadvantage on Stealth.'].filter(Boolean).join(' '),
    text: [`**${shield ? 'Shield' : `${capital(thing.w ?? 'light')} armor`}**${thing.cost && !bonus ? `, ${thing.cost}` : ''}${thing.lb ? `, ${thing.lb} lb.` : ''}`, thing.t ?? ''].filter(Boolean).join('\n\n'),
    source,
    tags: [thing.w ?? 'light', ...(thing.loud ? ['loud'] : [])],
    facets: { kind: shield ? 'Shield' : capital(thing.w ?? 'light'), ac: base, ...(bonus ? { bonus } : { price: goldOf(thing.cost) }), quiet: !thing.loud },
    data: { base: thing.id, ac: base, weight: thing.w ?? 'light', strength: thing.str ?? 0, loud: Boolean(thing.loud) },
  };
}

const KINDS: Record<string, string> = { gear: 'Adventuring gear', tool: 'Tool', pack: 'Pack', ammunition: 'Ammunition', mount: 'Mounts and vehicles' };

export function gearOption(thing: PlainThing, source: string): RuleOption {
  const text = [`**${thing.g && !/^(standard gear|adventuring gear)$/i.test(thing.g) ? thing.g : KINDS[thing.k] ?? 'Gear'}**${thing.cost ? `, ${thing.cost}` : ''}${thing.lb ? `, ${thing.lb} lb.` : ''}`, thing.t ?? ''].filter(Boolean).join('\n\n');
  return {
    id: thing.id,
    name: thing.n,
    summary: thing.t ? firstSentence(thing.t.replace(/\*\*Ability:\*\* \w+\s*/, '')) : `${KINDS[thing.k] ?? 'Gear'}${thing.cost ? `, ${thing.cost}` : ''}.`,
    text,
    source,
    tags: [thing.k, ...(thing.g ? [thing.g.toLowerCase()] : [])],
    facets: { kind: KINDS[thing.k] ?? 'Adventuring gear', price: goldOf(thing.cost) },
    data: { kind: thing.k, group: thing.g ?? '', ...(thing.in ? { contents: thing.in } : {}) },
  };
}

const RARITY = ['Common', 'Uncommon', 'Rare', 'Very Rare', 'Legendary', 'Artifact'];

export function magicItemOption(item: PlainMagicItem, source: string): RuleOption {
  const rarity = RARITY.find((name) => name.toLowerCase() === item.ra.toLowerCase()) ?? 'Varies';
  return {
    id: item.id,
    name: item.n,
    summary: firstSentence(item.t),
    text: [`*${item.of && !/requires attunement/i.test(item.of) ? item.of.replace(/, (common|uncommon|rare|very rare|legendary|artifact).*$/i, '') : item.k.replace(/s$/, '')}, ${rarity === 'Varies' ? 'rarity varies' : rarity.toLowerCase()}${item.at ? `, needs attunement${item.by ? ` ${item.by}` : ''}` : ''}*`, item.t].join('\n\n'),
    source,
    tags: [item.k.toLowerCase(), rarity.toLowerCase(), ...(item.at ? ['attunement'] : [])],
    facets: { kind: item.k, rarity, attunement: Boolean(item.at) },
  };
}

export function pageOption(page: PlainPage, source: string): RuleOption {
  return { id: page.id, name: page.n, summary: firstSentence(page.t), text: page.t, source, tags: page.g ? [page.g.toLowerCase()] : [], facets: page.g ? { topic: page.g } : {} };
}

/* ---------------------------------------------------------------------------------------- conditions */

const CONDITION: Record<string, [summary: string, icon: string, color: string]> = {
  blinded: ['You can’t see. You hit badly and are hit easily.', 'eye-off', '#5b6270'],
  charmed: ['You can’t harm whoever charmed you, and they get their way more easily.', 'heart', '#e0689f'],
  deafened: ['You can’t hear.', 'ear-off', '#7d8597'],
  exhaustion: ['Worn out. It comes in levels, and at six you die.', 'battery-low', '#a07a4a'],
  frightened: ['You roll badly while you see what scares you, and you can’t go closer.', 'ghost', '#7a5fd0'],
  grappled: ['Somebody holds you. Your Speed is 0.', 'grab', '#c0843a'],
  incapacitated: ['You can’t do anything on your turn.', 'ban', '#8a4b4b'],
  invisible: ['Nobody sees you. You hit easily and are hard to hit.', 'eye', '#64a8c9'],
  paralyzed: ['You can’t move or act. Hits from close by are critical.', 'zap-off', '#c9a227'],
  petrified: ['You are stone.', 'mountain', '#8c8a84'],
  poisoned: ['You roll badly on attacks and ability checks.', 'flask-round', '#5fa04a'],
  prone: ['You lie on the ground. Getting up costs half your Speed.', 'arrow-down', '#9a7b52'],
  restrained: ['You are stuck. Speed 0, bad attacks, easy to hit.', 'link', '#b5651d'],
  stunned: ['You can’t act, and attacks against you are easy.', 'star', '#d9a52a'],
  unconscious: ['You are out. Hits from close by are critical.', 'moon', '#4a4f7a'],
};

export function conditionOf(page: PlainPage): Condition {
  const [summary, icon, color] = CONDITION[page.id] ?? [firstSentence(page.t), 'circle', '#7d8597'];
  return { id: page.id, name: page.n, summary, text: page.t, icon, color, ...(page.id === 'invisible' ? { good: true } : {}) };
}
