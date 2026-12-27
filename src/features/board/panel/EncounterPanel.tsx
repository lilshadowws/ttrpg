import { Eye, EyeOff, LibraryBig, MapPlus, MoreHorizontal, PencilLine, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { GiTreasureMap } from 'react-icons/gi';
import { useRuleset } from '@/core/game';
import { dispatch, useIsGm, useSession } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { collection } from '@/core/storage';
import type { Ruleset } from '@/rules/types';
import { Button, Chip, confirm, Dialog, EmptyState, Field, IconButton, Menu, Notice, Segmented, TextInput, toast, type MenuItem } from '@/ui';
import { openBoardPicker } from '../library/picker';
import { boardOfScene } from '../library/table';
import { saveThumbnail } from '../library/thumbs';
import type { Board, EncounterState, Scene } from '../model/types';
import { undoable } from '../play/combat';
import { sceneFor } from '../play/now';
import { setBoardUi, useBoardUi } from '../play/ui';
import { AddCreatures } from './AddCreatures';
import { Figures } from './Figures';
import { PlacePart } from './PlacePart';
import { Strength } from './Strength';

/** The game master's hand on the board: scenes, figures, creatures to add, light and weather, table rules. */
export default function EncounterPanel() {
  const session = useSession();
  const isGm = useIsGm();
  if (!session || !isGm) return null;
  return <Open gameId={session.gameId} />;
}

function Open({ gameId }: { gameId: string }) {
  const ruleset = useRuleset(gameId);
  const session = useSession()!;
  const encounter = sliceOf(session, 'encounter');
  const sceneId = useBoardUi((ui) => ui.sceneId);
  const part = useBoardUi((ui) => ui.panel);
  const scene = sceneFor(encounter, { id: '', role: 'gm' }, sceneId);
  if (!scene) return <NoBoard encounter={encounter} />;
  return (
    <div className="grid gap-4">
      <SceneBar encounter={encounter} scene={scene} />
      <Segmented
        full
        size="sm"
        label="Part of the board"
        value={part}
        onChange={(panel) => setBoardUi({ panel })}
        options={[
          { value: 'figures', label: 'Figures' },
          { value: 'add', label: 'Add creatures' },
          { value: 'place', label: 'Place' },
        ]}
      />
      {part !== 'place' && <Strength ruleset={ruleset} session={session} scene={scene} />}
      <Part part={part} ruleset={ruleset} scene={scene} encounter={encounter} />
    </div>
  );
}

function Part({ part, ruleset, scene, encounter }: { part: 'figures' | 'add' | 'place'; ruleset: Ruleset; scene: Scene; encounter: EncounterState }) {
  if (part === 'add') return <AddCreatures key={scene.id} ruleset={ruleset} scene={scene} />;
  if (part === 'place') return <PlacePart scene={scene} encounter={encounter} ruleset={ruleset} />;
  return <Figures ruleset={ruleset} scene={scene} />;
}

function NoBoard({ encounter }: { encounter: EncounterState }) {
  const waiting = Object.values(encounter.scenes).sort((a, b) => b.addedAt - a.addedAt);
  return (
    <div className="grid gap-5">
      <EmptyState
        icon={GiTreasureMap}
        title="No board yet"
        className="!py-10"
        action={
          <Button variant="primary" icon={MapPlus} onClick={() => openBoardPicker()}>
            Choose a board
          </Button>
        }
      >
        Take a ready place, one of your own boards or a picture of a map.
      </EmptyState>
      {waiting.length > 0 && (
        <section>
          <h3 className="font-semibold">Put away for later</h3>
          <ul className="mt-2 grid gap-1.5">
            {waiting.map((scene) => (
              <li key={scene.id}>
                <Button full className="justify-start" onClick={() => setBoardUi({ sceneId: scene.id })}>
                  {scene.name}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ scenes */

const show = (id: string) => {
  setBoardUi({ sceneId: null });
  void dispatch({ type: 'encounter/showScene', payload: { id } });
};

const putAway = (id: string) => {
  setBoardUi({ sceneId: id });
  void dispatch({ type: 'encounter/showScene', payload: { id: null } });
};

function SceneBar({ encounter, scene }: { encounter: EncounterState; scene: Scene }) {
  const [naming, setNaming] = useState(false);
  const shown = scene.id === encounter.activeId;
  const scenes = Object.values(encounter.scenes).sort((a, b) => a.addedAt - b.addedAt);

  const keep = async () => {
    const board = boardOfScene(scene);
    const thumbnail = await saveThumbnail(board).catch(() => undefined);
    await collection<Board & { thumbnail?: string }>('boards').put({ ...board, ...(thumbnail ? { thumbnail } : {}) });
    toast(`${board.name} is among your boards now, with its creatures.`);
  };
  const remove = async () => {
    const people = Object.values(scene.tokens).filter((token) => token.kind === 'creature').length;
    const sure = await confirm({
      title: `Take ${scene.name} off the table?`,
      body: people
        ? `The board goes away with the ${people === 1 ? 'creature' : `${people} creatures`} on it. Heroes and their sheets stay at the table.`
        : 'The board goes away. Heroes and their sheets stay at the table.',
      action: 'Take it off',
      danger: true,
    });
    if (!sure) return;
    setBoardUi({ sceneId: null });
    const answer = await dispatch({ type: 'encounter/removeScene', payload: { id: scene.id } });
    if (answer.ok) undoable(`${scene.name} is off the table`);
  };

  const items: MenuItem[] = [
    { label: 'Rename', icon: PencilLine, onSelect: () => setNaming(true) },
    { label: 'Keep among my boards', hint: 'As it is now, with its creatures', icon: LibraryBig, onSelect: () => void keep() },
    ...(shown ? [{ label: 'Hide it from the players', hint: 'They see the bare table until you show a board', icon: EyeOff, onSelect: () => putAway(scene.id) }] : []),
    { label: 'Take it off the table', icon: Trash2, danger: true, onSelect: () => void remove() },
  ];

  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-1">
        <h3 className="min-w-0 flex-1 truncate font-display text-2xl" title={scene.name}>
          {scene.name}
        </h3>
        <IconButton icon={MapPlus} size="sm" label="Another board" data-tip="Another board, for now or for later" onClick={() => openBoardPicker()} />
        <Menu label="This board" icon={MoreHorizontal} size="sm" items={items} />
      </div>
      {scenes.length > 1 && (
        <div role="group" aria-label="Boards at this table" className="flex flex-wrap gap-1.5">
          {scenes.map((one) => (
            <Chip key={one.id} selected={one.id === scene.id} onClick={() => setBoardUi({ sceneId: one.id === encounter.activeId ? null : one.id, selected: [], targets: [] })}>
              {one.id === encounter.activeId && <Eye size={15} aria-label="The players see it" />}
              <span className="max-w-40 truncate">{one.name}</span>
            </Chip>
          ))}
        </div>
      )}
      {!shown && (
        <Notice tone="info">
          <span className="block">Only you see this board{encounter.activeId ? `. The players are at ${encounter.scenes[encounter.activeId]?.name ?? 'another one'}` : ''}.</span>
          <Button size="sm" variant="primary" icon={Eye} className="mt-2" onClick={() => show(scene.id)}>
            Take everyone there
          </Button>
        </Notice>
      )}
      {naming && <Rename scene={scene} onClose={() => setNaming(false)} />}
    </div>
  );
}

function Rename({ scene, onClose }: { scene: Scene; onClose: () => void }) {
  const [name, setName] = useState(scene.name);
  const save = () => {
    if (name.trim()) void dispatch({ type: 'encounter/renameScene', payload: { id: scene.id, name: name.trim() } });
    onClose();
  };
  return (
    <Dialog
      open
      size="sm"
      onClose={onClose}
      title="Name of the place"
      actions={
        <Button variant="primary" onClick={save} disabled={!name.trim()}>
          Save
        </Button>
      }
    >
      <Field label="Name">
        <TextInput value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && save()} />
      </Field>
    </Dialog>
  );
}
