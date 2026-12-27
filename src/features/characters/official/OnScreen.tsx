import { useAssetUrl } from '@/core/storage';
import type { GameMeta } from '@/rules/types';
import { MM } from '../print/flow';
import { PAPER } from '../print/Pages';
import { useSheet } from '../sheet/state';
import type { Desk } from './parts';
import { OfficialPages } from './sheets';
import '../print/print.css';
import './official.css';

/** The official-style pages on the table: numbers roll, circles are marked, names open their words. */
export function OnScreen({ game, width }: { game: GameMeta; width: number }) {
  const { character, ruleset, sheet } = useSheet();
  const portrait = useAssetUrl(character.portrait);
  const size = PAPER[0]!;
  const two = width >= 1720;
  const zoom = Math.min(1.42, (two ? (width - 40) / 2 : width) / (size.width * MM));
  const desk: Desk = { character, ruleset, sheet, marked: true, live: true, ...(portrait ? { portrait } : {}) };
  return (
    <div className="mx-auto flex w-fit flex-wrap justify-center gap-6 *:shadow-pop" style={{ zoom }}>
      <OfficialPages desk={desk} game={game} size={size} />
    </div>
  );
}
