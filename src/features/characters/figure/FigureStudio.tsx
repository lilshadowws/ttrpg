import { ArrowLeft, Box, Camera, Hammer, ImageDown, Printer, Scissors } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { fileName, saveFile } from '@/core/files';
import { collection, putAsset } from '@/core/storage';
import type { Character } from '@/core/types/character';
import type { FigureAnimation } from '@/figures';
import { completeLook, figureSpec, type HumanoidLook, patchLook } from '@/figures/humanoid';
import type { GameMeta } from '@/rules/types';
import { Button, Chip, cx, LinkButton, Segmented, Switch, toast } from '@/ui';
import { lookWord } from '../creator/lookWords';
import { isHumanoidSpec } from '../model';
import { useSheet } from '../sheet/state';
import { type Focus, HeroStage } from '../stage/HeroStage';
import { takePicture, takePortrait } from '../stage/portrait';
import { useBox } from '../useBox';
import { modelFile, PRINT_SIZES, printFile } from './exports';

const POSES: HumanoidLook['pose'][] = ['relaxed', 'heroic', 'ready', 'guard', 'raised', 'casting', 'archer', 'sneaking', 'thinking', 'crossed', 'wave', 'performing'];
const MOVES: { name: FigureAnimation; label: string }[] = [
  { name: 'attack', label: 'Attack' },
  { name: 'cast', label: 'Cast' },
  { name: 'cheer', label: 'Cheer' },
  { name: 'hurt', label: 'Get hit' },
  { name: 'fall', label: 'Fall' },
  { name: 'rise', label: 'Get up' },
];

/** The hero from all sides, and every way to take the figure out of the app. */
export default function FigureStudio({ game }: { game: GameMeta }) {
  const { character } = useSheet();
  const navigate = useNavigate();
  const root = useRef<HTMLDivElement>(null);
  const { width } = useBox(root);
  const [focus, setFocus] = useState<Focus>('body');
  const [motion, setMotion] = useState<{ name: FigureAnimation; at: number }>();
  const [size, setSize] = useState(PRINT_SIZES[1]!.id);
  const [base, setBase] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const humanoid = isHumanoidSpec(character.appearance);
  const look = useMemo(() => (humanoid ? completeLook(character.appearance.params) : null), [humanoid, character.appearance]);
  const spec = look ? figureSpec(look, character.appearance.scale) : character.appearance;
  const print = PRINT_SIZES.find((one) => one.id === size)!;
  const wide = width >= 900;

  const setPose = async (pose: HumanoidLook['pose']) => {
    if (!look) return;
    await collection<Character>('characters').save({ ...character, appearance: figureSpec(patchLook(look, { pose }), character.appearance.scale) });
  };
  const run = async (what: string, make: () => Promise<Blob>, extension: string) => {
    setBusy(what);
    try {
      saveFile(await make(), fileName(character.name, extension));
      toast({ text: `${what} is in your downloads.`, tone: 'good' });
    } catch (error) {
      console.error(error);
      toast({ text: `${what} could not be made. Try it again.`, tone: 'bad' });
    } finally {
      setBusy(null);
    }
  };
  const newPortrait = async () => {
    setBusy('Portrait');
    try {
      const portrait = await putAsset(await takePortrait(spec, game.id, character.color));
      await collection<Character>('characters').save({ ...character, portrait, sheet: { ...character.sheet, extra: { ...character.sheet.extra, ownPicture: true } } });
      toast({ text: 'This is the new portrait.', tone: 'good' });
    } catch (error) {
      console.error(error);
      toast({ text: 'The portrait could not be made. Try it again.', tone: 'bad' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div ref={root} className={cx('relative h-full bg-sunken', wide ? 'overflow-hidden' : 'overflow-y-auto')}>
      <HeroStage
        game={game}
        heroes={[{ id: character.id, spec, color: character.color }]}
        focus={focus}
        paints={look ? [look.outfit.primary, look.outfit.second, look.skin.color, look.hair.color, look.outfit.leather, look.outfit.metal] : [character.color]}
        motion={motion}
        inset={wide ? { left: 0, right: 420, top: 40, bottom: 110 } : undefined}
        label={`The figure of ${character.name}`}
        className={wide ? '!absolute inset-0' : 'h-[52vh]'}
      />
      <div className={cx('flex flex-col gap-3', wide ? 'pointer-events-none absolute inset-y-0 left-0 justify-between p-6 *:pointer-events-auto' : 'p-4')} style={wide ? { right: 420 } : undefined}>
        <div className="flex items-start gap-4">
          <LinkButton to={`/characters/${character.id}`} icon={ArrowLeft}>
            Sheet
          </LinkButton>
          <div className="[text-shadow:0_2px_16px_rgb(0_0_0/0.7)]">
            <h1 className="font-display text-5xl leading-none">{character.name}</h1>
            <p className="mt-1 text-ink/85">{character.headline}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Segmented
            label="View"
            value={focus}
            onChange={setFocus}
            options={[
              { value: 'body', label: 'Whole' },
              { value: 'face', label: 'Face' },
              { value: 'back', label: 'Back' },
            ]}
          />
          <div className="flex flex-wrap gap-1.5 rounded-control bg-table/80 p-1.5">
            {MOVES.map((move) => (
              <Chip key={move.name} onClick={() => setMotion({ name: move.name, at: Date.now() })}>
                {move.label}
              </Chip>
            ))}
          </div>
        </div>
      </div>

      <aside className={cx('grid content-start gap-4', wide ? 'absolute inset-y-0 right-0 w-105 overflow-y-auto p-6' : 'p-4 pt-0')}>
        {look && (
          <section className="paper plaque grid gap-3 bg-panel p-5 shadow-pop">
            <h2 className="font-display text-3xl">Pose</h2>
            <div className="flex flex-wrap gap-1.5">
              {POSES.map((pose) => (
                <Chip key={pose} selected={look.pose === pose} onClick={() => void setPose(pose)}>
                  {lookWord('pose', pose)}
                </Chip>
              ))}
            </div>
            <LinkButton to={`/characters/${character.id}/edit?page=look`} variant="ghost" size="sm" className="justify-self-start">
              Change clothes, face or colours
            </LinkButton>
          </section>
        )}
        <section className="paper plaque grid gap-3 bg-panel p-5 shadow-pop">
          <h2 className="font-display text-3xl">For your real table</h2>
          <div className="grid gap-2 rounded-card bg-raised p-3.5">
            <p className="font-semibold">A figure from a 3D printer</p>
            <Segmented full size="sm" label="Size of the figure" value={size} onChange={setSize} options={PRINT_SIZES.map((one) => ({ value: one.id, label: one.label }))} />
            <p className="text-sm text-soft">{print.help}</p>
            <Switch checked={base} onChange={setBase} label={`On a round base, ${Math.round(print.base)} mm wide`} />
            <Button icon={Hammer} variant="primary" disabled={busy !== null} onClick={() => void run('The file for the printer', () => printFile(spec, print, { base, name: character.name }), 'stl')}>
              Save STL file
            </Button>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-card bg-raised p-3.5">
            <div>
              <p className="font-semibold">A paper figure</p>
              <p className="text-sm text-soft">Print it, cut it out and fold it.</p>
            </div>
            <Button size="sm" icon={Scissors} onClick={() => void navigate('?view=print&pages=figure')}>
              Open
            </Button>
          </div>
        </section>
        <section className="paper plaque grid gap-2 bg-panel p-5 shadow-pop">
          <h2 className="font-display text-3xl">Pictures and files</h2>
          <Button icon={ImageDown} disabled={busy !== null} onClick={() => void run('The picture', () => takePicture(spec, { width: 1500, height: 2000, framing: 'body', transparent: true, gameId: game.id, color: character.color, type: 'image/png' }), 'png')}>
            Picture without background
          </Button>
          <Button icon={ImageDown} disabled={busy !== null} onClick={() => void run('The picture', () => takePicture(spec, { width: 1500, height: 1500, framing: 'half', gameId: game.id, color: character.color, type: 'image/png' }), 'png')}>
            Picture with background
          </Button>
          <Button icon={Box} disabled={busy !== null} onClick={() => void run('The 3D file', () => modelFile(spec), 'glb')}>
            3D file with colours (GLB)
          </Button>
          <Button icon={Camera} disabled={busy !== null} onClick={() => void newPortrait()}>
            Use a new portrait of the figure
          </Button>
          <LinkButton to="?view=print" icon={Printer}>
            Print the sheet
          </LinkButton>
        </section>
      </aside>
    </div>
  );
}
