import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { requestSpec } from '@/core/dice';
import { useRuleset } from '@/core/game';
import { dispatch, useSlice } from '@/core/session';
import type { Character, CharacterSheetState } from '@/core/types/character';
import { Portrait } from '@/features/play/parts';
import type { Choices, RollSpec } from '@/rules/types';
import { Tabs } from '@/ui';
import { HitButton } from './sheet/Hit';
import { Attacks, Block, Conditions, EdgeSwitch, Features, Notes, Powers, Proficiencies, Skills, Stats, skillGroups, Story, Things, Traits, Vitals } from './sheet/parts';
import { type Edge, SheetContext, type SheetTools } from './sheet/state';

export interface SessionSheetProps {
  /** A character of the open table. */
  characterId: string;
  /** False for the heroes of others: everything can be read, nothing changed or rolled. */
  editable: boolean;
  /** Stands beside the name, for example a menu for resting. */
  actions?: ReactNode;
  className?: string;
}

/** The sheet for the side of the table, 360 px and wider. All it changes goes to everybody at the table. */
export function SessionSheet({ characterId, ...rest }: SessionSheetProps) {
  const character = useSlice('characters')?.[characterId]?.character;
  return character ? <Open key={characterId} character={character} {...rest} /> : null;
}

type Section = 'now' | 'powers' | 'things' | 'story';

function Open({ character, editable, actions, className }: { character: Character } & Omit<SessionSheetProps, 'characterId'>) {
  const ruleset = useRuleset(character.gameId);
  const [edge, setEdge] = useState<Edge>('0');
  const [section, setSection] = useState<Section>('now');
  const sheet = useMemo(() => ruleset.derive(character.choices), [ruleset, character.choices]);
  const { id, name } = character;
  const patch = useCallback((change: Partial<CharacterSheetState>) => void dispatch({ type: 'characters/sheet', payload: { id, patch: change } }), [id]);
  const rechoose = useCallback((choices: Choices) => void dispatch({ type: 'characters/patch', payload: { id, patch: { choices } } }), [id]);
  // The table applies what a roll does to the one who rolled, so nothing happens here.
  const roll = useCallback(
    (spec: RollSpec) => {
      const harm = spec.rollType === 'damage';
      if (!harm) setEdge('0');
      return requestSpec(spec, { actorId: id, actorName: name, ...(edge !== '0' && !harm ? { advantage: Number(edge) } : {}) });
    },
    [id, name, edge],
  );
  const tools = useMemo<SheetTools>(() => ({ character, ruleset, sheet, editable, patch, rechoose, roll, edge, setEdge }), [character, ruleset, sheet, editable, patch, rechoose, roll, edge]);
  const things = sheet.inventory.length + character.sheet.inventory.length;

  return (
    <SheetContext value={tools}>
      <article className={`paper plaque grid grid-cols-[minmax(0,1fr)] content-start gap-5 bg-panel p-4.5 shadow-card ${className ?? ''}`}>
        <header className="flex items-center gap-3.5">
          <Portrait character={character} size={64} />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-3xl leading-none text-balance">{name}</h2>
            <p className="mt-0.5 text-sm text-soft">{sheet.headline}</p>
          </div>
          {actions}
        </header>
        <Tabs
          compact
          label="Parts of the sheet"
          value={section}
          onChange={setSection}
          tabs={[
            { value: 'now' as const, label: 'Now' },
            ...(sheet.powers.length || sheet.features.length ? [{ value: 'powers' as const, label: 'Powers' }] : []),
            { value: 'things' as const, label: 'Things', ...(things ? { count: things } : {}) },
            { value: 'story' as const, label: editable ? 'Notes' : 'Story' },
          ]}
        />
        {section === 'now' && (
          <>
            <Vitals />
            <Conditions />
            {editable && <HitButton />}
            <Block title="Roll" aside={<EdgeSwitch />}>
              <Traits className="!gap-2" />
            </Block>
            {sheet.attacks.length > 0 && (
              <Block title="Attacks">
                <Attacks />
              </Block>
            )}
            <Stats />
            {skillGroups(sheet).map(({ title, help, group }) => (
              <Block key={title} title={title} help={help}>
                <Skills group={group} />
              </Block>
            ))}
          </>
        )}
        {section === 'powers' && (
          <>
            <Powers />
            {sheet.features.length > 0 && (
              <Block title="What you can do">
                <Features />
              </Block>
            )}
          </>
        )}
        {section === 'things' && <Things />}
        {section === 'story' && (
          <>
            <Notes rows={9} />
            <Story />
            <Proficiencies />
          </>
        )}
      </article>
    </SheetContext>
  );
}
