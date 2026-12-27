import { useMemo } from 'react';
import type { SessionState } from '@/core/session';
import type { Entity, Ruleset } from '@/rules/types';
import { charactersOf } from '../encounter/people';
import type { Scene } from '../model/types';
import { entityOf } from '../play/deeds';

/** How hard the fight on the board is for this party, by the rules of the game. Nothing when the game has no such rule. */
export function Strength({ ruleset, session, scene }: { ruleset: Ruleset; session: SessionState; scene: Scene }) {
  const characters = charactersOf(session);
  const rating = useMemo(() => {
    if (!ruleset.encounter) return null;
    const party = Object.values(characters).map(({ character }) => ({ level: character.level }));
    const foes = Object.values(scene.tokens)
      .filter((token) => token.side === 'foe' && token.kind === 'creature' && token.status !== 'dead')
      .map((token) => entityOf(token, ruleset))
      .filter((entity): entity is Entity => entity !== undefined);
    return party.length && foes.length ? ruleset.encounter(party, foes) : null;
  }, [characters, scene.tokens, ruleset]);
  if (!rating) return null;
  // Half of the scale is a fair fight, all of it twice as much.
  const place = Math.min(1, Math.max(0, rating.ratio / 2));
  return (
    <section aria-label="How hard this fight is" className="paper plaque bg-panel px-4 py-3 shadow-card">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold">{rating.label}</p>
        <p className="nums text-sm text-soft">
          {round(rating.points)} of {round(rating.budget)}
        </p>
      </div>
      <div
        className="relative mt-2.5 mb-1 h-2.5 rounded-full bg-linear-to-r from-good via-warn to-bad"
        role="meter"
        aria-label="Fight strength"
        aria-valuemin={0}
        aria-valuemax={2}
        aria-valuenow={rating.ratio}
        aria-valuetext={rating.label}
      >
        <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-panel" aria-hidden="true" />
        <span
          className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-3 border-panel bg-ink transition-[left] duration-500 ease-out"
          style={{ left: `${3 + place * 94}%` }}
          aria-hidden="true"
        />
      </div>
      {rating.detail && <p className="mt-2 text-sm text-soft">{rating.detail}</p>}
    </section>
  );
}

const round = (value: number) => (Number.isInteger(value) ? value : Math.round(value * 10) / 10);
