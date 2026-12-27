import type { RollSpec, RuleOption } from '../types';
import data from './data/spells.json';
import { damageRoll } from './rolls';

interface PlainSpell { id: string; name: string; rev?: number; cl?: number; mu?: number; r: string; d: string; t: string[] }

const sentence = (text: string) => /^.*?[.!?](?= [A-Z]|$)/.exec(text.replace(/[*_]/g, ''))?.[0] ?? text;

export const SPELLS: RuleOption[] = (data as PlainSpell[]).map((spell) => {
  const who = [spell.cl && `Cleric ${spell.cl}`, spell.mu && `Magic-User ${spell.mu}`].filter(Boolean) as string[];
  return {
    id: spell.id,
    name: spell.name,
    summary: sentence(spell.t[0]),
    text: `**${who.join(', ')}.** Range: ${spell.r}. Duration: ${spell.d}.${spell.rev ? ' It can also be cast in reverse.' : ''}\n\n${spell.t.join('\n\n')}`,
    source: 'basic-fantasy',
    tags: ['spell'],
    facets: { class: [...(spell.cl ? ['Cleric'] : []), ...(spell.mu ? ['Magic-User'] : [])], level: Math.min(spell.cl ?? 9, spell.mu ?? 9), range: spell.r, reversible: Boolean(spell.rev) },
    data: { ...(spell.cl ? { cleric: spell.cl } : {}), ...(spell.mu ? { 'magic-user': spell.mu } : {}) },
  };
});

/** The dice of a spell at this level, when it has any that everybody rolls. */
export function spellRolls(id: string, level: number): RollSpec[] {
  const hurt = (dice: string, label: string, extra = 0) => [damageRoll(label, dice, [{ label: 'Level', value: extra }])];
  const heal = (dice: string, label: string, extra = 0) => [damageRoll(label, dice, [{ label: 'Level', value: extra }], 'healing')];
  switch (id) {
    case 'cure-light-wounds': return heal('1d6+1', 'Cure Light Wounds');
    case 'cure-serious-wounds': return heal('2d6', 'Cure Serious Wounds', level);
    case 'magic-missile': return hurt('1d6+1', 'Magic Missile');
    case 'fireball': return hurt(`${level}d6`, 'Fireball');
    case 'lightning-bolt': return hurt(`${level}d6`, 'Lightning Bolt');
    case 'blade-barrier': return hurt(`${Math.min(15, level)}d6`, 'Blade Barrier');
    case 'ice-storm': return hurt('5d6', 'Ice Storm');
    case 'spiritual-hammer': return hurt('1d6', 'Spiritual Hammer', Math.min(5, Math.floor(level / 3)));
    case 'wall-of-fire': return hurt('2d6', 'Wall of Fire', level);
    default: return [];
  }
}
