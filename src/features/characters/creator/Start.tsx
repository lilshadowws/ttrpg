import { Dices, FileText, PencilRuler, RefreshCw, Sparkles } from 'lucide-react';
import type { GameMeta } from '@/rules/types';
import { ago, Button, cx, Notice } from '@/ui';
import type { ReadyHero } from '../heroes';
import type { Draft } from '../model';

/** The first screen of a new hero: take a ready one, or make your own. */
export function Start({
  game,
  heroes,
  selected,
  waiting,
  onSelect,
  onTake,
  onOwn,
  onSurprise,
  onOthers,
  onContinue,
  onForget,
}: {
  game: GameMeta;
  heroes: readonly ReadyHero[];
  selected: string | null;
  /** A hero somebody began earlier and did not finish. */
  waiting: { draft: Draft; at: number } | null;
  onSelect: (id: string) => void;
  onTake: (hero: ReadyHero) => void;
  onOwn: () => void;
  onSurprise: () => void;
  onOthers: () => void;
  onContinue: () => void;
  onForget: () => void;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between overflow-y-auto p-5 md:p-8 *:pointer-events-auto max-lg:static max-lg:gap-6">
      <header className="max-w-160 animate-rise self-start [text-shadow:0_2px_18px_rgb(0_0_0/0.65)]">
        <h1 className="font-display text-6xl leading-[0.95] text-balance max-md:text-5xl">Who do you want to be?</h1>
        <p className="mt-3 max-w-[46ch] text-lg text-ink/90">Take one of these four and play right away, or make your own hero for {game.name}. You can change everything later.</p>
        <div className="mt-5 flex flex-wrap gap-2.5 [text-shadow:none]">
          <Button variant="primary" size="lg" icon={PencilRuler} onClick={onOwn}>
            Make my own hero
          </Button>
          <Button size="lg" icon={Dices} onClick={onSurprise}>
            Surprise me
          </Button>
        </div>
        {waiting && (
          <Notice tone="info" icon={FileText} className="mt-4 max-w-120 [text-shadow:none]">
            <p>
              <strong>{waiting.draft.name || 'Your unfinished hero'}</strong> is still waiting, last changed {ago(waiting.at)}.
            </p>
            <div className="mt-2 flex gap-2">
              <Button size="sm" onClick={onContinue}>
                Go on
              </Button>
              <Button size="sm" variant="ghost" onClick={onForget}>
                Throw away
              </Button>
            </div>
          </Notice>
        )}
      </header>

      <section aria-label="Ready heroes" className="mx-auto w-full max-w-[1500px]">
        <div className="mb-2 flex justify-end">
          <Button size="sm" icon={RefreshCw} onClick={onOthers}>
            Four others
          </Button>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {heroes.map((hero, i) => {
            const active = hero.id === selected;
            return (
              <li key={hero.id} className="grid animate-rise" style={{ animationDelay: `${80 + i * 60}ms` }}>
                <article
                  className={cx('paper plaque grid content-start gap-1 bg-panel p-4 shadow-pop outline-3 outline-transparent transition-[outline-color,transform] duration-200', active && '-translate-y-1.5 !outline-second')}
                  onMouseEnter={() => onSelect(hero.id)}
                  onFocus={() => onSelect(hero.id)}
                >
                  <h2 className="font-display text-3xl leading-tight">{hero.name}</h2>
                  <p className="text-sm font-semibold text-accent-text">{hero.headline}</p>
                  <p className="leading-snug text-soft">{hero.pitch}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <Button size="sm" className="!bg-second !text-second-ink" onClick={() => onTake(hero)}>
                      Take {hero.name.split(' ')[0]}
                    </Button>
                    {hero.easy && (
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-good">
                        <Sparkles size={15} /> Easy to play
                      </span>
                    )}
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
