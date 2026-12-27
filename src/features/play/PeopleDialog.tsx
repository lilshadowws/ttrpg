import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { createParticipant, dispatch, useSession, type Participant } from '@/core/session';
import { Badge, Button, ColorField, confirm, Dialog, IconButton, Popover, TextInput } from '@/ui';
import { useTable } from './context';
import { charactersOf, freeColor, peopleOf, SEAT_COLORS } from './lib';

/** Who sits at the table. The game master adds and removes people, everyone can change their own name and colour. */
export function PeopleDialog({ onClose }: { onClose: () => void }) {
  const { isGm } = useTable();
  const session = useSession()!;
  const people = peopleOf(session);
  const add = () => {
    const number = people.filter((person) => person.role === 'player').length + 1;
    const participant = createParticipant({ name: `Player ${number}`, role: 'player', color: freeColor(people.map((person) => person.color)) });
    void dispatch({ type: 'session/addParticipant', payload: { participant } });
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title="Who is at the table"
      description="These people share this device. People who join online show up here by themselves."
      actions={
        isGm && (
          <Button icon={Plus} onClick={add} disabled={people.length >= 12}>
            Add a player
          </Button>
        )
      }
    >
      <ul className="grid gap-2">
        {people.map((person) => (
          <PersonRow key={person.id} person={person} />
        ))}
      </ul>
    </Dialog>
  );
}

function PersonRow({ person }: { person: Participant }) {
  const { isGm, viewer, ruleset } = useTable();
  const session = useSession()!;
  const [name, setName] = useState(person.name);
  const editable = isGm || person.id === viewer.id;
  const patch = (change: Partial<Pick<Participant, 'name' | 'color'>>) => void dispatch({ type: 'session/updateParticipant', payload: { id: person.id, patch: change } });
  const heroes = charactersOf(session, person.id);
  const remove = async () => {
    const sure = await confirm({
      title: `Remove ${person.name}?`,
      body: heroes.length ? `${heroes.map((one) => one.name).join(' and ')} stays at the table and can be given to someone else.` : 'They can come back at any time.',
      action: 'Remove from the table',
      danger: true,
    });
    if (sure) void dispatch({ type: 'session/removeParticipant', payload: { id: person.id } });
  };
  return (
    <li className="flex items-center gap-3 rounded-card bg-raised p-3">
      <Popover
        label="Colour"
        trigger={(props) => <button type="button" {...props} disabled={!editable} aria-label={`Colour of ${person.name}`} data-tip="Change the colour" className="size-9 shrink-0 rounded-full" style={{ background: person.color }} />}
      >
        <ColorField label="Colour" value={person.color} onChange={(color) => patch({ color })} swatches={SEAT_COLORS} className="w-60" />
      </Popover>
      <TextInput
        aria-label="Name"
        value={name}
        disabled={!editable}
        onChange={(event) => setName(event.target.value)}
        onBlur={() => (name.trim() ? name.trim() !== person.name && patch({ name: name.trim() }) : setName(person.name))}
        maxLength={40}
      />
      <span className="w-44 shrink-0 truncate text-sm text-soft">{heroes.map((one) => one.name).join(', ')}</span>
      <Badge tone={person.role === 'gm' ? 'second' : 'neutral'}>{person.role === 'gm' ? ruleset.meta.gameMasterTitle : person.via === 'remote' ? 'Online' : 'This device'}</Badge>
      {isGm && person.role !== 'gm' && <IconButton icon={Trash2} label={`Remove ${person.name}`} onClick={() => void remove()} />}
    </li>
  );
}
