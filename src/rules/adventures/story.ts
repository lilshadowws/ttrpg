import type { Adventure, Choices, GameId, ModelHint, RollSpec, Scene } from '../types';

/**
 * Our own adventures are written once and played in every game. A story says what somebody tries and how hard it is, and
 * which kind of foe stands in the way. The binding of a game says what that means there: which roll, which creature,
 * and how the rules work in this very scene.
 */

/** What somebody tries. */
export type Talent =
  | 'strength' // lift, push, hold on
  | 'agility' // climb, balance, swing
  | 'endure' // cold water, long marches
  | 'notice' // see, hear, smell
  | 'search' // look closely, take apart, work it out
  | 'lore' // old stories, history, faith
  | 'magic' // signs, spells, spirits
  | 'nature' // animals, weather, tracks
  | 'persuade' // kind words, a good argument
  | 'read' // is somebody lying? what do they feel?
  | 'bluff' // lies, disguises
  | 'scare' // threats, a loud voice
  | 'sneak' // unseen, unheard
  | 'fingers' // locks, pockets, knots
  | 'perform'; // songs, manners, speeches

export type Hardness = 'easy' | 'normal' | 'hard';

export interface StoryCheck {
  label: string;
  when: string;
  try: Talent;
  hard?: Hardness;
  success: string;
  failure: string;
}

/** The moments in which a new game master needs a hand with the rules. */
export type Lesson = 'roll' | 'group' | 'fight' | 'rest' | 'secret' | 'hazard' | 'boss';

export interface StoryScene extends Omit<Scene, 'checks' | 'foes'> {
  checks: StoryCheck[];
  /** `who` is a role that every game fills with a creature of its own. */
  foes: { who: string; count: number; perHero?: number; note?: string }[];
  /** Adds how the rules work in this scene, in the words of the game. */
  teach?: Lesson;
}

export interface Story extends Omit<Adventure, 'scenes' | 'heroes' | 'people' | 'level'> {
  scenes: StoryScene[];
  people: (Omit<Adventure['people'][number], 'entity'> & { model: ModelHint })[];
  /** Ready heroes come with the first story only. The others use the same ones. */
  first?: boolean;
}

export interface Binding {
  gameId: GameId;
  level: number;
  /** `name` is what the player looks for on the sheet: "Perception". */
  roll(talent: Talent, hard: Hardness, label: string): { name?: string; trait?: string; roll: RollSpec };
  /** The creature for each role. */
  foes: Record<string, string>;
  /** Games in which small foes fall quickly need more of them, by role: 2 is twice as many. */
  crowd?: Record<string, number>;
  /** Fills {words} in the texts: a rest, a scrape, a reward. */
  words: Record<string, string>;
  lessons: Record<Lesson, string>;
  heroes: { id: string; name: string; pitch: string; choices: Choices }[];
}

/** Puts the words of the game into a text. An unknown word stays visible, and a test finds it. */
const fill = (text: string, words: Record<string, string>) =>
  text.replace(/(^|[.!?] |\n)?\{([a-z]+)\}/g, (all, before: string | undefined, word: string) => {
    const found = words[word];
    if (found === undefined) return all;
    // At the beginning of a sentence it needs a capital letter.
    return before === undefined ? found : before + found.charAt(0).toUpperCase() + found.slice(1);
  });

export function tell(story: Story, binding: Binding): Adventure {
  const say = (text: string) => fill(text, binding.words);
  const { first, ...rest } = story;
  return {
    ...rest,
    level: binding.level,
    background: say(story.background),
    prepare: story.prepare.map(say),
    opening: say(story.opening),
    hooks: story.hooks.map(say),
    scenes: story.scenes.map(({ teach, ...scene }) => ({
      ...scene,
      readAloud: say(scene.readAloud),
      notes: say(teach ? `${scene.notes}\n\n---\n\n${binding.lessons[teach]}` : scene.notes),
      ...(scene.treasure ? { treasure: say(scene.treasure) } : {}),
      checks: scene.checks.map((check) => {
        const { name, ...how } = binding.roll(check.try, check.hard ?? 'normal', check.label);
        return { label: name ? `${check.label} (${name})` : check.label, when: say(check.when), ...how, success: say(check.success), failure: say(check.failure) };
      }),
      foes: scene.foes.map(({ who, ...foe }) => ({ entity: binding.foes[who] ?? who, ...foe, ...(foe.perHero ? { perHero: foe.perHero / (binding.crowd?.[who] ?? 1) } : {}), ...(foe.note ? { note: say(foe.note) } : {}) })),
    })),
    heroes: first ? binding.heroes : [],
  };
}
