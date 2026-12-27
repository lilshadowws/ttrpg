import { Camera, Check, Dices, ImageUp, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { pickFile } from '@/core/files';
import { randomSeed } from '@/core/random';
import { putAsset, useAssetUrl } from '@/core/storage';
import { figureSpec } from '@/figures/humanoid';
import type { Problem, Ruleset } from '@/rules/types';
import { Button, ColorField, Field, IconButton, Spinner, TextInput, toast } from '@/ui';
import type { Draft } from '../model';
import { randomName } from '../names';
import { shrinkPicture, takePortrait } from '../stage/portrait';

const PRONOUNS = ['she/her', 'he/him', 'they/them'];
const RINGS = ['#e0574f', '#3f8fd6', '#46a36b', '#e09f2d', '#9a63d1', '#d65f9c', '#24a3a3', '#8d8a34', '#c46a3b', '#6b7fe0'];

/** The last page: a name, a picture, and what is still open. */
export function Finish({ ruleset, draft, problems, onChange, onGoTo }: { ruleset: Ruleset; draft: Draft; problems: readonly Problem[]; onChange: (change: Partial<Draft>) => void; onGoTo: (stepId: string) => void }) {
  const ideas = useMemo(() => Array.from({ length: 5 }, (_, i) => randomName(ruleset, draft.choices, draft.look.seed * 31 + i * 97)), [ruleset, draft.choices, draft.look.seed]);
  const open = problems.filter((problem) => problem.severity !== 'warning');
  return (
    <div className="grid gap-5">
      <div className="paper plaque grid gap-5 bg-panel p-5 shadow-card">
        <div className="grid gap-2">
          <Field label="Name">
            <div className="flex gap-2">
              <TextInput value={draft.name} onChange={(event) => onChange({ name: event.target.value })} placeholder="What do people call you?" maxLength={60} className="min-w-0 flex-1 !text-xl font-semibold" />
              <IconButton icon={Dices} label="Another name" variant="secondary" onClick={() => onChange({ name: randomName(ruleset, draft.choices, randomSeed()) })} />
            </div>
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {[...new Set(ideas)].slice(0, 4).map((name) => (
              <button key={name} type="button" onClick={() => onChange({ name })} className="rounded-control bg-raised px-3 py-1.5 text-sm text-soft hover:bg-line hover:text-ink">
                {name}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Pronouns" hint="So that the others say it right.">
            <TextInput value={draft.pronouns} onChange={(event) => onChange({ pronouns: event.target.value })} list="hero-pronouns" placeholder="they/them" maxLength={30} />
          </Field>
          <datalist id="hero-pronouns">
            {PRONOUNS.map((one) => (
              <option key={one} value={one} />
            ))}
          </datalist>
          <Field label="Who plays this hero?" hint="For sheets on a real table.">
            <TextInput value={draft.playerName} onChange={(event) => onChange({ playerName: event.target.value })} placeholder="Your name" maxLength={40} />
          </Field>
        </div>
        <Field label="Colour on the board" group>
          <ColorField label="Colour on the board" value={draft.color} swatches={RINGS} onChange={(color) => onChange({ color })} />
        </Field>
      </div>

      <Picture draft={draft} onChange={onChange} />

      {open.length > 0 ? (
        <div className="paper plaque grid gap-2 bg-panel p-5 shadow-card">
          <h3 className="flex items-center gap-2 font-display text-2xl">
            <TriangleAlert size={20} className="text-warn" /> Still open
          </h3>
          <ul className="grid gap-1">
            {open.map((problem, i) => (
              <li key={i}>
                <button type="button" onClick={() => onGoTo(problem.stepId)} className="w-full rounded-control px-3 py-2 text-left font-medium hover:bg-raised">
                  {problem.message}
                </button>
              </li>
            ))}
          </ul>
          <p className="text-sm text-soft">You can save now and finish this later.</p>
        </div>
      ) : (
        <p className="flex items-center gap-2 text-lg font-semibold text-good">
          <Check size={22} strokeWidth={3} /> Everything is chosen. Your hero is ready to play.
        </p>
      )}
    </div>
  );
}

function Picture({ draft, onChange }: { draft: Draft; onChange: (change: Partial<Draft>) => void }) {
  const saved = useAssetUrl(draft.portrait);
  const [taken, setTaken] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const spec = JSON.stringify(figureSpec(draft.look));
  const { ownPicture, gameId, color } = draft;
  useEffect(() => {
    if (!ownPicture) return;
    let live = true;
    let url: string | undefined;
    const wait = setTimeout(() => {
      takePortrait(JSON.parse(spec), gameId, color).then(
        (blob) => {
          if (!live) return;
          url = URL.createObjectURL(blob);
          setTaken(url);
          setFailed(false);
        },
        (error: unknown) => {
          console.error('The portrait could not be made', error);
          if (live) setFailed(true);
        },
      );
    }, 350);
    return () => {
      live = false;
      clearTimeout(wait);
      if (url) URL.revokeObjectURL(url);
    };
  }, [spec, ownPicture, gameId, color]);

  const choose = async () => {
    const file = await pickFile('image/*');
    if (!file) return;
    try {
      onChange({ portrait: await putAsset(await shrinkPicture(file)), ownPicture: false });
    } catch {
      toast({ text: 'This picture could not be opened. Try a PNG or a JPEG.', tone: 'bad' });
    }
  };
  const src = ownPicture ? taken : saved;
  return (
    <div className="paper plaque flex flex-wrap items-center gap-5 bg-panel p-5 shadow-card">
      <div className="grid size-36 shrink-0 place-items-center overflow-hidden rounded-card bg-raised">{src ? <img src={src} alt="Your hero’s picture" className="size-full object-cover" /> : failed ? null : <Spinner label="Taking a picture" />}</div>
      <div className="min-w-52 flex-1">
        <h3 className="font-display text-2xl">Picture</h3>
        <p className="mt-0.5 text-soft">{ownPicture ? 'Taken from your figure. It changes when the figure changes.' : 'Your own picture.'}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" icon={ImageUp} onClick={() => void choose()}>
            Use my own picture
          </Button>
          {!ownPicture && (
            <Button size="sm" variant="ghost" icon={Camera} onClick={() => onChange({ ownPicture: true })}>
              Take one of the figure
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
