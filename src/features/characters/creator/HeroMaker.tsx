import { ArrowLeft, ArrowRight, Check, PersonStanding, ScanFace, Undo2, WandSparkles, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { randomInt, randomSeed } from '@/core/random';
import { useShortcut } from '@/core/shortcuts';
import { collection, getPref, putAsset, setPref } from '@/core/storage';
import type { Character } from '@/core/types/character';
import type { FigureAnimation } from '@/figures';
import { figureSpec } from '@/figures/humanoid';
import type { Choices, ChoiceValue, CreationStep, GameMeta, PickField, RuleOption, Ruleset } from '@/rules/types';
import { Button, cx, IconButton, toast } from '@/ui';
import { PackNotice } from '../../settings/PackNotice';
import { type ReadyHero, readyHeroes } from '../heroes';
import { type Auto, toCharacter, type Draft, fillObvious, followChoices, identityOf, isName, newDraft, picked, questionFor, tidyChoices } from '../model';
import { randomName } from '../names';
import { type Focus, HeroStage, type StageHero } from '../stage/HeroStage';
import { takePortrait } from '../stage/portrait';
import { useBox } from '../useBox';
import { OptionDetails, SoFar } from './Details';
import { FieldView } from './FieldView';
import { Finish } from './Finish';
import { LookEditor } from './LookEditor';
import { firstAssignment } from './NumberFields';
import { Start } from './Start';

interface Page {
  id: string;
  title: string;
  help: string;
  /** Missing on the pages that every game has: the look and the end. */
  step?: CreationStep;
}

interface Waiting {
  draft: Draft;
  at: number;
}
const waitingKey = (gameId: string) => `hero-draft:${gameId}`;

/** The questions of the game, with the look right after people and class, where it is the most fun. */
function pagesOf(ruleset: Ruleset, choices: Choices): Page[] {
  // The name has its place on the last page, beside the picture.
  const pages: Page[] = ruleset
    .steps(choices)
    .map((step) => ({ ...step, fields: step.fields.filter((field) => !isName(field)) }))
    .filter((step) => step.fields.length > 0)
    .map((step) => ({ id: step.id, title: step.title, help: step.help, step }));
  const after = Math.max(...(['people', 'role'] as const).map((what) => pages.findIndex((page) => page.id === questionFor(ruleset, choices, what)?.step.id)), 0);
  pages.splice(after + 1, 0, { id: 'look', title: 'How do you look?', help: 'Your figure stands on the board for you. Start from what you see, or change every bit of it.' });
  pages.push({ id: 'finish', title: 'Who are you?', help: 'Give your hero a name, and you are done.' });
  return pages;
}

/** Makes a new hero or changes a saved one: questions on the left, the hero on the table, explanations on the right. */
export function HeroMaker({
  game,
  ruleset,
  old,
  firstPage,
  goOn,
  then,
}: {
  game: GameMeta;
  ruleset: Ruleset;
  old?: { character: Character; draft: Draft };
  firstPage?: string;
  /** Opens the hero that was begun earlier instead of the first screen. */
  goOn?: boolean;
  /** Where to go with the finished hero, such as back to a table. `:id` stands for the hero. */
  then?: string;
}) {
  const navigate = useNavigate();
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const box = useBox(root);
  const [draft, setDraft] = useState<Draft | null>(() => old?.draft ?? (goOn ? (getPref<Waiting | null>(waitingKey(game.id), null)?.draft ?? null) : null));
  const [round, setRound] = useState(0);
  const heroes = useMemo(() => (old ? [] : readyHeroes(ruleset, round)), [old, ruleset, round]);
  const [selected, setSelected] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<Waiting | null>(() => (old ? null : getPref<Waiting | null>(waitingKey(game.id), null)));
  /** Keeps the figure on its place when a ready hero is taken: the scene knows it by this id. */
  const [stageId, setStageId] = useState('hero');

  const [pageId, setPageId] = useState(firstPage ?? '');
  const [detail, setDetail] = useState<{ collection: string; option: RuleOption; field: PickField } | null>(null);
  const [focus, setFocus] = useState<Focus>('body');
  const [motion, setMotion] = useState<{ name: FigureAnimation; at: number }>();
  const [saving, setSaving] = useState(false);
  const history = useRef<Draft[]>([]);
  const [undos, setUndos] = useState(0);
  const lastEdit = useRef({ what: '', at: 0 });

  const pages = useMemo(() => (draft ? pagesOf(ruleset, draft.choices) : []), [ruleset, draft]);
  const problems = useMemo(() => (draft ? ruleset.check(draft.choices).filter((problem) => problem.fieldId !== 'name') : []), [ruleset, draft]);
  const sheet = useMemo(() => (draft ? ruleset.derive(draft.choices) : null), [ruleset, draft]);
  const at = Math.max(0, pages.findIndex((page) => page.id === pageId));
  const page = pages[at];

  /* A new hero is kept in the browser while it grows, so that nothing is lost when the tab closes. */
  useEffect(() => {
    if (!draft || old) return;
    const wait = setTimeout(() => setPref(waitingKey(game.id), { draft, at: Date.now() } satisfies Waiting), 500);
    return () => clearTimeout(wait);
  }, [draft, old, game.id]);

  /** Every change goes through here. Quick changes of the same thing count as one for undo. */
  const change = useCallback((what: string, make: (draft: Draft) => Draft) => {
    setDraft((now) => {
      if (!now) return now;
      const next = make(now);
      const { current } = lastEdit;
      const quick = current.what === what && Date.now() - current.at < 900;
      lastEdit.current = { what, at: Date.now() };
      if (!quick && history.current[history.current.length - 1] !== now) {
        history.current = [...history.current.slice(-59), now];
        setUndos(history.current.length);
      }
      return next;
    });
  }, []);
  const undo = () => {
    const before = history.current.pop();
    if (!before) return;
    setUndos(history.current.length);
    lastEdit.current = { what: '', at: 0 };
    setDraft(before);
  };
  useShortcut('mod+z', 'Undo', undo, { group: 'Creator' });

  const begin = (next: Draft, id = 'hero', to?: string) => {
    history.current = [];
    setUndos(0);
    setStageId(id);
    setDraft(next);
    setDetail(null);
    setFocus('body');
    setPageId(to ?? pagesOf(ruleset, next.choices)[0]!.id);
  };

  const goTo = (id: string) => {
    const next = pages.find((one) => one.id === id);
    if (!next || !draft) return;
    setPageId(id);
    setDetail(null);
    setFocus(id === 'look' ? 'face' : 'body');
    scroller.current?.scrollTo({ top: 0 });
    // Numbers are never empty: they start where they suit the class, and can be swapped from there.
    const empty = next.step?.fields.filter((field) => field.kind === 'assign' && !(field.id in draft.choices)) ?? [];
    if (empty.length) {
      change('fill', (now) => ({ ...now, choices: { ...now.choices, ...Object.fromEntries(empty.map((field) => [field.id, field.kind === 'assign' ? firstAssignment(field) : {}])) } }));
    }
  };

  const answer = (id: string, value: ChoiceValue) => {
    if (!draft) return;
    const roleField = questionFor(ruleset, draft.choices, 'role')?.field.id;
    if (id === roleField && Array.isArray(value) && value[0] !== picked(draft.choices, id)[0]) {
      const role = identityOf(ruleset, { ...draft.choices, [id]: value }).role;
      setMotion({ name: /wiz|magic|sorc|warlock|druid|cleric|light|song|bard/.test(role?.id ?? '') ? 'cast' : 'attack', at: Date.now() });
    }
    change(id, (now) => followChoices(ruleset, now, fillObvious(ruleset, tidyChoices(ruleset, { ...now.choices, [id]: value }))));
  };

  const fillRest = () => {
    change('fill-rest', (now) => {
      const next = followChoices(ruleset, now, ruleset.quickBuild(randomInt, now.choices));
      return { ...next, name: next.name || randomName(ruleset, next.choices, randomSeed()) };
    });
    setMotion({ name: 'cheer', at: Date.now() });
    setPageId('finish');
    setDetail(null);
    setFocus('body');
  };

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      let ready = draft;
      if (!ready.name.trim()) ready = { ...ready, name: randomName(ruleset, ready.choices, ready.look.seed) };
      if (ready.ownPicture) {
        const picture = await takePortrait(figureSpec(ready.look), game.id, ready.color).then(putAsset, (error: unknown) => {
          console.error('The portrait could not be made', error);
          return undefined;
        });
        ready = { ...ready, portrait: picture ?? ready.portrait };
      }
      const saved = await collection<Character>('characters').put(toCharacter(ready, ruleset, old?.character));
      if (!old) setPref(waitingKey(game.id), null);
      toast({ text: old ? `${saved.name} is saved.` : `${saved.name} is ready to play.`, tone: 'good' });
      void navigate(then ? then.replaceAll(':id', saved.id) : `/characters/${saved.id}`);
    } catch (error) {
      console.error(error);
      toast({ text: 'The hero could not be saved. Is this device out of space?', tone: 'bad' });
      setSaving(false);
    }
  };

  const wide = box.width >= 1000;
  const leftWidth = !draft || !wide ? 0 : Math.round(Math.min(780, Math.max(500, box.width * 0.44)));
  const rightWidth = !draft || box.width < 1180 ? 0 : Math.round(Math.min(380, Math.max(300, box.width * 0.24)));
  const spec = useMemo(() => (draft ? figureSpec(draft.look) : null), [draft]);
  const shown: StageHero[] = draft && spec ? [{ id: stageId, spec, color: draft.color }] : heroes.map((hero) => ({ id: hero.id, spec: hero.spec, color: hero.draft.color }));
  const look = draft?.look;
  const paints = look ? [look.outfit.primary, look.outfit.second, look.skin.color, look.hair.color, look.outfit.leather, look.outfit.metal, look.outfit.capeColor, look.face.eyeColor] : heroes.flatMap((hero) => [hero.draft.look.outfit.primary, hero.draft.look.outfit.second]);
  const active = !draft ? (heroes.find((hero) => hero.id === selected) ?? null) : null;

  const stage = (
    <HeroStage
      game={game}
      heroes={shown}
      selected={active?.id ?? null}
      focus={focus}
      paints={paints}
      inset={draft ? { left: leftWidth, right: rightWidth ? rightWidth + 24 : 0, top: 60, bottom: wide ? 110 : 40 } : { left: 0, right: 0, top: wide ? 40 : 10, bottom: wide ? 230 : 10 }}
      motion={motion}
      onPick={(id) => (id === selected ? take(heroes.find((hero) => hero.id === id)) : setSelected(id))}
      label={draft ? `The figure of ${draft.name || 'your hero'}` : 'Four ready heroes side by side'}
      className={wide ? '!absolute inset-0' : draft ? 'sticky top-0 z-10 h-[44vh]' : 'h-[46vh]'}
    />
  );

  function take(hero: ReadyHero | undefined) {
    if (!hero) return;
    setMotion({ name: 'cheer', at: Date.now() });
    begin(hero.draft, hero.id, 'finish');
  }

  if (!draft) {
    return (
      <div ref={root} className="relative h-full overflow-y-auto bg-sunken">
        {stage}
        <Start
          game={game}
          heroes={heroes}
          selected={selected}
          waiting={waiting}
          onSelect={setSelected}
          onTake={take}
          onOwn={() => begin(newDraft(ruleset, game.theme.accent))}
          onSurprise={() => {
            const seed = randomSeed() % 100000;
            const choices = ruleset.quickBuild(randomInt);
            setMotion({ name: 'cheer', at: Date.now() });
            begin({ ...newDraft(ruleset, game.theme.accent, choices, seed), name: randomName(ruleset, choices, seed) }, 'hero', 'finish');
          }}
          onOthers={() => {
            setSelected(null);
            setRound(round + 1);
          }}
          onContinue={() => waiting && begin(waiting.draft)}
          onForget={() => {
            setPref(waitingKey(game.id), null);
            setWaiting(null);
          }}
        />
      </div>
    );
  }

  const here = problems.filter((problem) => problem.stepId === page?.id);
  const next = pages[at + 1];
  const canChoose = detail && page?.step?.fields.some((field) => field.id === detail.field.id);
  const detailValue = detail ? picked(draft.choices, detail.field.id) : [];
  const fields = page?.step?.fields ?? [];
  const lookChange = (nextLook: Draft['look'], auto: Partial<Auto> = {}) =>
    change('look', (now) => {
      const free = { ...now, auto: { ...now.auto, ...auto } };
      // Following the equipment again takes effect at once.
      return auto.gear ? followChoices(ruleset, { ...free, look: nextLook }, now.choices) : { ...free, look: nextLook };
    });

  const panel = (
    <div className={cx('flex min-h-0 flex-col', wide ? 'absolute inset-y-0 left-0 bg-table/94 shadow-pop' : 'relative bg-table')} style={wide ? { width: leftWidth } : undefined}>
      <header className="flex items-center gap-3 px-6 pt-5 pb-3 max-md:px-4">
        <IconButton icon={X} label={old ? 'Leave without saving' : 'Leave. Your hero waits here for you'} onClick={() => void navigate(old ? `/characters/${old.character.id}` : '/characters')} className="-ml-2" />
        <ol className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" aria-label="Steps">
          {pages.map((one, i) => {
            const open = one.step ? problems.some((problem) => problem.stepId === one.id && problem.severity !== 'warning') : one.id === 'finish' && !draft.name.trim();
            const current = i === at;
            return (
              <li key={one.id}>
                <button
                  type="button"
                  aria-current={current ? 'step' : undefined}
                  aria-label={`Step ${i + 1}: ${one.title}${open ? '' : ', done'}`}
                  data-tip={one.title}
                  onClick={() => goTo(one.id)}
                  className={cx(
                    'grid h-8 min-w-8 place-items-center rounded-full border-2 px-1.5 text-sm font-bold transition-colors',
                    current ? 'border-accent bg-accent text-accent-ink' : open ? 'border-line-strong text-soft hover:border-accent hover:text-ink' : 'border-second bg-second text-second-ink hover:brightness-110',
                  )}
                >
                  {open || current ? i + 1 : <Check size={15} strokeWidth={3.5} />}
                </button>
              </li>
            );
          })}
        </ol>
      </header>

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-6 pb-8 max-md:px-4">
        <div key={page?.id} className="grid animate-rise gap-7">
          <div>
            <h1 className="font-display text-5xl leading-none text-balance">{page?.title}</h1>
            {page?.help && <p className="mt-2 max-w-[62ch] text-lg text-soft">{page.help}</p>}
          </div>
          {at === 0 && <PackNotice ruleset={ruleset} />}
          {page?.step &&
            fields.map((field) => (
              <FieldView
                key={field.id}
                field={field}
                ruleset={ruleset}
                choices={draft.choices}
                alone={fields.filter((one) => one.kind !== 'number').length === 1}
                onAnswer={answer}
                onLook={(name, option, from) => setDetail({ collection: name, option, field: from })}
                looking={detail?.field.id === field.id ? detail.option.id : undefined}
                problem={here.find((problem) => problem.fieldId === field.id && problem.severity === 'error')?.message}
              />
            ))}
          {page?.id === 'look' && (
            <LookEditor look={draft.look} auto={draft.auto} gameHasPeople={Boolean(identityOf(ruleset, draft.choices).people)} onChange={lookChange} onFocus={setFocus} onUndo={undos > 0 ? undo : undefined} />
          )}
          {page?.id === 'finish' && <Finish ruleset={ruleset} draft={draft} problems={problems} onGoTo={goTo} onChange={(some) => change('finish', (now) => ({ ...now, ...some }))} />}
          {!rightWidth && detail && canChoose && <OptionDetails ruleset={ruleset} collection={detail.collection} option={detail.option} selected={detailValue.includes(detail.option.id)} onClose={() => setDetail(null)} />}
        </div>
      </div>

      <footer className="flex items-center gap-3 border-t border-line px-6 py-4 max-md:sticky max-md:bottom-0 max-md:bg-table max-md:px-4">
        <Button variant="ghost" icon={ArrowLeft} onClick={() => (at > 0 ? goTo(pages[at - 1]!.id) : old ? void navigate(`/characters/${old.character.id}`) : setDraft(null))}>
          Back
        </Button>
        <p className="min-w-0 flex-1 truncate text-right text-sm text-soft max-md:hidden">{here.find((problem) => problem.severity !== 'warning')?.message}</p>
        {next && !old && problems.some((problem) => problem.severity !== 'warning') && (
          <Button icon={WandSparkles} onClick={fillRest} data-tip="Chooses everything that is still open, so that it fits">
            Fill in the rest
          </Button>
        )}
        {old && next && (
          <Button icon={Check} disabled={saving} onClick={() => void save()}>
            Save
          </Button>
        )}
        {next ? (
          <Button variant="primary" iconRight={ArrowRight} onClick={() => goTo(next.id)}>
            Next
          </Button>
        ) : (
          <Button variant="primary" icon={Check} disabled={saving} onClick={() => void save()}>
            {saving ? 'Saving' : then ? 'Save and go to the table' : 'Save hero'}
          </Button>
        )}
      </footer>
    </div>
  );

  return (
    <div ref={root} className={cx('relative h-full bg-sunken', wide ? 'overflow-hidden' : 'overflow-y-auto')}>
      {stage}
      {panel}
      <div className="pointer-events-none absolute z-20 flex flex-col items-center gap-3 *:pointer-events-auto" style={wide ? { left: leftWidth, right: rightWidth ? rightWidth + 24 : 0, top: 20 } : { left: 0, right: 0, top: 10 }}>
        <div className="flex gap-1 rounded-control bg-table/80 p-1">
          <ViewButton icon={PersonStanding} label="Whole figure" active={focus === 'body'} onClick={() => setFocus('body')} />
          <ViewButton icon={ScanFace} label="Face" active={focus === 'face'} onClick={() => setFocus('face')} />
          <ViewButton icon={Undo2} label="From behind" active={focus === 'back'} onClick={() => setFocus('back')} />
        </div>
      </div>
      {wide && (
        <div className="pointer-events-none absolute bottom-7 z-20 text-center [text-shadow:0_2px_16px_rgb(0_0_0/0.75)]" style={{ left: leftWidth + 16, right: rightWidth ? rightWidth + 40 : 16 }}>
          <p className="font-display text-4xl leading-tight text-balance">{draft.name || 'Your hero'}</p>
          <p className="text-ink/85">{sheet?.headline}</p>
        </div>
      )}
      {rightWidth > 0 && sheet && (
        <div className="absolute top-5 right-6 z-20 max-h-[calc(100%-2.5rem)] overflow-y-auto" style={{ width: rightWidth }}>
          {detail && canChoose ? (
            <OptionDetails
              ruleset={ruleset}
              collection={detail.collection}
              option={detail.option}
              selected={detailValue.includes(detail.option.id)}
              onClose={() => setDetail(null)}
              onChoose={detailValue.length < detail.field.max || detail.field.max === 1 ? () => answer(detail.field.id, detail.field.max === 1 ? [detail.option.id] : [...detailValue, detail.option.id]) : undefined}
            />
          ) : (
            <SoFar sheet={sheet}>
              <h2 className="font-display text-2xl">So far</h2>
            </SoFar>
          )}
        </div>
      )}
    </div>
  );
}

function ViewButton({ icon, label, active, onClick }: { icon: typeof ScanFace; label: string; active: boolean; onClick: () => void }) {
  return <IconButton icon={icon} label={label} size="sm" active={active} onClick={onClick} />;
}
