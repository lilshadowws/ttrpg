import { Plus, Shuffle, Trash2, UserRound, WandSparkles } from 'lucide-react';
import { Suspense, use, useMemo, useState, type ReactNode } from 'react';
import { GiCrown } from 'react-icons/gi';
import { useNavigate } from 'react-router';
import { randomInt } from '@/core/random';
import { createSessionState, startLocalSession, type SessionState } from '@/core/session';
import type { CharactersState } from '@/core/session';
import { newId } from '@/core/ids';
import { useRuleset } from '@/core/game';
import { collection, useCollection, usePref } from '@/core/storage';
import type { Character } from '@/core/types/character';
import type { Adventure, GameMeta } from '@/rules/types';
import { putOnTable } from '@/features/board';
import type { Board } from '@/features/board/model/types';
import { Button, ColorField, cx, Dialog, Field, IconButton, Popover, Select, TextInput, toast } from '@/ui';
import { firstStep } from './adventure';
import { heroTools, readyCharacter, readyFor } from './heroes';
import { freeColor, SEAT_COLORS, tableName } from './lib';
import { Portrait } from './parts';

interface Seat {
  id: string;
  name: string;
  color: string;
  characterId: string;
}

const pick = randomInt;
/** Marks a hero from the adventure in the list of characters, where the others are ids from the library. */
const READY = 'ready:';

/** Everything needed to start: what to play, who runs the game, and who plays whom. */
export function NewTable({ game, open, adventure, board, onClose }: { game: GameMeta; open: boolean; adventure?: string; /** Id of an own board that lies on the table from the start. */ board?: string; onClose: () => void }) {
  return open ? (
    <Suspense fallback={null}>
      <Form game={game} first={adventure} board={board} onClose={onClose} />
    </Suspense>
  ) : null;
}

function Form({ game, first, board: boardId, onClose }: { game: GameMeta; first?: string; board?: string; onClose: () => void }) {
  const navigate = useNavigate();
  const ruleset = useRuleset(game.id);
  const adventures = ruleset.adventures ?? [];
  const [adventureId, setAdventureId] = useState(first ?? '');
  const adventure = adventures.find((one) => one.id === adventureId);
  const tools = use(heroTools());
  const heroes = useMemo(() => readyFor(tools, ruleset, adventure), [tools, ruleset, adventure]);
  const library = (useCollection<Character>('characters') ?? []).filter((character) => character.gameId === game.id);
  const board = (useCollection<Board>('boards') ?? []).find((one) => one.id === boardId);
  const [myName, setMyName] = usePref('player.name', '');
  const [name, setName] = useState(() => adventure?.name ?? tableName(pick));
  // A name that came by itself changes along with the adventure, a name somebody typed stays.
  const [named, setNamed] = useState(false);
  const [gmColor, setGmColor] = useState(SEAT_COLORS[7]!);
  const [busy, setBusy] = useState(false);
  const [seats, setSeats] = useState<Seat[]>(() => [
    { id: newId(8), name: '', color: SEAT_COLORS[0]!, characterId: '' },
    { id: newId(8), name: '', color: SEAT_COLORS[1]!, characterId: '' },
  ]);
  const choose = (next: Adventure | undefined) => {
    setAdventureId(next?.id ?? '');
    if (!named) setName(next?.name ?? tableName(pick));
    setSeats((all) => all.map((seat) => (seat.characterId.startsWith(READY) ? { ...seat, characterId: '' } : seat)));
  };
  const fill = () => {
    const taken = new Set(seats.map((seat) => seat.characterId));
    const free = heroes.map((hero) => READY + hero.id).filter((id) => !taken.has(id));
    setSeats(seats.map((seat) => (seat.characterId ? seat : { ...seat, characterId: free.shift() ?? '' })));
  };
  const change = (id: string, patch: Partial<Seat>) => setSeats((all) => all.map((seat) => (seat.id === id ? { ...seat, ...patch } : seat)));

  const start = async () => {
    setBusy(true);
    try {
      const people = await Promise.all(
        seats.map(async (seat, index) => {
          const ready = heroes.find((one) => READY + one.id === seat.characterId);
          const character = ready ? await readyCharacter(ruleset, ready, seat.color) : library.find((one) => one.id === seat.characterId);
          if (ready && character) await collection<Character>('characters').put(character);
          return { seat, character, name: seat.name.trim() || character?.playerName || `Player ${index + 1}` };
        }),
      );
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
          ...(adventure ? { gm: { extra: { adventure: firstStep(adventure) } } } : {}),
        },
      };
      await startLocalSession(ready);
      if (board) await putOnTable(board, { ruleset });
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
        {board && (
          <p className="rounded-card bg-raised px-4 py-3">
            <b>{board.name}</b> lies on the table when you begin, with the heroes at its start.
          </p>
        )}
        {adventures.length > 0 && (
          <div role="radiogroup" aria-label="What do you play?">
            <h3 className="font-semibold">What do you play?</h3>
            <div className="mt-2 grid gap-2 md:grid-cols-2">
              <Story chosen={!adventure} title="Your own story" onChoose={() => choose(undefined)}>
                You think of a place, people and trouble. The app helps with boards, foes and ideas.
              </Story>
              {adventures.map((one) => (
                <Story key={one.id} chosen={one.id === adventure?.id} title={one.name} note={`${one.players} players, about ${hours(one.minutes)}`} onChoose={() => choose(one)}>
                  {one.summary}
                </Story>
              ))}
            </div>
          </div>
        )}

        <Field label="Name of the table" hint="So you find it again next week.">
          <div className="flex gap-2">
            <TextInput
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setNamed(true);
              }}
              maxLength={60}
            />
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
          <p className="text-sm text-soft">Give each player a hero from your library or one that is ready to go. You can also do it later.</p>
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
                      ...heroes.map((one) => ({ value: READY + one.id, label: `${one.name}, ${one.pitch}`, disabled: taken.includes(READY + one.id), group: 'Ready heroes' })),
                      ...library.map((one) => ({
                        value: one.id,
                        label: one.headline ? `${one.name}, ${one.headline}` : one.name,
                        disabled: taken.includes(one.id),
                        ...(heroes.length ? { group: 'Your characters' } : {}),
                      })),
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
            {heroes.length > 0 && seats.some((seat) => !seat.characterId) && (
              <Button size="sm" icon={WandSparkles} onClick={fill}>
                Give everyone a ready hero
              </Button>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}

const hours = (minutes: number) => (minutes < 60 ? `${minutes} minutes` : `${Math.round(minutes / 30) / 2} hours`.replace('.5', '½'));

function Story({ chosen, title, note, onChoose, children }: { chosen: boolean; title: string; note?: string; onChoose: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={chosen}
      onClick={onChoose}
      className={cx('rounded-card p-4 text-left transition-colors', chosen ? 'bg-accent text-accent-ink' : 'bg-raised hover:bg-line')}
    >
      <span className="block font-display text-2xl">{title}</span>
      <span className={cx('mt-1 block text-sm', chosen ? 'opacity-90' : 'text-soft')}>{children}</span>
      {note && <span className={cx('mt-1 block text-sm', chosen ? 'opacity-90' : 'text-faint')}>{note}</span>}
    </button>
  );
}

function SeatColor({ color, onChange, icon }: { color: string; onChange: (color: string) => void; icon: ReactNode }) {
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
