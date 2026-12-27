import { BookOpen, Dices } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { requestRoll, requestFromSpec } from '@/core/dice';
import type { RollType } from '@/rules/types';
import { Button, Disclosure, LinkButton, Markdown, SearchInput } from '@/ui';
import { useTable } from './context';
import { PanelTitle } from './parts';

/** The rules people look up in the middle of a game, without leaving the table. */
export function RulesPanel() {
  const { ruleset } = useTable();
  const { play, conditions, guide, collectionDefs, collections } = ruleset;
  const [query, setQuery] = useState('');
  const words = useDeferredValue(query.trim().toLowerCase());
  const found = words.length < 2 ? [] : collectionDefs.flatMap((def) => (collections[def.id] ?? []).filter((one) => one.name.toLowerCase().includes(words)).map((one) => ({ def, one }))).slice(0, 25);
  const terms = words.length < 2 ? [] : guide.glossary.filter((entry) => entry.term.toLowerCase().includes(words));

  return (
    <div className="grid gap-4">
      <PanelTitle
        action={
          <LinkButton to="/compendium" size="sm" variant="ghost" icon={BookOpen}>
            All rules
          </LinkButton>
        }
      >
        Look it up
      </PanelTitle>
      <SearchInput value={query} onChange={setQuery} placeholder="Search spells, gear, words" />

      {words.length >= 2 ? (
        <div>
          {!found.length && !terms.length && <p className="py-4 text-center text-soft">Nothing is called that.</p>}
          {terms.map((entry) => (
            <Disclosure key={entry.term} title={entry.term} aside="Word" open={terms.length + found.length < 4}>
              <p>{entry.meaning}</p>
            </Disclosure>
          ))}
          {found.map(({ def, one }) => (
            <Disclosure key={`${def.id}/${one.id}`} title={one.name} aside={def.singular} open={found.length === 1}>
              <Markdown small>{one.text ?? one.summary}</Markdown>
            </Disclosure>
          ))}
        </div>
      ) : (
        <>
          <section>
            <h3 className="font-display text-xl">Turns</h3>
            <p className="mt-1 text-soft">{play.turnHelp}</p>
          </section>
          {play.actions.length > 0 && (
            <section>
              <h3 className="font-display text-xl">What you can do</h3>
              {play.actions.map((action) => (
                <Disclosure key={action.id} title={action.name}>
                  <Markdown small>{action.text || action.summary}</Markdown>
                </Disclosure>
              ))}
            </section>
          )}
          {ruleset.rollTypes.length > 0 && <Rolls types={ruleset.rollTypes} />}
          {play.difficulties.length > 0 && (
            <section>
              <h3 className="font-display text-xl">How hard is it?</h3>
              <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
                {play.difficulties.map((one) => (
                  <div key={one.label} className="contents">
                    <dt className="text-soft">{one.label}</dt>
                    <dd className="nums text-right font-semibold">{one.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {play.grid.ranges.length > 0 && (
            <section>
              <h3 className="font-display text-xl">Distances</h3>
              {play.grid.ranges.map((range) => (
                <Disclosure key={range.id} title={range.label} aside={`${Math.max(1, Math.round(range.feet / play.grid.feetPerSquare))} squares`}>
                  <p>{range.help}</p>
                </Disclosure>
              ))}
            </section>
          )}
          {conditions.length > 0 && (
            <section>
              <h3 className="font-display text-xl">Conditions</h3>
              {conditions.map((condition) => (
                <Disclosure
                  key={condition.id}
                  title={
                    <span className="flex items-center gap-2">
                      <span className="size-3 rounded-full" style={{ background: condition.color }} />
                      {condition.name}
                    </span>
                  }
                >
                  <Markdown small>{condition.text || condition.summary}</Markdown>
                </Disclosure>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Rolls({ types }: { types: RollType[] }) {
  const { ruleset } = useTable();
  return (
    <section>
      <h3 className="font-display text-xl">Rolls</h3>
      {types.map((type) => (
        <Disclosure key={type.id} title={type.label} aside={type.group}>
          <p className="text-soft">{type.help}</p>
          <Button
            size="sm"
            className="mt-2"
            icon={Dices}
            onClick={() =>
              void requestRoll(
                requestFromSpec({ label: type.label, gameId: ruleset.meta.id, rollType: type.id, dice: type.dice, modifier: 0, notation: type.dice.map((group) => `${group.count}d${group.sides}`).join('+') }),
              )
            }
          >
            Roll it
          </Button>
        </Disclosure>
      ))}
    </section>
  );
}
