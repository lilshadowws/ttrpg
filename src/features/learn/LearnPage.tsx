import { Check, ChevronLeft, ChevronRight, Dices } from 'lucide-react';
import { Suspense, useState, type ReactNode } from 'react';
import type { IconType } from 'react-icons';
import { GiGraduateCap, GiMeeple, GiRoundTable, GiSandsOfTime, GiThreeFriends, GiWeightScale } from 'react-icons/gi';
import { useActiveGame, useRuleset } from '@/core/game';
import { requestSpec, type RollResult } from '@/core/dice';
import { usePref } from '@/core/storage';
import type { GameMeta, RollSpec, Ruleset } from '@/rules/types';
import { Button, cx, EmptyState, GameEmblem, LinkButton, Markdown, Page, SearchInput, SectionTitle, Spinner } from '@/ui';
import { Example } from './Example';

/** From "I have never done this" to a first evening, in the words of the chosen game. */
export default function LearnPage() {
  const game = useActiveGame();
  if (!game) {
    return (
      <div className="grid h-full place-items-center p-8">
        <EmptyState
          icon={GiGraduateCap}
          title="Which game do you want to learn?"
          action={
            <LinkButton to="/" variant="primary">
              Choose a game
            </LinkButton>
          }
        >
          Every game has its own short guide. If you have never played before, take the one whose box you like best.
        </EmptyState>
      </div>
    );
  }
  return (
    <Page>
      <Intro game={game} />
      <Suspense fallback={<Spinner className="mt-10" />}>
        <Guide key={game.id} gameId={game.id} />
      </Suspense>
    </Page>
  );
}

const WEIGHT = ['', 'Very easy to learn', 'Easy to learn', 'Some rules to learn', 'Many rules', 'A lot of rules'];

function Intro({ game }: { game: GameMeta }) {
  return (
    <header className="grid items-end gap-8 lg:grid-cols-[1fr_auto]">
      <div>
        <h1 className="font-display text-6xl">Learn {game.name}</h1>
        <p className="mt-3 max-w-[60ch] text-lg text-soft">{game.pitch}</p>
      </div>
      <ul className="grid gap-2 text-soft">
        <Fact icon={GiWeightScale}>{WEIGHT[game.complexity]}</Fact>
        <Fact icon={GiThreeFriends}>
          {game.players.min} to {game.players.max} people, best with {game.players.ideal}
        </Fact>
        <Fact icon={GiSandsOfTime}>{game.sessionLength}</Fact>
      </ul>
    </header>
  );
}

function Fact({ icon: Icon, children }: { icon: IconType; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <Icon size={24} className="shrink-0 text-accent-text" /> <span>{children}</span>
    </li>
  );
}

function Guide({ gameId }: { gameId: string }) {
  const ruleset = useRuleset(gameId);
  const { guide, meta } = ruleset;
  return (
    <>
      {guide.sections.length > 0 && <FiveMinutes ruleset={ruleset} />}

      <section className="mt-16 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div>
          <SectionTitle>What it sounds like</SectionTitle>
          <p className="mt-3 max-w-[40ch] text-soft">
            Never played before? Read along for a minute. One person describes the world, the others say what their heroes do, and when something could go
            wrong, you roll.
          </p>
        </div>
        <Example ruleset={ruleset} />
      </section>

      {guide.firstSession.length > 0 && (
        <section className="mt-16">
          <SectionTitle>Your first evening</SectionTitle>
          <ol className="mt-5 grid gap-x-10 gap-y-7 md:grid-cols-2 xl:grid-cols-4">
            {guide.firstSession.map((step, index) => (
              <li key={step.title} className="relative border-t-2 border-line-strong pt-4">
                <span className="nums absolute -top-4 left-0 grid size-8 place-items-center rounded-full bg-accent font-bold text-accent-ink">{index + 1}</span>
                <h3 className="mt-2 text-lg font-bold">{step.title}</h3>
                <Markdown className="mt-1 text-soft">{step.body}</Markdown>
              </li>
            ))}
          </ol>
          <div className="mt-8 flex flex-wrap gap-3">
            <LinkButton to="/characters/new" variant="primary" size="lg" icon={GiMeeple}>
              Make your first character
            </LinkButton>
            <LinkButton to="/play" size="lg" icon={GiRoundTable}>
              Set up a table
            </LinkButton>
          </div>
        </section>
      )}

      <section className="mt-16 grid gap-6 lg:grid-cols-2">
        <Tips title="When you play a hero" tips={guide.playerTips} />
        {meta.needsGameMaster && <Tips title={`When you are the ${meta.gameMasterTitle}`} tips={guide.gameMasterTips} />}
      </section>

      {guide.glossary.length > 0 && <Words ruleset={ruleset} />}
    </>
  );
}

const NONE: string[] = [];

/** The guide as a small book: one thing on each page, with dice where trying is faster than reading. */
function FiveMinutes({ ruleset }: { ruleset: Ruleset }) {
  const { sections } = ruleset.guide;
  const [read, setRead] = usePref<string[]>(`learn.${ruleset.meta.id}`, NONE);
  const [at, setAt] = useState(() => {
    const next = sections.findIndex((section) => !read.includes(section.id));
    return next < 0 ? 0 : next;
  });
  const page = sections[at]!;
  const done = (id: string) => setRead((old) => (old.includes(id) ? old : [...old, id]));
  const turn = (to: number) => {
    done(page.id);
    setAt(to);
  };
  const finished = sections.every((section) => read.includes(section.id));

  return (
    <section className="mt-12">
      <SectionTitle>The rules in five minutes</SectionTitle>
      <div className="mt-5 grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <ol className="grid content-start gap-0.5 max-lg:hidden">
          {sections.map((section, index) => (
            <li key={section.id}>
              <button
                type="button"
                aria-current={index === at ? 'page' : undefined}
                onClick={() => turn(index)}
                className={cx('flex min-h-11 w-full items-center gap-3 rounded-control px-3 py-2 text-left font-medium', index === at ? 'paper bg-panel text-ink' : 'text-soft hover:bg-raised hover:text-ink')}
              >
                <span className={cx('nums grid size-6 shrink-0 place-items-center rounded-full text-sm font-bold', read.includes(section.id) ? 'bg-accent text-accent-ink' : 'bg-raised')}>
                  {read.includes(section.id) ? <Check size={15} strokeWidth={3} /> : index + 1}
                </span>
                {section.title}
              </button>
            </li>
          ))}
        </ol>

        <article className="paper plaque flex min-h-80 flex-col bg-panel p-8 text-ink shadow-card md:p-10">
          <div key={page.id} className="flex-1 animate-rise">
            <h3 className="font-display text-4xl">{page.title}</h3>
            <Markdown className="mt-4 max-w-[64ch] text-lg leading-relaxed">{page.body}</Markdown>
            {page.tryRoll && <TryRoll key={page.id} spec={page.tryRoll} />}
          </div>
          <div className="mt-8 flex items-center justify-between gap-4 border-t border-line pt-5">
            <Button variant="ghost" icon={ChevronLeft} disabled={at === 0} onClick={() => turn(at - 1)}>
              Back
            </Button>
            <span className="nums text-soft">
              {at + 1} of {sections.length}
            </span>
            {at < sections.length - 1 ? (
              <Button variant="primary" onClick={() => turn(at + 1)}>
                Next <ChevronRight size={18} />
              </Button>
            ) : (
              <Button variant={finished ? 'secondary' : 'primary'} icon={Check} onClick={() => done(page.id)}>
                {finished ? 'You know the basics' : 'Got it'}
              </Button>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}

function TryRoll({ spec }: { spec: RollSpec }) {
  const [result, setResult] = useState<RollResult | null>(null);
  const [busy, setBusy] = useState(false);
  const roll = async () => {
    setBusy(true);
    try {
      setResult(await requestSpec(spec));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-6 flex flex-wrap items-center gap-5 rounded-card bg-raised p-5">
      <div className="min-w-52 flex-1">
        {result ? (
          <>
            <p className="font-display text-2xl">{result.outcome.title}</p>
            <p className="nums text-soft">{result.breakdown}</p>
            {result.outcome.detail && <p className="mt-1">{result.outcome.detail}</p>}
          </>
        ) : (
          <>
            <p className="font-semibold">Try it: {spec.label}</p>
            <p className="nums text-soft">
              {spec.notation}
              {spec.target && `, ${spec.target.label} ${spec.target.value}`}
            </p>
          </>
        )}
      </div>
      <Button icon={Dices} variant={result ? 'secondary' : 'primary'} disabled={busy} onClick={() => void roll()}>
        {busy ? 'Rolling' : result ? 'Once more' : 'Roll the dice'}
      </Button>
    </div>
  );
}

function Tips({ title, tips }: { title: string; tips: readonly string[] }) {
  if (!tips.length) return null;
  return (
    <div className="rounded-panel bg-panel p-7">
      <h2 className="font-display text-3xl">{title}</h2>
      <ul className="mt-4 grid gap-3">
        {tips.map((tip) => (
          <li key={tip} className="flex gap-3">
            <span aria-hidden="true" className="mt-2.5 size-2 shrink-0 rotate-45 bg-accent" />
            <Markdown>{tip}</Markdown>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Words({ ruleset }: { ruleset: Ruleset }) {
  const [query, setQuery] = useState('');
  const words = query.trim().toLowerCase();
  const found = ruleset.guide.glossary.filter(({ term, meaning }) => !words || `${term} ${meaning}`.toLowerCase().includes(words));
  return (
    <section className="mt-16">
      <SectionTitle
        actions={<SearchInput value={query} onChange={setQuery} placeholder="Find a word" className="w-64" />}
      >
        <span className="flex items-center gap-3">
          <GameEmblem gameId={ruleset.meta.id} size={30} /> Words you will hear
        </span>
      </SectionTitle>
      <dl className="mt-5 grid gap-x-10 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
        {found.map(({ term, meaning }) => (
          <div key={term}>
            <dt className="font-bold">{term}</dt>
            <dd className="mt-0.5 text-soft">{meaning}</dd>
          </div>
        ))}
      </dl>
      {found.length === 0 && <p className="text-soft">That word is not in the list.</p>}
    </section>
  );
}
