import { ArrowUpRight, Dices } from 'lucide-react';
import { Suspense, useState } from 'react';
import { useLocation } from 'react-router';
import { requestRoll } from '@/core/dice';
import { gameMeta, useActiveGameId, useRuleset } from '@/core/game';
import { useIsGm, useSession, useViewer } from '@/core/session';
import { usePref } from '@/core/storage';
import type { GameId } from '@/rules/types';
import { Button, Checkbox, Chip, cx, LinkButton, NumberStepper, Popover, Spinner, toast } from '@/ui';
import { useChosen } from '../designs';
import { isPlainType, requestOf, useDraft } from '../draft';
import { DiceButtons, diceFor, EdgeControl, FormulaInput, glyphColors, TargetControl } from './controls';
import { DieGlyph } from './DieGlyph';

/** The round die in the corner: a small roller for the table and the character sheet. */
export function QuickRoll() {
  const { pathname } = useLocation();
  const session = useSession();
  const viewer = useViewer();
  const [active] = useActiveGameId();
  const [panel] = usePref('play.panel', true);
  const table = pathname.startsWith('/play/');
  const gameId = session?.gameId ?? active ?? 'freeform';
  const { dice } = useChosen(gameId, table ? viewer?.id : null);
  const sheet = /^\/characters\/(?!new)[^/]+$/.test(pathname);
  if (!(table && session && viewer?.role !== 'spectator') && !sheet) return null;
  const { fill, ink } = glyphColors(dice, 20);
  return (
    // On a phone the panel of the table takes the lower half of the screen, and the die stays above it.
    <div className={cx('fixed bottom-5 z-20 transition-[right] duration-300', table && panel ? 'right-[26rem] max-md:right-5 max-md:bottom-[calc((100dvh-3.75rem)*0.55+1.25rem)]' : 'right-5')}>
      <Popover
        place="top"
        align="end"
        tone="cloth"
        label="Roll dice"
        className="w-[27rem] max-w-[calc(100vw-2rem)]"
        trigger={(props) => (
          <button
            type="button"
            {...props}
            aria-label="Roll dice"
            data-tip="Roll dice"
            className="grid size-18 place-items-center rounded-full drop-shadow-[0_10px_18px_rgb(0_0_0/0.5)] transition-transform duration-200 ease-out hover:scale-108 hover:rotate-12 active:scale-95"
          >
            <DieGlyph sides={20} text={20} size={68} fill={fill} ink={ink} />
          </button>
        )}
      >
        {(close) => (
          <Suspense fallback={<Spinner className="p-6" />}>
            <Roller gameId={gameId} onRolled={close} />
          </Suspense>
        )}
      </Popover>
    </div>
  );
}

function Roller({ gameId, onRolled }: { gameId: GameId; onRolled: () => void }) {
  const ruleset = useRuleset(gameId);
  const session = useSession();
  const viewer = useViewer();
  const isGm = useIsGm();
  const { dice } = useChosen(gameId, session ? viewer?.id : null);
  const types = ruleset.rollTypes;
  const tools = useDraft(types);
  const { draft, type, problem } = tools;
  const [secret, setSecret] = useState(false);
  const shortcuts = types.filter((t) => !isPlainType(t)).slice(0, 7);

  const roll = () => {
    if (problem) return;
    onRolled();
    const who = session && viewer ? { playerId: viewer.id, actorName: session.participants[viewer.id]?.name } : {};
    requestRoll(requestOf(draft, gameId, type, { ...who, ...(secret ? { visibility: 'gm' as const } : {}) })).catch((error: unknown) =>
      toast({ text: error instanceof Error ? error.message : 'This roll did not work', tone: 'bad' }),
    );
  };

  return (
    <div className="grid gap-4">
      {shortcuts.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {shortcuts.map((t) => (
            <Chip key={t.id} selected={draft.kind === t.id} onClick={() => tools.pick(t.id)} data-tip={t.help}>
              {t.label}
            </Chip>
          ))}
        </div>
      )}
      <DiceButtons tools={tools} look={dice} dice={diceFor(gameMeta(gameId)?.dice ?? [])} size={36} />
      <div className="flex items-start gap-2">
        <FormulaInput tools={tools} onEnter={roll} className="min-w-0 flex-1" />
        <NumberStepper compact label="Bonus" value={tools.bonus} min={-50} max={99} onChange={tools.setBonus} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <EdgeControl tools={tools} size="sm" />
        <TargetControl tools={tools} />
      </div>
      {isGm && session && (
        <Checkbox checked={secret} onChange={setSecret}>
          Only I see this roll
        </Checkbox>
      )}
      <div className="flex items-center justify-between gap-2">
        <LinkButton to="/dice" variant="ghost" size="sm" iconRight={ArrowUpRight}>
          All dice
        </LinkButton>
        <Button variant="primary" icon={Dices} onClick={roll} disabled={problem !== null}>
          Roll
        </Button>
      </div>
    </div>
  );
}
