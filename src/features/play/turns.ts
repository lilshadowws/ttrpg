import type { SessionState, TurnEntry, TurnMode } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import type { PlayRules } from '@/rules/types';

/** Everyone who takes part in a scene: the figures on the board, or the party and the foes when there is no board. */
export function entriesFor(session: SessionState): TurnEntry[] {
  const encounter = sliceOf(session, 'encounter');
  const characters = sliceOf(session, 'characters');
  const scene = encounter.activeId ? encounter.scenes[encounter.activeId] : undefined;
  const entries: TurnEntry[] = [];
  const present = new Set<string>();
  if (scene) {
    const figures = Object.values(scene.tokens)
      .filter((token) => token.kind !== 'object' && token.status !== 'dead')
      .sort((a, b) => Number(b.side === 'party') - Number(a.side === 'party') || a.addedAt - b.addedAt);
    for (const token of figures) {
      const owner = token.characterId ? characters[token.characterId] : undefined;
      if (token.characterId) present.add(token.characterId);
      entries.push({
        id: token.id,
        name: token.name,
        playerId: owner?.ownerId ?? null,
        tokenId: token.id,
        ...(token.characterId ? { characterId: token.characterId } : {}),
        ...(owner?.character.color || token.color ? { color: owner?.character.color ?? token.color } : {}),
        ...(token.visibility ? { visibility: token.visibility } : {}),
      });
    }
  }
  for (const { ownerId, character } of Object.values(characters)) {
    if (present.has(character.id)) continue;
    entries.push({ id: character.id, name: character.name, playerId: ownerId, characterId: character.id, color: character.color });
  }
  if (!entries.some((entry) => entry.playerId === null && !entry.characterId)) {
    entries.push({ id: 'foes', name: 'Foes', playerId: null });
  }
  return entries;
}

/** Heroes and foes, for games where one side goes and then the other. */
export const sideOf = (entry: TurnEntry): 'party' | 'foes' => (entry.characterId ? 'party' : 'foes');

export const MODES: Record<TurnMode, { label: string; help: string }> = {
  initiative: { label: 'Initiative', help: 'Everyone rolls once and then acts from high to low, round after round.' },
  spotlight: { label: 'Spotlight', help: 'No fixed order. Click whoever acts next.' },
  sides: { label: 'Sides', help: 'The heroes act in any order they like, then the foes, then a new round starts.' },
  free: { label: 'Free', help: 'Nobody keeps track of turns.' },
};

export const modeOf = (play: PlayRules): TurnMode => play.turns;
