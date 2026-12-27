import { Plus, Shuffle, Trash2, UserRound } from 'lucide-react';
import { useState } from 'react';
import { GiCrown } from 'react-icons/gi';
import { useNavigate } from 'react-router';
import { randomInt } from '@/core/random';
import { createSessionState, startLocalSession, type SessionState } from '@/core/session';
import type { CharactersState } from '@/core/session';
import { newId } from '@/core/ids';
import { useCollection, usePref } from '@/core/storage';
import type { Character } from '@/core/types/character';
import { loadRuleset } from '@/rules';
import type { GameMeta } from '@/rules/types';
import { Button, ColorField, cx, Dialog, Field, IconButton, Popover, Select, TextInput, toast } from '@/ui';
import { freeColor, SEAT_COLORS, tableName } from './lib';
import { Portrait } from './parts';

interface Seat {
  id: string;
  name: string;
  color: string;
  characterId: string;
}

const pick = randomInt;

/** Everything needed to start: a name, who runs the game, and who plays whom. */
export function NewTable({ game, open, onClose }: { game: GameMeta; open: boolean; onClose: () => void }) {
  return open ? <Form game={game} onClose={onClose} /> : null;
}

function Form({ game, onClose }: { game: GameMeta; onClose: () => void }) {
  const navigate = useNavigate();
  const library = (useCollection<Character>('characters') ?? []).filter((character) => character.gameId === game.id);
  const [myName, setMyName] = usePref('player.name', '');
  const [name, setName] = useState(() => tableName(pick));
  const [gmColor, setGmColor] = useState(SEAT_COLORS[7]!);
  const [busy, setBusy] = useState(false);
  const [seats, setSeats] = useState<Seat[]>(() => [
    { id: newId(8), name: '', color: SEAT_COLORS[0]!, characterId: '' },
    { id: newId(8), name: '', color: SEAT_COLORS[1]!, characterId: '' },
  ]);
  const change = (id: string, patch: Partial<Seat>) => setSeats((all) => all.map((seat) => (seat.id === id ? { ...seat, ...patch } : seat)));

  const start = async () => {
    setBusy(true);
    try {
      const ruleset = await loadRuleset(game.id);
      const people = seats.map((seat, index) => {
        const character = library.find((one) => one.id === seat.characterId);
        return { seat, character, name: seat.name.trim() || character?.playerName || character?.name || `Player ${index + 1}` };
      });
      const state = createSessionState({
        gameId: game.id,
        name: name.trim() || tableName(pick),
        gm: { name: myName.trim() || game.gameMasterTitle, color: gmColor },
        players: people.map(({ seat, name, character }) => ({ id: seat.id, name, color: seat.color, characterIds: character ? [character.id] : [] })),
      });
      const characters: CharactersState = {};
      for (const { seat, character } of people) if (character) characters[character.id] = { ownerId: seat.id, character };
      const ready: SessionState = {
        ...state,
        phase: 'playing',
        slices: {
          ...state.slices,
          characters,
          turns: { mode: ruleset.play.turns, running: false, round: 0, order: [], activeId: null },
          counters: { values: Object.fromEntries(ruleset.play.tableResources.map((one) => [one.id, one.start])), clocks: {} },
        },
      };
      await startLocalSession(ready);
      void navigate(`/play/${ready.id}`);
    } catch (error) {
      setBusy(false);
      toast({ text: error instanceof Error ? error.message : 'The table could not be set up.', tone: 'bad' });
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title="Set up a table"
      description="Everyone here can play on this one device and pass it around. You can invite people online once the table is open."
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void start()} disabled={busy}>
            {busy ? 'Setting up' : 'Open the table'}
          </Button>
        </>
      }
    >
      <div className="grid gap-7">
        <Field label="Name of the table" hint="So you find it again next week.">
          <div className="flex gap-2">
            <TextInput value={name} onChange={(event) => setName(event.target.value)} maxLength={60} />
            <IconButton icon={Shuffle} label="Another name" variant="secondary" onClick={() => setName(tableName(pick))} />
          </div>
        </Field>

        <div>
          <h3 className="font-semibold">Who runs the game</h3>
          <div className="mt-2 flex items-center gap-3 rounded-card bg-raised p-3">
            <SeatColor color={gmColor} onChange={setGmColor} icon={<GiCrown size={22} />} />
            <TextInput aria-label={`Name of the ${game.gameMasterTitle}`} placeholder="Your name" value={myName} onChange={(event) => setMyName(event.target.value)} maxLength={40} />
            <p className="w-88 shrink-0 text-sm text-soft max-md:hidden">
              The {game.gameMasterTitle} tells the story, plays everyone the heroes meet, and sees everything on the board.
            </p>
          </div>
        </div>

        <div>
          <h3 className="font-semibold">Who plays</h3>
          <ul className="mt-2 grid gap-2">
            {seats.map((seat, index) => {
              const character = library.find((one) => one.id === seat.characterId);
              const taken = seats.filter((other) => other.id !== seat.id).map((other) => other.characterId);
              return (
                <li key={seat.id} className="flex items-center gap-3 rounded-card bg-raised p-3">
                  <SeatColor color={seat.color} onChange={(color) => change(seat.id, { color })} icon={character ? <Portrait character={character} size={40} /> : <UserRound size={20} />} />
                  <TextInput
                    aria-label={`Name of player ${index + 1}`}
                    placeholder={`Player ${index + 1}`}
                    value={seat.name}
                    onChange={(event) => change(seat.id, { name: event.target.value })}
                    maxLength={40}
                  />
                  <Select
                    aria-label={`Character of player ${index + 1}`}
                    className="!w-88 shrink-0 max-md:!w-40"
                    value={seat.characterId}
                    onChange={(characterId) => change(seat.id, { characterId })}
                    options={[
                      { value: '', label: 'Choose a character later' },
                      ...library.map((one) => ({ value: one.id, label: one.headline ? `${one.name}, ${one.headline}` : one.name, disabled: taken.includes(one.id) })),
                    ]}
                  />
                  <IconButton icon={Trash2} label="Remove this player" onClick={() => setSeats((all) => all.filter((other) => other.id !== seat.id))} disabled={seats.length < 2} />
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <Button
              size="sm"
              icon={Plus}
              disabled={seats.length >= 10}
              onClick={() => setSeats((all) => [...all, { id: newId(8), name: '', color: freeColor(all.map((seat) => seat.color)), characterId: '' }])}
            >
              Add a player
            </Button>
            {!library.length && <p className="text-sm text-faint">You have no {game.name} characters yet. You can make them later and bring them to the table.</p>}
          </div>
        </div>
      </div>
    </Dialog>
  );
}

function SeatColor({ color, onChange, icon }: { color: string; onChange: (color: string) => void; icon: React.ReactNode }) {
  return (
    <Popover
      label="Colour"
      trigger={(props) => (
        <button type="button" {...props} aria-label="Change the colour" data-tip="Change the colour" className={cx('grid size-11 shrink-0 place-items-center rounded-full text-white')} style={{ background: color }}>
          {icon}
        </button>
      )}
    >
      <ColorField label="Colour" value={color} onChange={onChange} swatches={SEAT_COLORS} className="w-60" />
    </Popover>
  );
}
