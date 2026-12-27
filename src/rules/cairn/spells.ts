import type { RuleOption } from '../types';
import data from './data/spells.json';

/** The hundred spells of Cairn, CC BY-SA 4.0. The groups are our own, for finding them again. */

const GROUPS: Record<string, string> = {
  Body: 'anchor beast-form body-swap cure-wounds disassemble elasticity haste leap miniaturize multiarm objectify ooze-form primal-surge smoke-form spider-climb swarm gravity-shift shield',
  Mind: 'anthropomorphize babble befuddle charm command frenzy greed hatred hypnotize pacify phobia read-mind sleep telepathy',
  Things: 'adhere animate-object astral-prison attract invisible-tether hover knock push-pull repel sculpt-elements sort summon-cube telekinesis widget filch displace spellsaw marble-craze snuff web cone-of-foam raise-dead',
  Places: 'bait-flower control-plants control-weather earthquake elemental-wall fog-cloud gate icy-touch liquid-air manse night-sphere pit slick summon-idol thicket time-control upwell ward mirrorwalk teleport shuffle',
  Knowing: 'arcane-eye comprehend detect-magic hear-whispers identify-owner scry sense sniff true-sight x-ray-vision wizard-mark illuminate raise-spirit',
  Tricks: 'auditory-illusion deafen disguise flare magic-dampener masquerade mirror-image shroud spectacle target-lure vision visual-illusion',
};
const groupOf = new Map(Object.entries(GROUPS).flatMap(([name, list]) => list.split(' ').map((id) => [id, name] as const)));

const firstSentence = (text: string) => /^.*?[.!?](?= [A-Z]|$)/.exec(text)?.[0] ?? text;

export const SPELLS: RuleOption[] = data.map((spell) => ({
  id: spell.id,
  name: spell.name,
  summary: firstSentence(spell.t),
  text: spell.t,
  source: 'cairn',
  tags: ['spell'],
  facets: { group: groupOf.get(spell.id) ?? 'Things', number: spell.n },
}));
