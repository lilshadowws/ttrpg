import { BedDouble, MoreHorizontal, Plus, UserPlus, Wifi, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { dispatch, useSession, type Participant } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import type { Character } from '@/core/types/character';
import { PickCharacter } from '@/features/online';
import { Button, Card, confirm, cx, Dialog, EmptyState, Menu, type MenuItem } from '@/ui';
import { personOf, useTable } from './context';
import { charactersOf, mayEdit, peopleOf } from './lib';
import { ConditionTags, PanelTitle, Portrait, VitalMeter } from './parts';
import type { Rest } from './rest';
import { RestDialog } from './RestDialog';

/** The heroes at the table with what everyone needs to see: how they are doing. */
export function PartyPanel() {
  const { isGm, ruleset } = useTable();
  const session = useSession()!;
  const [adding, setAdding] = useState<{ ownerId: string | null } | null>(null);
  const [resting, setResting] = useState<Rest | null>(null);
  const people = peopleOf(session);
  const free = charactersOf(session, null);
  const anyone = Object.keys(sliceOf(session, 'characters')).length > 0;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <PanelTitle
        action={
          isGm && (
            <span className="flex gap-1">
              {anyone && ruleset.play.rests.length > 0 && <Menu label="Rest" icon={BedDouble} size="sm" items={ruleset.play.rests.map((rest) => ({ label: rest.label, hint: rest.help, onSelect: () => setResting(rest) }))} />}
              <Button size="sm" icon={UserPlus} onClick={() => setAdding({ ownerId: null })}>
                Add
              </Button>
            </span>
          )
        }
      >
        The party
      </PanelTitle>

      {people.map((person) => {
        const heroes = charactersOf(session, person.id);
        if (person.role === 'gm' && !heroes.length) return null;
        return (
          <section key={person.id} className="grid grid-cols-[minmax(0,1fr)] gap-2">
            <PersonLine person={person} />
            {heroes.map((character) => (
              <HeroCard key={character.id} character={character} />
            ))}
            {!heroes.length && <NoHero person={person} onAdd={() => setAdding({ ownerId: person.id })} />}
          </section>
        );
      })}
      {free.length > 0 && (
        <section className="grid grid-cols-[minmax(0,1fr)] gap-2">
          <h3 className="text-sm font-semibold text-soft">Nobody plays them yet</h3>
          {free.map((character) => (
            <HeroCard key={character.id} character={character} />
          ))}
        </section>
      )}
      {people.length < 2 && !anyone && (
        <EmptyState title="Only you so far" className="!py-8">
          Add heroes from your library, or invite people from the menu at the top.
        </EmptyState>
      )}
      {adding && <AddCharacter ownerId={adding.ownerId} onClose={() => setAdding(null)} />}
      {resting && <RestDialog rest={resting} onClose={() => setResting(null)} />}
    </div>
  );
}

function PersonLine({ person }: { person: Participant }) {
  const away = person.via === 'remote' && !person.online;
  return (
    <h3 className="flex items-center gap-2 text-sm font-semibold text-soft">
      <span className="size-3 rounded-full" style={{ background: person.color }} />
      {person.name}
      {person.via === 'remote' && (away ? <WifiOff size={14} aria-label="Away" /> : <Wifi size={14} aria-label="Online" />)}
      {away && <span className="font-normal text-faint">away</span>}
    </h3>
  );
}

function NoHero({ person, onAdd }: { person: Participant; onAdd: () => void }) {
  const { isGm, viewer } = useTable();
  if (!isGm && viewer.id !== person.id) return <p className="text-sm text-faint">Has no character yet.</p>;
  return (
    <button type="button" onClick={onAdd} className="flex min-h-14 items-center justify-center gap-2 rounded-card border-2 border-dashed border-line text-soft hover:border-line-strong hover:text-ink">
      <Plus size={17} /> Choose a character
    </button>
  );
}

function HeroCard({ character }: { character: Character }) {
  const { ruleset, viewer, isGm, openCharacter } = useTable();
  const session = useSession()!;
  const sheet = ruleset.derive(character.choices);
  const vitals = sheet.vitals.filter((vital) => vital.max > 0).slice(0, 6);
  const editable = mayEdit(session, viewer, character.id);
  const ownerId = sliceOf(session, 'characters')[character.id]?.ownerId ?? null;
  const setVital = (id: string, value: number) => void dispatch({ type: 'characters/sheet', payload: { id: character.id, patch: { vitals: { [id]: value } } } });
  const dismiss = async () => {
    if (await confirm({ title: `Take ${character.name} off the table?`, body: 'The character stays in the library, with everything that changed while playing.', action: 'Take off the table' })) {
      void dispatch({ type: 'characters/remove', payload: { id: character.id } });
    }
  };
  const items: MenuItem[] = [
    { label: 'Open the sheet', onSelect: () => openCharacter(character.id) },
    ...(isGm
      ? [
          'line' as const,
          ...peopleOf(session).map((person) => ({
            label: person.id === ownerId ? `${person.name} plays this` : `Give to ${person.name}`,
            checked: person.id === ownerId,
            onSelect: () => void dispatch({ type: 'characters/assign', payload: { id: character.id, ownerId: person.id === ownerId ? null : person.id } }),
          })),
          'line' as const,
          { label: 'Take off the table', danger: true, onSelect: () => void dismiss() },
        ]
      : []),
  ];
  return (
    <Card className="p-3.5">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => openCharacter(character.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <Portrait character={character} size={46} />
          <span className="min-w-0">
            <span className="block truncate font-display text-xl">{character.name}</span>
            <span className="block truncate text-sm text-soft">{sheet.headline}</span>
          </span>
        </button>
        {(isGm || editable) && <Menu label={`More for ${character.name}`} icon={MoreHorizontal} size="sm" items={items} />}
      </div>
      <div className={cx('mt-3 grid gap-x-4 gap-y-2.5', vitals.length > 1 && 'grid-cols-2')}>
        {vitals.map((vital) => (
          <VitalMeter key={vital.id} compact vital={vital} values={character.sheet.vitals} onChange={editable ? (value) => setVital(vital.id, value) : undefined} />
        ))}
      </div>
      {character.sheet.conditions.length > 0 && (
        <div className="mt-3">
          <ConditionTags
            character={character}
            conditions={ruleset.conditions}
            onRemove={editable ? (id) => void dispatch({ type: 'characters/sheet', payload: { id: character.id, patch: { conditions: character.sheet.conditions.filter((one) => one.id !== id) } } }) : undefined}
          />
        </div>
      )}
    </Card>
  );
}

/** Brings characters to the table: from this device, ready made, or new ones. */
export function AddCharacter({ ownerId, onClose }: { ownerId: string | null; onClose: () => void }) {
  const owner = personOf(useSession()!, ownerId);
  return (
    <Dialog open size="lg" onClose={onClose} title={owner ? `Who does ${owner.name} play?` : 'Bring a character'}>
      <PickCharacter forId={ownerId} onPick={onClose} />
    </Dialog>
  );
}
