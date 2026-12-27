import type { RollSpec, RuleOption } from '../types';
import { slug } from '../shared/packs';
import { damageRoll } from './rolls';

/** Prayers and spells in our own words. Name | level | dice | keeps going (*) | what it does. */

const CLERIC = `
Light | 0 | | | Something you touch shines like a torch, in any color you like, as long as you are near.
Sanctify | 0 | | | Food or water in your hands becomes holy, and fresh again.
Guidance | 0 | | | The sign of your god appears and points: that way, or this deed. Then it is gone.
Bless | 1 | | * | One fighter gets +1 to everything as long as the battle goes on and they stand in it.
Cure Light Wounds | 1 | heal 1d8 | | Your touch closes wounds. An ally gets back 1d8 hit points.
Detect Alignment | 1 | | | Choose good, evil, lawful or chaotic. For a moment one of your senses tells you what here is of that kind.
Cause Fear | 1 | | * | Choose somebody and a thing near them. They are terrified of it. Does nothing to beings without a mind.
Magic Weapon | 1 | | * | The weapon in your hand does 1d4 more damage.
Sanctuary | 1 | | | Walk around a place, and it is holy. Inside, you feel it when somebody means harm, and healing gives back 1d4 more.
Speak With Dead | 1 | | | A dead body answers three questions with what it knew in life and has learned since.
Animate Dead | 3 | | * | A fresh corpse gets up and obeys you. It has 1 hit point, adds 1 to all rolls, knows only the basic moves, and has 1d4 useful traits, such as strength, a clear mind or a living look.
Cure Moderate Wounds | 3 | heal 2d8 | | An ally you touch gets back 2d8 hit points.
Darkness | 3 | | * | An area you can see fills with darkness that no torch can break.
Resurrection | 3 | | | You can bring somebody back whose soul is still near. The Game Master names the price: time, help, money or a sacrifice.
Hold Person | 3 | | | A person you see can’t do anything but speak, until you cast another spell, leave, or they are hurt.
Revelation | 5 | | | Your god shows you what is really going on here. Take +1 when you act on it.
Cure Critical Wounds | 5 | heal 3d8 | | An ally you touch gets back 3d8 hit points.
Divination | 5 | | | Name a person, a place or a thing, and see it as if you stood right there.
Contagion | 5 | | * | A creature you see falls ill with a sickness of your choice.
Words of the Unspeaking | 5 | | | A thing that has never lived answers three questions as well as it can.
True Seeing | 5 | | * | You see through every illusion and everything that hides.
Trap Soul | 5 | | | The soul of somebody who is dying goes into a gem. You can talk to it there, with +1 to all moves against it. Set free, it can’t be caught again.
Word of Recall | 7 | | | Choose a word. When you say it later, you and everybody who touched you now are back on this very spot.
Heal | 7 | | | An ally you touch gets back as many hit points as your own highest number.
Harm | 7 | 2d8 | | Your touch does 2d8 damage, whatever the armor. It does 1d6 to you as well.
Sever | 7 | | * | An arm, a wing or a tentacle comes off by magic. It hurts, but does no damage, and it is back when the spell ends.
Mark of Death | 7 | | | Write runes with somebody’s true name. If they read them, they die.
Control Weather | 7 | | | Pray for rain, sun, wind or snow. Within a day it comes and stays for a few days.
Storm of Vengeance | 9 | | | The weather of nightmares: rain of blood or acid, clouds of souls, a wind that carries houses away.
Repair | 9 | | | Choose something that happened to the target. Everything it did, wounds, poison, illness or magic, is undone.
Divine Presence | 9 | | * | Nobody may come near you without your loud permission. Whoever does takes 1d10 more damage from every hit.
Consume Unlife | 9 | | | A mindless undead you touch falls to dust. Its remaining hit points heal you, or the next ally you touch.
Plague | 9 | | * | Name a town. As long as you hold the spell, it suffers a plague that suits your god.`;

const WIZARD = `
Light | 0 | | | Something you touch shines like a torch, in any color you like, as long as you are near.
Unseen Servant | 0 | | * | Something invisible carries what you hand it, up to a load of 3. It can do nothing else, and one hit ends it.
Prestidigitation | 0 | | | Small tricks: clean it, warm it, color it, give it a taste. Or a little picture in the air that fools nobody.
Contact Spirits | 1 | | | Call a spirit close enough to talk. It has to answer one question as well as it can.
Detect Magic | 1 | | | For a moment one of your senses feels magic. The Game Master says what here is magical.
Telepathy | 1 | | * | You and one person you touch can talk in thoughts.
Charm Person | 1 | | * | A person you touch thinks you are a friend, until they are hurt or you show them otherwise.
Invisibility | 1 | | * | Nobody can see an ally you touch, until they attack or you end it. Until then you can’t cast anything else.
Magic Missile | 1 | 2d4 | | Darts of light fly from your fingers and do 2d4 damage to one target.
Alarm | 1 | | | Walk a wide circle. If something crosses it, you know, even in your sleep, until you prepare spells again.
Dispel Magic | 3 | | | Tear a spell apart. Small ones end, great ones only grow weak while you are near.
Visions Through Time | 3 | | | Look into a mirror or still water and see something terrible that will happen if nobody stops it, and a hint of how.
Fireball | 3 | 2d6 | | A ball of fire around your target and everybody near. 2d6 damage, whatever the armor.
Mimic | 3 | | * | You look exactly like somebody you touch, until you are hurt or want to stop. You can’t use your wizard moves until then.
Mirror Image | 3 | | | A second you stands next to you. When you are attacked, roll a d6: with 4 or more it hits the image, and the spell ends.
Sleep | 3 | | | 1d4 enemies you can see fall asleep. The Game Master chooses which. Noise or pain wakes them.
Cage | 5 | | * | Walls of force around the target. Nothing gets in or out until you cast another spell or let go. It can hear your thoughts.
Contact Other Plane | 5 | | | Talk to somebody in another world, by name, title or kind. Either of you can end it at any time.
Polymorph | 5 | | | Your touch gives a creature a new shape, until you cast another spell. The Game Master says what is unstable about it.
Summon Monster | 5 | | * | A monster comes and helps you. It has 1 hit point, adds 1 to all rolls, knows only the basic moves, and has 1d6 useful traits.
Dominate | 7 | | * | Your mind pushes into somebody else’s. You have 1d4 points. Each makes them say something, give you something, attack somebody or answer honestly. Until the end you can’t cast anything else.
True Seeing | 7 | | * | You see everything as it really is, until you tell a lie.
Shadow Walk | 7 | | | A shadow becomes a door. Describe a place in as many words as you have levels, and you and your allies step out there.
Contingency | 7 | | | Store one of your spells up to level 5 with a condition, in as many words as you have levels. When it comes true, the spell happens.
Cloudkill | 7 | 1d6 | * | Fog from the gates of death fills the place. Whoever is hurt in it takes 1d6 more, whatever the armor.
Antipathy | 9 | | * | Choose a target and a kind of creature. None of that kind can bear to be within sight of it.
Alert | 9 | | | Describe something that may happen. You will know when it does, anywhere, and you can look.
Soul Gem | 9 | | | The soul of somebody who is dying goes into a gem, where you can talk to it, with +1 to all moves against it.
Shelter | 9 | | * | A house of pure force, as small as a hut or as large as a castle. Only magic can harm it.
Perfect Summons | 9 | | | Name a creature, or describe a kind of creature. It stands in front of you.`;

function read(text: string, who: 'cleric' | 'wizard'): RuleOption[] {
  return text.trim().split('\n').map((line) => {
    const [name, level, dice, ongoing, what] = line.split('|').map((part) => part.trim());
    const kind = level === '0' ? (who === 'cleric' ? 'Rote' : 'Cantrip') : `Level ${level}`;
    return {
      id: `${who}-${slug(name)}`,
      name,
      summary: /^.*?[.!?](?= |$)/.exec(what)?.[0] ?? what,
      text: `**${kind}${ongoing ? ', ongoing' : ''}.** ${what}${ongoing && !/can’t cast anything else|can’t use your wizard|another spell/.test(what) ? '\n\nWhile it is ongoing, take −1 to cast a spell.' : ''}`,
      source: 'app',
      tags: ['spell', who],
      facets: { class: who === 'cleric' ? 'Cleric' : 'Wizard', level: Number(level), ongoing: Boolean(ongoing) },
      data: { level: Number(level), who, ...(dice ? { dice } : {}) },
    };
  });
}

export const SPELLS: RuleOption[] = [...read(CLERIC, 'cleric'), ...read(WIZARD, 'wizard')];

export function spellDice(option: RuleOption | undefined): RollSpec[] {
  const dice = option?.data?.dice as string | undefined;
  if (!option || !dice) return [];
  return dice.startsWith('heal') ? [damageRoll(option.name, dice.slice(5), [], 'healing')] : [damageRoll(option.name, dice)];
}
