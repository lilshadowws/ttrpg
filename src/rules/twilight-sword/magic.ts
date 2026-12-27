import type { RuleOption } from '../types';
import { option } from './make';

export type MagicKind = 'arcane' | 'blessing' | 'song';

export const MAGIC_KINDS: Record<MagicKind, { label: string; ability: string; help: string }> = {
  arcane: { label: 'Arcane spells', ability: 'knowledge', help: 'Old words that the world obeys. You roll Knowledge.' },
  blessing: { label: 'Blessings', ability: 'charisma', help: 'You ask the light, and it answers. You roll Charisma.' },
  song: { label: 'Songs', ability: 'charisma', help: 'You play or sing, and something listens. You roll Charisma.' },
};

export interface SpellData {
  kind: MagicKind;
  range: 'self' | 'close' | 'near' | 'far';
  element?: string;
  dice?: string;
  heal?: boolean;
}

const REACH = { self: 'You', close: 'Close', near: 'Near', far: 'Far' };

type Row = [id: string, name: string, range: SpellData['range'], summary: string, text: string, rest?: Pick<SpellData, 'element' | 'dice' | 'heal'>];

const TABLE: Record<MagicKind, Row[]> = {
  arcane: [
    ['spark', 'Spark', 'near', 'A small bolt of fire.', 'A spark jumps from your finger and burns whoever it hits. Dry wood, webs and paper catch fire.', { element: 'fire', dice: '1d6' }],
    ['bottled-thunder', 'Bottled thunder', 'far', 'Lightning that jumps.', 'Lightning hits one target. If somebody else stands Close to it, they lose half as many Hearts.', { element: 'thunder', dice: '1d8' }],
    ['frost-path', 'Path of frost', 'near', 'Freeze water, or feet.', 'Water turns into ice that carries you for an hour. Aimed at a foe, it is hurt and Frozen.', { element: 'ice', dice: '1d4' }],
    ['gust', 'Gust', 'near', 'A push of wind.', 'Wind pushes everything in a line one distance away from you, and lifts sails, leaves and gliders.', { element: 'wind', dice: '1d4' }],
    ['stone-step', 'Stone step', 'near', 'The ground comes up.', 'A pillar of stone as high as two people rises from the ground and stays for an hour. Whoever stands there rides up with it.', { element: 'earth' }],
    ['bubble', 'Bubble', 'near', 'Air under water, or a soft cage.', 'A bubble of air sits around somebody’s head for an hour, or a small thing floats away inside one.', { element: 'water' }],
    ['shade', 'Shade', 'self', 'A coat of darkness.', 'You wear the dark like a coat. As long as you stay out of bright light, tests to hide have advantage for you.', { element: 'darkness' }],
    ['glimmer', 'Glimmer', 'far', 'Little lights that find things.', 'Three small lights fly where you point. They show hidden doors, footprints and whoever thinks they are invisible.', { element: 'light' }],
    ['sun-fruit', 'Sun fruit', 'far', 'A fruit of fire that bursts.', 'It bursts where you point and burns everyone who is Close to that spot, friends too.', { element: 'fire', dice: '2d6' }],
    ['hook-of-air', 'Hook of air', 'near', 'Pull it over, or pull yourself there.', 'You pull something loose towards you, or yourself towards something that is stuck.', { element: 'wind' }],
    ['big-and-small', 'Big and small', 'near', 'Change the size of a thing.', 'One thing that is not alive becomes half as big or twice as big for an hour.'],
    ['long-second', 'The long second', 'near', 'One foe loses its turn.', 'Time gets sticky around one foe. It has no movement and no reaction until its next turn is over.'],
    ['open-up', 'Open up', 'close', 'What is closed opens.', 'A lock, a chest or a door opens, and it makes a lot of noise about it.'],
    ['mend', 'Mend', 'close', 'Put it back together.', 'A broken thing that fits in your arms is whole again.'],
    ['three-of-you', 'Three of you', 'self', 'Copies that take the first hits.', 'Two copies of you copy every step you take. The next two attacks on you hit a copy, and it is gone.'],
    ['far-eye', 'Far eye', 'far', 'See through a mark you left.', 'Draw a small eye somewhere. Until your next rest you can close your own eyes and see through that one.'],
  ],
  blessing: [
    ['kind-light', 'Kind light', 'near', 'Give Hearts back.', 'Warm light closes the wounds of one person.', { element: 'light', dice: '1d10', heal: true }],
    ['second-dawn', 'Second dawn', 'near', 'Some Hearts for everybody.', 'Everyone who is on your side and Near gets this many Hearts back.', { element: 'light', dice: '1d6', heal: true }],
    ['wake-up', 'Wake up', 'near', 'End something bad.', 'One bad status of one person ends. Somebody who was knocked out wakes with 1 Heart.'],
    ['sun-spear', 'Spear of sunlight', 'far', 'A spear made of light.', 'You throw a spear of light. Foes that belong to the night lose twice as many Hearts.', { element: 'light', dice: '1d8' }],
    ['shelter', 'Shelter', 'near', 'A dome that keeps things out.', 'A dome of light as big as a hut stands for an hour. Rain, arrows and cold stay outside. Foes with a Threat of 1 do too.', { element: 'light' }],
    ['guiding-star', 'Guiding star', 'far', 'The next roll is better.', 'A small star floats above one person. Their next test has advantage.'],
    ['bright-edge', 'Bright edge', 'close', 'A weapon that glows.', 'The weapon of a friend does light damage and 2 more of it, until the end of the fight.', { element: 'light' }],
    ['soft-landing', 'Soft landing', 'far', 'Nobody gets hurt by falling.', 'Everyone who is falling right now lands like a feather.'],
    ['truth-bell', 'Bell of truth', 'near', 'One honest answer.', 'A bell rings that only people Near you hear. The next question you ask gets a true answer, or none.'],
    ['bread-and-water', 'Bread and water', 'close', 'Food for everyone.', 'There is enough simple food and clean water for your whole group for a day.'],
    ['shared-burden', 'Shared burden', 'near', 'Hearts wander.', 'Move as many Hearts as you like from one willing person to another.'],
    ['lantern-road', 'Lantern road', 'far', 'The way shows itself.', 'Small lanterns light up along the safest way to a place you name, as far as you can see.', { element: 'light' }],
  ],
  song: [
    ['rain-song', 'Song of rain', 'far', 'Change the weather.', 'Clouds come or clouds go. The new weather stays for an hour.', { element: 'water' }],
    ['lullaby', 'Lullaby', 'near', 'Small foes fall asleep.', 'Every foe who is Near and has a Threat of 1 falls asleep, until somebody shakes or hurts them.'],
    ['brave-hearts', 'Song of brave hearts', 'near', 'Everybody hits better.', 'Until the end of the fight everyone on your side has +1 to attack, as long as you can still sing.'],
    ['dance-of-stones', 'Dance of the stones', 'near', 'Stone moves to your tune.', 'Statues, blocks and doors of stone move the way you play. They are heavy, but they enjoy it.', { element: 'earth' }],
    ['way-home', 'The way home', 'self', 'Go back to a place you know.', 'Your group is back where you last played this song. You can’t play it in a fight.'],
    ['sour-note', 'Sour note', 'near', 'A sound that hurts.', 'A terrible note hits one foe. Glass breaks, and dogs are never your friends again.', { element: 'thunder', dice: '1d8' }],
    ['round', 'A round for everyone', 'near', 'Breath for your friends.', 'Everyone else on your side who hears you gets 1 Stamina back.'],
    ['morning-song', 'Morning song', 'far', 'Day for a few minutes.', 'It becomes as bright as morning for a few minutes. Sleepers wake up, flowers open and night creatures blink.', { element: 'light' }],
    ['call-of-the-road', 'Call of the road', 'far', 'Something to ride on comes.', 'An animal that can carry you arrives before the song is over. What kind depends on where you are.'],
    ['echo-of-yesterday', 'Echo of yesterday', 'near', 'Hear what was said here.', 'The walls hum along and repeat the most important thing that was said here in the last year.'],
  ],
};

export const SPELLS: RuleOption[] = (Object.entries(TABLE) as [MagicKind, Row[]][]).flatMap(([kind, spells]) =>
  spells.map(([id, name, range, summary, text, rest]) =>
    option(id, name, summary, {
      text: [text, rest?.dice ? `**${rest.heal ? 'Hearts back' : 'Damage'}:** ${rest.dice}${rest.element && !rest.heal ? ` ${rest.element}` : ''}` : '', `**Reach:** ${REACH[range]}`].filter(Boolean).join('\n\n'),
      facets: { kind: MAGIC_KINDS[kind].label, range: REACH[range], ...(rest?.element ? { element: rest.element[0].toUpperCase() + rest.element.slice(1) } : {}) },
      data: { kind, range, ...rest } satisfies SpellData,
    }),
  ),
);
