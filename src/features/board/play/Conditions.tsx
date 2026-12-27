import { useState } from 'react';
import { dispatch, together } from '@/core/session';
import type { Ruleset } from '@/rules/types';
import { Chip, Dialog, Markdown, Segmented } from '@/ui';
import { conditionsOf } from '../encounter/people';
import type { Id, Token, Until } from '../model/types';
import { useBoard } from './now';
import { listWords } from './words';

type Lasts = 'manual' | 'end' | 'start' | 'minute';

const until = (lasts: Lasts, tokenId: Id): Until | undefined => {
  if (lasts === 'manual') return undefined;
  return { kind: 'turn', tokenId, edge: lasts === 'start' ? 'start' : 'end', rounds: lasts === 'minute' ? 10 : 1 };
};

/** Every condition of the game as a switch, for one figure or for many, with what it means and when it ends. */
export function ConditionDialog({ ids, ruleset, onClose }: { ids: readonly Id[]; ruleset: Ruleset; onClose: () => void }) {
  const at = useBoard();
  const [lasts, setLasts] = useState<Lasts>('manual');
  const [reading, setReading] = useState<string | null>(null);
  const tokens = ids.map((id) => at?.scene.tokens[id]).filter((token): token is Token => token !== undefined);
  if (!at || !tokens.length) return null;
  const has = (token: Token, id: string) => conditionsOf(at.session, token).some((one) => one.id === id);
  const shown = ruleset.conditions.find((one) => one.id === reading);
  return (
    <Dialog open onClose={onClose} title="Conditions" description={listWords(tokens.slice(0, 6).map((token) => token.name)) + (tokens.length > 6 ? ` and ${tokens.length - 6} more` : '')}>
      <div className="grid gap-5">
        <Segmented
          size="sm"
          label="How long it lasts"
          value={lasts}
          onChange={setLasts}
          options={[
            { value: 'manual', label: 'Until I end it' },
            { value: 'start', label: 'Until its next turn' },
            { value: 'end', label: 'Until the end of its next turn' },
            { value: 'minute', label: '10 rounds' },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          {ruleset.conditions.map((condition) => {
            const on = tokens.every((token) => has(token, condition.id));
            return (
              <Chip
                key={condition.id}
                selected={on}
                style={on ? undefined : { boxShadow: `inset 0 0 0 1.5px ${condition.color}` }}
                onMouseEnter={() => setReading(condition.id)}
                onFocus={() => setReading(condition.id)}
                onClick={() =>
                  void together(async () => {
                    for (const token of tokens) {
                      if (has(token, condition.id) !== on) continue;
                      const end = until(lasts, token.id);
                      await dispatch({ type: 'encounter/condition', payload: { id: token.id, on: !on, condition: { id: condition.id, name: condition.name, ...(end ? { until: end } : {}) } } });
                    }
                  })
                }
              >
                {condition.name}
              </Chip>
            );
          })}
        </div>
        {/* Always as tall, or the dialog would move while somebody aims at a condition. */}
        <div className="h-52 overflow-y-auto rounded-card bg-raised p-4">
          {shown ? (
            <>
              <h3 className="font-semibold">{shown.name}</h3>
              <Markdown small>{shown.text || shown.summary}</Markdown>
            </>
          ) : (
            <p className="text-soft">Point at a condition to read what it does.</p>
          )}
        </div>
      </div>
    </Dialog>
  );
}
