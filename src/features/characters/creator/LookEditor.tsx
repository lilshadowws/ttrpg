import { Dices, RotateCcw, Shuffle, Undo2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { GiBattleGear, GiBodyHeight, GiClothes, GiComb, GiDevilMask, GiFox, GiSharpSmile, GiStaticGuard } from 'react-icons/gi';
import { randomSeed } from '@/core/random';
import {
  type BodyLook,
  type FaceLook,
  findPeople,
  type HairLook,
  type HeadLook,
  type HumanoidLook,
  isShield,
  type LookPatch,
  needsTwoHands,
  patchLook,
  PEOPLES,
  randomLook,
  ROLES,
  type RoleId,
} from '@/figures/humanoid';
import { Button, Chip, cx, IconButton, Segmented, Slider, Switch } from '@/ui';
import { type Auto, dressedAs } from '../model';
import type { Focus } from '../stage/HeroStage';
import { lookWord } from './lookWords';
import { peoplePicture, rolePicture } from './pictures';

type Part = 'people' | 'body' | 'face' | 'hair' | 'extras' | 'clothes' | 'gear' | 'pose';

const HAIR_TIPS = ['', '#d94f8a', '#7a4fd0', '#3d6fd6', '#2fa6a0', '#e2bf73', '#e9e9ec', '#a03a1c'];
const CLOTH = ['#8a2f38', '#a86a2a', '#d9a441', '#6a7a3a', '#3f6b57', '#2f6f78', '#2f4f7f', '#5a3f7a', '#8f3f6a', '#f0e8d8', '#8f8f94', '#4a4a52', '#24262e'];
const LEATHER = ['#5a3a22', '#7a5a34', '#3a2a20', '#8a5a2e', '#24201e', '#6a2f24', '#b09a78'];
const METAL = ['#c4ccd4', '#8d949c', '#d8b45a', '#b8743a', '#5a5f68', '#e8dcc0', '#3a3f48'];
const MAGIC = ['#5cc8ff', '#8a7bff', '#d86bff', '#ff6bb0', '#ff7a3c', '#ffd34d', '#7dff9a', '#d8ffff'];
const PAINT = ['#8a2f38', '#2f4f7f', '#24262e', '#f0e8d8', '#d9a441', '#3f6b57', '#5a3f7a'];
const LIPS = ['', '#b0525a', '#8f2f3f', '#6a2f4f', '#c98a7a', '#2a2430'];

const OUTFITS = ['tunic', 'robe', 'dress', 'vest', 'noble', 'coat', 'apron', 'wraps', 'furs', 'leathers', 'gambeson', 'chain', 'scale', 'half-plate', 'plate', 'none'] as const;
const HATS = ['none', 'hood', 'wizard', 'witch', 'pointed-cap', 'cap', 'feather-cap', 'tricorn', 'straw', 'turban', 'bandana', 'headband', 'circlet', 'crown', 'laurel', 'goggles', 'helm', 'winged-helm', 'horned-helm', 'great-helm'] as const;
const CAPES = ['none', 'short', 'long', 'half', 'fur', 'tattered', 'leaf', 'scarf'] as const;
const WEAPONS = {
  Blades: ['sword', 'shortsword', 'greatsword', 'rapier', 'scimitar', 'katana', 'dagger'],
  'Axes and hammers': ['axe', 'greataxe', 'mace', 'hammer', 'maul', 'flail', 'club', 'wrench'],
  'Long reach': ['spear', 'halberd', 'trident', 'scythe', 'quarterstaff', 'banner'],
  'From afar': ['bow', 'crossbow', 'slingshot', 'boomerang'],
  Magic: ['wizard-staff', 'druid-staff', 'holy-staff', 'wand', 'orb', 'book', 'flame', 'frost', 'spark'],
  'Other things': ['none', 'claws', 'lute', 'horn', 'torch', 'lantern', 'potion', 'mug', 'fan'],
} as const;
const OFF = ['none', 'round-shield', 'kite-shield', 'tower-shield', 'buckler', 'sword', 'shortsword', 'dagger', 'axe', 'book', 'orb', 'torch', 'lantern', 'potion', 'mug', 'flame', 'frost', 'spark', 'claws'] as const;
const BACK = ['none', 'backpack', 'bedroll', 'quiver', 'sword', 'greatsword', 'shield', 'lute', 'staff'] as const;
const POSES = ['relaxed', 'heroic', 'ready', 'guard', 'raised', 'casting', 'archer', 'sneaking', 'thinking', 'crossed', 'wave', 'performing'] as const;

/** Everything about how a hero looks. Offers only what fits their people, and shows it on the figure at once. */
export function LookEditor({
  look,
  auto,
  gameHasPeople,
  onChange,
  onFocus,
  onUndo,
}: {
  look: HumanoidLook;
  auto: Auto;
  /** The game asked for a people already, so changing it here only changes the figure. */
  gameHasPeople: boolean;
  onChange: (look: HumanoidLook, auto?: Partial<Auto>) => void;
  onFocus: (focus: Focus) => void;
  onUndo?: () => void;
}) {
  const [part, setPart] = useState<Part>(gameHasPeople ? 'face' : 'people');
  const people = findPeople(look.species);
  const offers = people.choices;
  const animal = look.head.shape !== 'human' && look.head.shape !== 'shade';
  const hasExtras = Boolean(offers.horns || offers.tails || offers.wings || offers.legs || offers.bits || offers.shellColors || offers.teeth);

  const parts: { value: Part; label: string; icon: typeof GiFox; hidden?: boolean }[] = [
    { value: 'people', label: 'People', icon: GiFox },
    { value: 'face', label: 'Face', icon: GiSharpSmile },
    { value: 'hair', label: 'Hair', icon: GiComb, hidden: !offers.hair && !offers.beard },
    { value: 'body', label: 'Body', icon: GiBodyHeight },
    { value: 'extras', label: 'Horns, tail and more', icon: GiDevilMask, hidden: !hasExtras },
    { value: 'clothes', label: 'Clothes', icon: GiClothes },
    { value: 'gear', label: 'In hand', icon: GiBattleGear },
    { value: 'pose', label: 'Pose', icon: GiStaticGuard },
  ];
  const go = (next: Part) => {
    setPart(next);
    onFocus(next === 'face' || next === 'hair' ? 'face' : 'body');
  };

  const patch = (change: LookPatch, touched: Partial<Auto> = {}) => onChange(patchLook(look, change), touched);
  const face = (change: Partial<FaceLook>) => patch({ face: change });
  const head = (change: Partial<HeadLook>) => patch({ head: change });
  const hair = (change: Partial<HairLook>) => patch({ hair: change });
  const body = (change: Partial<BodyLook>) => patch({ body: change });
  const clothes = (change: LookPatch['outfit']) => patch({ outfit: change }, { clothes: false });
  const colors = (change: LookPatch['outfit']) => patch({ outfit: change }, { colors: false });
  const gear = (change: LookPatch['gear'], pose?: HumanoidLook['pose']) => patch({ gear: change, ...(pose ? { pose } : {}) }, { gear: false });

  /** Another look for one part, or for all of it. Clothes and gear stay when only the body is thrown again. */
  const surprise = (only?: Part) => {
    const next = randomLook(look.species, randomSeed() % 100000);
    if (!only) return onChange(patchLook(next, { outfit: { ...look.outfit, primary: next.outfit.primary, second: next.outfit.second, capeColor: next.outfit.second }, gear: look.gear, pose: look.pose }), { colors: false });
    if (only === 'face') return patch({ face: next.face, head: { jaw: next.head.jaw, chin: next.head.chin, cheeks: next.head.cheeks, brow: next.head.brow, nose: next.head.nose, snout: next.head.snout, shape: next.head.shape, ears: next.head.ears, earSize: next.head.earSize } });
    if (only === 'hair') return patch({ hair: next.hair, seed: next.seed });
    if (only === 'body') return patch({ body: next.body, skin: next.skin, heightCm: next.heightCm });
    if (only === 'extras') return patch({ extras: next.extras, head: { horns: next.head.horns, hornSize: next.head.hornSize, hornColor: next.head.hornColor, teeth: next.head.teeth } });
    if (only === 'clothes') {
      const pick = <T,>(list: readonly T[]) => list[randomSeed() % list.length]!;
      return patch({ outfit: { style: pick(OUTFITS.slice(0, -1)), primary: pick(CLOTH), second: pick(CLOTH), cape: pick(CAPES), hat: pick(['none', 'none', ...HATS]), shoulders: pick(['none', 'none', 'leather', 'fur']) } }, { clothes: false, colors: false });
    }
    if (only === 'pose') return patch({ pose: POSES[randomSeed() % POSES.length]! }, { gear: false });
    return undefined;
  };
  const changePeople = (id: string) => {
    const next = findPeople(id);
    const natural = patchLook(randomLook(id, look.seed), {});
    onChange(patchLook(natural, { outfit: { ...look.outfit, boots: next.look.outfit?.boots === 'none' ? 'none' : look.outfit.boots === 'none' ? 'boots' : look.outfit.boots }, gear: look.gear, pose: look.pose, seed: look.seed }), { people: false });
  };

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button icon={Dices} onClick={() => surprise()}>
          Surprise me
        </Button>
        {onUndo && <IconButton icon={Undo2} label="Undo" variant="secondary" onClick={onUndo} />}
        <p className="ml-1 text-soft">Drag the figure to turn it, scroll to come closer.</p>
      </div>

      <div role="tablist" aria-label="Parts of the look" className="flex flex-wrap gap-1.5">
        {parts
          .filter((one) => !one.hidden)
          .map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={part === value}
              onClick={() => go(value)}
              className={cx('inline-flex h-11 items-center gap-2 rounded-control px-3.5 font-semibold transition-colors', part === value ? 'bg-accent text-accent-ink' : 'bg-raised text-soft hover:bg-line hover:text-ink')}
            >
              <Icon size={21} />
              {label}
            </button>
          ))}
      </div>

      <div className="paper plaque grid gap-6 bg-panel p-5 shadow-card" key={part}>
        {part === 'people' && (
          <>
            {gameHasPeople && <p className="text-soft">This changes only how the figure looks. The rules of your people stay the same.</p>}
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.6rem,1fr))] gap-2">
              {[...PEOPLES.keys()].map((id) => {
                const picture = peoplePicture(id);
                const active = people.id === id;
                return (
                  <li key={id}>
                    <button type="button" aria-pressed={active} onClick={() => changePeople(id)} className={cx('grid w-full gap-1 rounded-control p-1.5 text-center text-sm font-semibold outline-3 outline-transparent transition-colors hover:bg-raised', active && 'bg-second-soft !outline-second')}>
                      <span className="block aspect-square overflow-hidden rounded-md bg-raised">{picture && <img src={picture} alt="" loading="lazy" className="size-full object-cover" />}</span>
                      {lookWord('people', id)}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {part === 'body' && (
          <>
            <Heading onRandom={() => surprise('body')}>Shape</Heading>
            <p className="-mb-5 font-semibold">
              Height, <span className="nums">{look.heightCm} cm</span>
            </p>
            <Slider label={`Height, ${look.heightCm} cm`} min={offers.height[0]} max={offers.height[1]} step={1} value={look.heightCm} onChange={(heightCm) => patch({ heightCm })} />
            <Pair>
              <Range label="Build" low="Thin" high="Heavy" value={look.body.build} onChange={(build) => body({ build })} />
              <Range label="Muscles" low="Soft" high="Strong" min={0} value={look.body.muscle} onChange={(muscle) => body({ muscle })} />
              <Range label="Shoulders" low="Narrow" high="Wide" value={look.body.shoulders} onChange={(shoulders) => body({ shoulders })} />
              <Range label="Hips" low="Narrow" high="Wide" value={look.body.hips} onChange={(hips) => body({ hips })} />
              {!animal && <Range label="Chest" low="Flat" high="Full" min={0} value={look.body.chest} onChange={(chest) => body({ chest })} />}
              <Range label="Belly" low="Flat" high="Round" min={0} value={look.body.belly} onChange={(belly) => body({ belly })} />
              <Range label="Legs" low="Short" high="Long" value={look.body.legs} onChange={(legs) => body({ legs })} />
              <Range label="Arms" low="Short" high="Long" value={look.body.arms} onChange={(arms) => body({ arms })} />
              <Range label="Head" low="Small" high="Big" value={look.body.headSize} onChange={(headSize) => body({ headSize })} />
              <Range label="Hands" low="Small" high="Big" value={look.body.hands} onChange={(hands) => body({ hands })} />
            </Pair>
            <Swatches label={animal ? 'Main colour' : 'Skin'} value={look.skin.color} colors={offers.skin} onChange={(color) => patch({ skin: { color } })} />
            {offers.second && <Swatches label="Second colour" value={look.skin.second} colors={offers.second} onChange={(second) => patch({ skin: { second } })} />}
            {offers.patterns && <Options label="Markings" group="pattern" value={look.skin.pattern} options={offers.patterns} onChange={(pattern) => patch({ skin: { pattern } })} />}
            {(look.skin.pattern === 'runes' || look.skin.pattern === 'cracks') && <Range label="Glow of the markings" low="None" high="Bright" min={0} value={look.skin.glow} onChange={(glow) => patch({ skin: { glow } })} />}
          </>
        )}

        {part === 'face' && (
          <>
            <Heading onRandom={() => surprise('face')}>Eyes</Heading>
            {!animal && <Options label="Shape" group="eyes" value={look.face.eyes} options={['round', 'almond', 'soft', 'narrow', 'sleepy', 'fierce', 'oval']} onChange={(eyes) => face({ eyes })} />}
            <Swatches label="Colour" value={look.face.eyeColor} colors={offers.eyeColors ?? ['#4a2f1c', '#7a5226', '#5b7f3a', '#3f8f6a', '#4a86c5', '#8f5fc0', '#c98a1c', '#b03a3a']} onChange={(eyeColor) => face({ eyeColor })} />
            <Pair>
              <Range label="Size" low="Small" high="Big" value={look.face.eyeSize} onChange={(eyeSize) => face({ eyeSize })} />
              <Range label="Glow" low="None" high="Bright" min={0} value={look.face.eyeGlow} onChange={(eyeGlow) => face({ eyeGlow })} />
            </Pair>
            <Swatches label="Second eye" value={look.face.eyeColor2} colors={['', ...(offers.eyeColors ?? ['#4a86c5', '#5b7f3a', '#c98a1c'])]} none="The same" onChange={(eyeColor2) => face({ eyeColor2 })} />
            <Options label="Pupils" group="pupils" value={look.face.pupils} options={['round', 'slit', 'square', 'star', 'none']} onChange={(pupils) => face({ pupils })} />
            {offers.eyeCounts && (
              <Segmented label="Number of eyes" value={String(look.face.eyeCount)} onChange={(value) => face({ eyeCount: Number(value) as 1 | 2 | 3 })} options={offers.eyeCounts.map((count) => ({ value: String(count), label: count === 1 ? 'One eye' : `${count} eyes` }))} className="justify-self-start" />
            )}
            <Switch checked={look.face.lashes} onChange={(lashes) => face({ lashes })} label="Long lashes" />
            <Heading>Face</Heading>
            {look.face.brows !== 'none' && <Options label="Eyebrows" group="brows" value={look.face.brows} options={['soft', 'straight', 'arched', 'thick', 'thin', 'angry']} onChange={(brows) => face({ brows })} />}
            <Options label="Mouth" group="mouth" value={look.face.mouth} options={['neutral', 'smile', 'smirk', 'grin', 'open', 'frown', ...(animal ? (['cat'] as const) : [])]} onChange={(mouth) => face({ mouth })} />
            {offers.ears && <Options label="Ears" group="ears" value={look.head.ears} options={offers.ears} onChange={(ears) => head({ ears })} />}
            {offers.shapes && <Options label="Head" group="shape" value={look.head.shape} options={offers.shapes} onChange={(shape) => head({ shape })} />}
            <Pair>
              <Range label="Jaw" low="Narrow" high="Wide" value={look.head.jaw} onChange={(jaw) => head({ jaw })} />
              <Range label="Chin" low="Short" high="Long" value={look.head.chin} onChange={(chin) => head({ chin })} />
              <Range label="Cheeks" low="Hollow" high="Round" value={look.head.cheeks} onChange={(cheeks) => head({ cheeks })} />
              {offers.snout ? <Range label="Snout" low="Short" high="Long" value={look.head.snout} onChange={(snout) => head({ snout })} /> : <Range label="Nose" low="Small" high="Big" value={look.head.nose} onChange={(nose) => head({ nose })} />}
              {look.head.ears !== 'none' && <Range label="Ear size" low="Small" high="Big" value={look.head.earSize} onChange={(earSize) => head({ earSize })} />}
              <Range label="Age" low="Young" high="Old" min={0} value={look.face.age} onChange={(age) => face({ age })} />
            </Pair>
            {!animal && (
              <>
                <Swatches label="Lips" value={look.face.lips} colors={LIPS} none="Natural" onChange={(lips) => face({ lips })} />
                <Pair>
                  <Range label="Blush" low="None" high="Rosy" min={0} value={look.face.blush} onChange={(blush) => face({ blush })} />
                  <Switch checked={look.face.freckles} onChange={(freckles) => face({ freckles })} label="Freckles" />
                </Pair>
              </>
            )}
            <Options label="Face paint" group="paint" value={look.face.paint} options={['none', 'band', 'stripes', 'half', 'tears', 'dots', 'claw', 'swirl', 'chin', 'crescent']} onChange={(paint) => face({ paint })} />
            {look.face.paint !== 'none' && <Swatches label="Paint colour" value={look.face.paintColor} colors={PAINT} onChange={(paintColor) => face({ paintColor })} />}
            <Options label="Scar" group="scar" value={look.face.scar} options={['none', 'eye', 'cheek', 'nose', 'lip', 'cross']} onChange={(scar) => face({ scar })} />
          </>
        )}

        {part === 'hair' && (
          <>
            <Heading onRandom={() => surprise('hair')}>Hair</Heading>
            {offers.hair && <Options group="hair" label="Style" value={look.hair.style} options={offers.hair} onChange={(style) => hair({ style })} />}
            {offers.hairColors && <Swatches label="Colour" value={look.hair.color} colors={offers.hairColors} onChange={(color) => hair({ color })} />}
            {look.hair.style !== 'bald' && <Swatches label="Tips" value={look.hair.tips} colors={HAIR_TIPS} none="The same" onChange={(tips) => hair({ tips })} />}
            {offers.beard && (
              <>
                <Options label="Beard" group="beard" value={look.hair.beard} options={['none', 'stubble', 'moustache', 'goatee', 'short', 'full', 'long', 'braided', 'forked', 'mutton', 'wizard']} onChange={(beard) => hair({ beard })} />
                {look.hair.beard !== 'none' && <Swatches label="Beard colour" value={look.hair.beardColor} colors={['', ...(offers.hairColors ?? [])]} none="Like the hair" onChange={(beardColor) => hair({ beardColor })} />}
              </>
            )}
          </>
        )}

        {part === 'extras' && (
          <>
            <Heading onRandom={() => surprise('extras')}>What makes you different</Heading>
            {offers.horns && <Options label="Horns" group="horns" value={look.head.horns} options={offers.horns} onChange={(horns) => head({ horns })} />}
            {look.head.horns !== 'none' && (
              <>
                <Range label="Size of the horns" low="Small" high="Big" value={look.head.hornSize} onChange={(hornSize) => head({ hornSize })} />
                {offers.hornColors && <Swatches label="Colour of the horns" value={look.head.hornColor} colors={offers.hornColors} onChange={(hornColor) => head({ hornColor })} />}
              </>
            )}
            {offers.teeth && <Options label="Teeth" group="teeth" value={look.head.teeth} options={offers.teeth} onChange={(teeth) => head({ teeth })} />}
            {offers.tails && <Options label="Tail" group="tail" value={look.extras.tail} options={offers.tails} onChange={(tail) => patch({ extras: { tail } })} />}
            {look.extras.tail !== 'none' && <Range label="Length of the tail" low="Short" high="Long" value={look.extras.tailSize} onChange={(tailSize) => patch({ extras: { tailSize } })} />}
            {offers.wings && <Options label="Wings" group="wings" value={look.extras.wings} options={offers.wings} onChange={(wings) => patch({ extras: { wings } })} />}
            {look.extras.wings !== 'none' && (
              <>
                <Range label="Size of the wings" low="Small" high="Big" value={look.extras.wingSize} onChange={(wingSize) => patch({ extras: { wingSize } })} />
                {offers.wingColors && <Swatches label="Colour of the wings" value={look.extras.wingColor} colors={offers.wingColors} onChange={(wingColor) => patch({ extras: { wingColor } })} />}
              </>
            )}
            {offers.legs && <Options label="Feet" group="legs" value={look.extras.legs} options={offers.legs} onChange={(legs) => patch({ extras: { legs }, outfit: { boots: legs === 'human' ? 'boots' : 'none' } })} />}
            {offers.shellColors && <Swatches label="Shell" value={look.extras.shellColor} colors={offers.shellColors} onChange={(shellColor) => patch({ extras: { shellColor } })} />}
            {offers.bits && (
              <Many
                label="Small things"
                group="bits"
                value={look.extras.bits}
                options={offers.bits}
                onChange={(bits) => patch({ extras: { bits } })}
              />
            )}
          </>
        )}

        {part === 'clothes' && (
          <>
            <Heading onRandom={() => surprise('clothes')}>A whole outfit</Heading>
            <ul className="-mt-2 flex snap-x gap-2 overflow-x-auto pb-2">
              {(Object.keys(ROLES) as RoleId[]).map((role) => {
                const picture = rolePicture(role);
                return (
                  <li key={role} className="shrink-0 snap-start">
                    <button type="button" onClick={() => onChange(dressedAs(look, role), { clothes: false, colors: false, gear: false })} className="grid w-24 gap-1 rounded-control p-1 text-center text-sm font-semibold hover:bg-raised">
                      <span className="block aspect-square overflow-hidden rounded-md bg-raised">{picture && <img src={picture} alt="" loading="lazy" className="size-full object-cover" />}</span>
                      {lookWord('role', role)}
                    </button>
                  </li>
                );
              })}
            </ul>
            <Heading>Piece by piece</Heading>
            <Options label="Clothes" group="style" value={look.outfit.style} options={OUTFITS} onChange={(style) => clothes({ style })} />
            <Swatches label="Main colour" value={look.outfit.primary} colors={CLOTH} onChange={(primary) => colors({ primary })} />
            <Swatches label="Second colour" value={look.outfit.second} colors={CLOTH} onChange={(second) => colors({ second })} />
            <Pair>
              <Swatches label="Leather" value={look.outfit.leather} colors={LEATHER} onChange={(leather) => colors({ leather })} />
              <Swatches label="Metal" value={look.outfit.metal} colors={METAL} onChange={(metal) => colors({ metal })} />
            </Pair>
            <Options label="On the head" group="hat" value={look.outfit.hat} options={HATS} onChange={(hat) => clothes({ hat })} />
            {look.outfit.hat !== 'none' && <Swatches label="Colour of the hat" value={look.outfit.hatColor} colors={[...CLOTH, ...METAL.slice(0, 3)]} onChange={(hatColor) => colors({ hatColor })} />}
            <Options label="Cape" group="cape" value={look.outfit.cape} options={CAPES} onChange={(cape) => clothes({ cape })} />
            {look.outfit.cape !== 'none' && <Swatches label="Colour of the cape" value={look.outfit.capeColor} colors={CLOTH} onChange={(capeColor) => colors({ capeColor })} />}
            <Options label="Sleeves" group="sleeves" value={look.outfit.sleeves} options={['none', 'short', 'long', 'wide']} onChange={(sleeves) => clothes({ sleeves })} />
            <Options label="Legs" group="bottoms" value={look.outfit.bottoms} options={['trousers', 'shorts', 'skirt', 'kilt', 'none']} onChange={(bottoms) => clothes({ bottoms })} />
            {look.extras.legs === 'human' && <Options label="Shoes" group="boots" value={look.outfit.boots} options={['shoes', 'boots', 'tall', 'sandals', 'plate', 'none']} onChange={(boots) => clothes({ boots })} />}
            <Options label="Hands" group="gloves" value={look.outfit.gloves} options={['none', 'gloves', 'bracers', 'gauntlets', 'wraps']} onChange={(gloves) => clothes({ gloves })} />
            <Options label="Shoulders" group="shoulders" value={look.outfit.shoulders} options={['none', 'leather', 'plate', 'fur', 'spiked']} onChange={(shoulders) => clothes({ shoulders })} />
            <Switch checked={look.outfit.belt} onChange={(belt) => clothes({ belt })} label="Belt with pouches" />
          </>
        )}

        {part === 'gear' && (
          <>
            <Heading onReset={auto.gear ? undefined : () => onChange(look, { gear: true })}>Right hand</Heading>
            {Object.entries(WEAPONS).map(([label, items]) => (
              <Options
                key={label}
                label={label}
                group="held"
                value={look.gear.main}
                options={items}
                onChange={(main) => gear({ main, ...(needsTwoHands(main) ? { off: 'none' } : {}) }, main === 'bow' ? 'archer' : main === 'lute' ? 'performing' : look.pose === 'archer' || look.pose === 'performing' ? 'heroic' : undefined)}
              />
            ))}
            <Heading>Left hand</Heading>
            <Options label={needsTwoHands(look.gear.main) ? 'Your weapon needs both hands' : 'Shield, second weapon or a light'} group="held" value={look.gear.off} options={OFF} disabled={needsTwoHands(look.gear.main)} onChange={(off) => gear({ off }, isShield(off) && look.pose === 'relaxed' ? 'guard' : undefined)} />
            <Options label="On the back" group="back" value={look.gear.back} options={BACK} onChange={(back) => gear({ back })} />
            <Range label="Magic in the weapon" low="None" high="Glowing" min={0} value={look.gear.enchanted} onChange={(enchanted) => gear({ enchanted })} />
            <Swatches label="Colour of the magic" value={look.gear.magic} colors={MAGIC} onChange={(magic) => gear({ magic })} />
          </>
        )}

        {part === 'pose' && (
          <>
            <Heading onRandom={() => surprise('pose')}>How you stand</Heading>
            <Options label="Pose" group="pose" value={look.pose} options={POSES} onChange={(pose) => patch({ pose }, { gear: false })} />
            <p className="text-soft">The figure stands like this on the board, in your picture and in the file for a 3D printer.</p>
          </>
        )}
      </div>
    </div>
  );
}

function Heading({ children, onRandom, onReset }: { children: ReactNode; onRandom?: () => void; onReset?: () => void }) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-3">
      <h3 className="font-display text-3xl">{children}</h3>
      {onRandom && (
        <Button size="sm" variant="ghost" icon={Shuffle} onClick={onRandom}>
          Mix
        </Button>
      )}
      {onReset && (
        <Button size="sm" variant="ghost" icon={RotateCcw} onClick={onReset}>
          Follow my equipment
        </Button>
      )}
    </div>
  );
}

const Pair = ({ children }: { children: ReactNode }) => <div className="grid items-center gap-x-8 gap-y-4 sm:grid-cols-2">{children}</div>;

function Range({ label, low, high, value, onChange, min = -1, max = 1 }: { label: string; low: string; high: string; value: number; onChange: (value: number) => void; min?: number; max?: number }) {
  return (
    <div>
      <p className="font-semibold">{label}</p>
      <Slider label={label} min={min} max={max} step={0.05} value={value} onChange={onChange} />
      <div className="mt-0.5 flex justify-between text-sm text-soft" aria-hidden="true">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  );
}

function Options<T extends string>({ label, group, value, options, onChange, disabled }: { label: string; group: string; value: T | (string & {}); options: readonly T[]; onChange: (value: T) => void; disabled?: boolean }) {
  return (
    <div role="group" aria-label={label} className={cx('grid gap-1.5', disabled && 'opacity-55')}>
      <p className="font-semibold">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <Chip key={option} selected={value === option} disabled={disabled} onClick={() => onChange(option)}>
            {lookWord(group, option)}
          </Chip>
        ))}
      </div>
    </div>
  );
}

function Many<T extends string>({ label, group, value, options, onChange }: { label: string; group: string; value: readonly T[]; options: readonly T[]; onChange: (value: T[]) => void }) {
  return (
    <div role="group" aria-label={label} className="grid gap-1.5">
      <p className="font-semibold">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <Chip key={option} selected={value.includes(option)} onClick={() => onChange(value.includes(option) ? value.filter((one) => one !== option) : [...value, option])}>
            {lookWord(group, option)}
          </Chip>
        ))}
      </div>
    </div>
  );
}

/** Colours to click, and any other colour at the end. An empty colour means "none of its own". */
function Swatches({ label, value, colors, onChange, none }: { label: string; value: string; colors: readonly string[]; onChange: (color: string) => void; none?: string }) {
  const own = value !== '' && !colors.some((color) => color.toLowerCase() === value.toLowerCase());
  return (
    <div role="group" aria-label={label} className="grid gap-1.5">
      <p className="font-semibold">{label}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        {colors.map((color) =>
          color === '' ? (
            <Chip key="none" selected={value === ''} onClick={() => onChange('')}>
              {none ?? 'None'}
            </Chip>
          ) : (
            <button
              key={color}
              type="button"
              aria-label={color}
              aria-pressed={color.toLowerCase() === value.toLowerCase()}
              onClick={() => onChange(color)}
              className={cx('size-8.5 rounded-full border-2 border-white/40 shadow-card outline-3 outline-offset-1 outline-transparent transition-transform hover:scale-110', color.toLowerCase() === value.toLowerCase() && '!outline-second')}
              style={{ background: color }}
            />
          ),
        )}
        <label className={cx('relative grid size-8.5 cursor-pointer place-items-center overflow-hidden rounded-full border-2 border-white/40 shadow-card outline-3 outline-offset-1 outline-transparent hover:scale-110', own && '!outline-second')} data-tip="Any other colour" style={{ background: own ? value : 'conic-gradient(#e0574f, #e09f2d, #46a36b, #3f8fd6, #9a63d1, #e0574f)' }}>
          <input type="color" aria-label={`${label}: any other colour`} value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#888888'} onChange={(event) => onChange(event.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
        </label>
      </div>
    </div>
  );
}
