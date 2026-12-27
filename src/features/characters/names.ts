import { seeded } from '@/core/random';
import type { Choices, NameList, Ruleset } from '@/rules/types';
import { chosenOptions, identityOf, PEOPLE, sculptedPeople } from './model';

/** Our own names, for games and homebrew without a list. Grouped by how they sound. */
const SOUNDS: Record<string, { first: string[]; last: string[] }> = {
  everyone: {
    first: ['Mira', 'Tomas', 'Anselm', 'Greta', 'Ivo', 'Sunniva', 'Corin', 'Petra', 'Aldo', 'Yara', 'Emmerich', 'Nell', 'Bastian', 'Odile', 'Ravi', 'Selma', 'Joss', 'Livia', 'Hakon', 'Zahra', 'Wendel', 'Ines', 'Kaspar', 'Noor', 'Tilda', 'Amari', 'Ruben', 'Freya', 'Osric', 'Maeve'],
    last: ['Ashdown', 'Brightwater', 'Carrow', 'Dunmere', 'Fairlock', 'Greywick', 'Hollis', 'Larkspur', 'Marsh', 'Northgate', 'Oakes', 'Quill', 'Rookwood', 'Stoneway', 'Thistle', 'Wainwright'],
  },
  graceful: {
    first: ['Aelis', 'Caelith', 'Eryndor', 'Faelar', 'Ilvane', 'Lirien', 'Maelis', 'Naeris', 'Orlith', 'Saelin', 'Thalan', 'Vaelia', 'Ysolde', 'Aurien', 'Celawen', 'Isilme'],
    last: ['Dawnwhisper', 'Evenleaf', 'Moonbrook', 'Silverbough', 'Starfall', 'Windmere', 'Nightbloom', 'Greenmantle'],
  },
  sturdy: {
    first: ['Bram', 'Dagna', 'Durgan', 'Eldra', 'Gundrid', 'Hilda', 'Korga', 'Magnhild', 'Orrik', 'Rurik', 'Sigga', 'Thrain', 'Ulfgar', 'Vigdis', 'Borin', 'Tyra'],
    last: ['Anvilhand', 'Coalbraid', 'Deepvein', 'Hammerfall', 'Ironkettle', 'Stoneheart', 'Goldseam', 'Embermantle'],
  },
  small: {
    first: ['Pip', 'Dilly', 'Fennel', 'Tansy', 'Bodo', 'Merri', 'Wick', 'Juniper', 'Nob', 'Posy', 'Tuck', 'Rosie', 'Bixby', 'Clover', 'Fidget', 'Nim'],
    last: ['Applebarrel', 'Butterbun', 'Cobblepot', 'Goodbarrel', 'Hillfoot', 'Nettlewick', 'Puddifoot', 'Tealeaf'],
  },
  fierce: {
    first: ['Brakka', 'Dhurg', 'Gorza', 'Hruk', 'Krusk', 'Mogra', 'Ruzga', 'Shaga', 'Tharok', 'Urzog', 'Varka', 'Zugra', 'Grenn', 'Kesh', 'Rok', 'Yazga'],
    last: ['Bonebreaker', 'the Loud', 'Redtusk', 'Stormfist', 'the Patient', 'Wolfcaller', 'Ironjaw', 'the Kind'],
  },
  scaled: {
    first: ['Arjhan', 'Balasar', 'Essk', 'Kriv', 'Nala', 'Rhogar', 'Sora', 'Tazz', 'Vyssa', 'Xarith', 'Zethra', 'Ithax', 'Suri', 'Drazz'],
    last: ['Emberscale', 'of the Long River', 'Sunback', 'Stormcrest', 'of the Deep Reeds', 'Brightclaw'],
  },
  beast: {
    first: ['Amber', 'Bracken', 'Dash', 'Ember', 'Flick', 'Hazel', 'Kito', 'Mochi', 'Nettle', 'Pepper', 'Rumble', 'Saffron', 'Taro', 'Umber', 'Whisker', 'Zuri'],
    last: ['Softpaw', 'Quickstep', 'of the Tall Grass', 'Moonchaser', 'Nine-Lives', 'Longstride'],
  },
  made: {
    first: ['Bolt', 'Cog', 'Ledger', 'Patch', 'Sprocket', 'Tick', 'Unit Seven', 'Verdigris', 'Whistle', 'Brass', 'Copperpot', 'Lantern', 'Rivet', 'Tinder'],
    last: ['Mark Two', 'the Repaired', 'of the Old Workshop', 'Ninefold'],
  },
  strange: {
    first: ['Ash', 'Cinder', 'Dusk', 'Hollow', 'Isolde', 'Lament', 'Morrow', 'Nyx', 'Omen', 'Raven', 'Sable', 'Thorn', 'Vesper', 'Wren', 'Carrion', 'Solace'],
    last: ['Blackwood', 'Gloam', 'of No Shadow', 'Nightingale', 'Vane', 'Wintermoor'],
  },
};
const SOUND_OF: [RegExp, keyof typeof SOUNDS][] = [
  [/elf|faerie|fairy|aasimar|celestial|sylph/, 'graceful'],
  [/dwarf|giant|goliath|firbolg/, 'sturdy'],
  [/halfling|gnome|goblin|kobold|fae|ribbet/, 'small'],
  [/orc|minotaur|bugbear|hobgoblin/, 'fierce'],
  [/dragon|drakona|lizard|galapa|tortle|serpent/, 'scaled'],
  [/katari|kedi|cat|wolf|simiah|faun|firbolg|bird|rat|mouse|fox|lupin/, 'beast'],
  [/clank|warforged|construct|machine/, 'made'],
  [/tiefling|infernis|undead|shade|vampire|fungril|skeleton/, 'strange'],
];

function listsFor(ruleset: Ruleset, choices: Choices): NameList[] {
  const lists = ruleset.names ?? [];
  // Only the people counts: somebody who speaks Halfling is not one.
  const chosen = new Set(
    chosenOptions(ruleset, choices)
      .filter(({ field }) => PEOPLE.includes(field.collection))
      .flatMap(({ options }) => options.map((option) => option.id)),
  );
  const own = lists.filter((list) => list.for?.some((id) => chosen.has(id)));
  return own.length ? own : lists.filter((list) => !list.for?.length);
}

/** A name that suits the people and the game. Another seed gives another name. */
export function randomName(ruleset: Ruleset, choices: Choices, seed: number): string {
  const random = seeded(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const lists = listsFor(ruleset, choices);
  if (lists.length) {
    const list = pick(lists);
    const last = list.last?.length && random() < 0.6 ? ` ${pick(list.last)}` : '';
    return `${pick(list.first)}${last}`;
  }
  const { people, peopleText } = identityOf(ruleset, choices);
  const id = `${sculptedPeople(people?.id, people?.name, peopleText) ?? ''} ${people?.id ?? ''} ${peopleText ?? ''}`.toLowerCase();
  const sound = SOUNDS[SOUND_OF.find(([words]) => words.test(id))?.[1] ?? 'everyone']!;
  return random() < 0.55 ? `${pick(sound.first)} ${pick(sound.last)}` : pick(sound.first);
}
