import { Check, Dices, LibraryBig, MapPin, MapPlus, MoreHorizontal, NotebookPen, Play, ScrollText, Swords, X } from 'lucide-react';
import { useState } from 'react';
import { requestSpec } from '@/core/dice';
import { newId } from '@/core/ids';
import { dispatch, useSession } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import type { Character } from '@/core/types/character';
import { openBoardPicker, useHasBoard } from '@/features/board';
import type { Adventure, Scene } from '@/rules/types';
import { Badge, Button, confirm, Dialog, Disclosure, Markdown, Menu, toast, type MenuItem } from '@/ui';
import { adventureOf, foeCount, goToScene, heroCount, placeFoes, SCENE_KIND, setTheScene, startAdventure, stopAdventure, useRunning, type Running } from './adventure';
import { useTable } from './context';
import { addToNotes } from './journal';
import { Notes } from './Notes';
import { rollFor } from './rolls';

/** The story as the game master sees it: the scene of a ready adventure when there is one, and their own notes. */
export function Story() {
  const { ruleset } = useTable();
  const running = useRunning();
  const adventure = adventureOf(ruleset, running);
  return (
    <div className="grid gap-6">
      {running && adventure ? <Chapter key={running.scene} adventure={adventure} running={running} /> : <Shelf adventures={ruleset.adventures ?? []} />}
      <Notes />
    </div>
  );
}

function Shelf({ adventures }: { adventures: readonly Adventure[] }) {
  const [open, setOpen] = useState<Adventure | null>(null);
  if (!adventures.length) return null;
  return (
    <section>
      <h3 className="font-display text-xl">Ready adventures</h3>
      <ul className="mt-2 grid gap-1.5">
        {adventures.map((adventure) => (
          <li key={adventure.id}>
            <button type="button" onClick={() => setOpen(adventure)} className="w-full rounded-control bg-raised px-3 py-2.5 text-left hover:bg-line">
              <span className="block font-semibold">{adventure.name}</span>
              <span className="block text-sm text-soft">{adventure.summary}</span>
              <span className="nums mt-1 block text-sm text-faint">
                {adventure.players} players, about {Math.round(adventure.minutes / 30) / 2} hours
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open && <Cover adventure={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

/** What the game master reads before the evening begins. */
function Cover({ adventure, running, onClose }: { adventure: Adventure; running?: boolean; onClose: () => void }) {
  return (
    <Dialog
      open
      size="md"
      onClose={onClose}
      title={adventure.name}
      description={adventure.summary}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          {!running && (
            <Button
              variant="primary"
              icon={Play}
              onClick={() => {
                startAdventure(adventure);
                onClose();
              }}
            >
              Start with the first scene
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-6">
        <section>
          <h3 className="font-display text-2xl">What only you know</h3>
          <Markdown className="mt-2">{adventure.background}</Markdown>
        </section>
        {adventure.prepare.length > 0 && (
          <section>
            <h3 className="font-display text-2xl">Get ready</h3>
            <ul className="mt-2 grid list-disc gap-1.5 pl-5 marker:text-faint">
              {adventure.prepare.map((line) => (
                <li key={line}>
                  <Markdown>{line}</Markdown>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h3 className="font-display text-2xl">Scenes</h3>
          <ol className="mt-2 grid gap-1.5">
            {adventure.scenes.map((scene, index) => (
              <li key={scene.id} className="flex items-baseline gap-3">
                <span className="nums w-5 text-right text-faint">{index + 1}</span>
                <span className="font-semibold">{scene.title}</span>
                <span className="text-sm text-soft">
                  {SCENE_KIND[scene.kind]}, {scene.minutes} minutes
                </span>
              </li>
            ))}
          </ol>
        </section>
        <People adventure={adventure} />
      </div>
    </Dialog>
  );
}

function People({ adventure }: { adventure: Adventure }) {
  if (!adventure.people.length) return null;
  return (
    <section>
      <h3 className="font-display text-2xl">People</h3>
      <ul className="mt-2 grid gap-3">
        {adventure.people.map((person) => (
          <li key={person.id}>
            <p>
              <span className="font-semibold">{person.name}</span> <span className="text-soft">{person.role}</span>
            </p>
            <p className="text-sm">
              <span className="text-soft">Wants:</span> {person.wants}
            </p>
            <p className="text-sm">
              <span className="text-soft">Sounds like:</span> {person.voice}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Chapter({ adventure, running }: { adventure: Adventure; running: Running }) {
  const { viewer } = useTable();
  const [cover, setCover] = useState(false);
  const index = adventure.scenes.findIndex((one) => one.id === running.scene);
  const scene = adventure.scenes[index] ?? adventure.scenes[0]!;
  const first = running.done.length === 0 && index <= 0;
  const read = (text: string) => {
    void dispatch({ type: 'log/add', payload: { entry: { id: newId(), at: Date.now(), kind: 'event', byId: viewer.id, name: '', text, visibility: 'all' } } });
    toast('Everyone can read it in the log now');
  };
  const items: MenuItem[] = [
    { label: 'About this adventure', hint: 'What only you know, people, scenes', icon: ScrollText, onSelect: () => setCover(true) },
    'line',
    ...adventure.scenes.map((one, at) => ({
      label: `${at + 1}. ${one.title}`,
      hint: running.done.includes(one.id) ? 'Played' : `${SCENE_KIND[one.kind]}, ${one.minutes} minutes`,
      checked: one.id === scene.id,
      onSelect: () => goToScene(running, one.id),
    })),
    'line',
    {
      label: 'Put the adventure away',
      icon: X,
      onSelect: async () => {
        if (await confirm({ title: 'Put the adventure away?', body: 'The table stays as it is. You can start the adventure again, from its first scene.', action: 'Put it away' })) stopAdventure();
      },
    },
  ];
  return (
    <section>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="nums text-sm text-soft">
            {adventure.name}, scene {index + 1} of {adventure.scenes.length}
          </p>
          <h3 className="mt-0.5 font-display text-2xl">{scene.title}</h3>
        </div>
        <Menu label="The adventure" icon={MoreHorizontal} size="sm" items={items} />
      </div>
      <p className="mt-1 flex gap-2">
        <Badge>{SCENE_KIND[scene.kind]}</Badge> <span className="nums text-sm leading-7 text-soft">about {scene.minutes} minutes</span>
      </p>

      {first && adventure.opening && <Aloud title="Before the first scene" text={adventure.opening} onShare={read} />}
      <Aloud title="Read aloud" text={scene.readAloud} onShare={read} />

      <Place scene={scene} running={running} />

      <Markdown small className="mt-4">
        {scene.notes}
      </Markdown>

      {scene.checks.length > 0 && (
        <div className="mt-5 grid gap-2">
          <h4 className="font-semibold">Rolls that may come up</h4>
          {scene.checks.map((check) => (
            <CheckCard key={check.label + check.when} check={check} />
          ))}
        </div>
      )}
      {scene.foes.length > 0 && <Foes scene={scene} />}
      {scene.treasure && (
        <div className="mt-5">
          <h4 className="font-semibold">To be found here</h4>
          <Markdown small className="mt-1">
            {scene.treasure}
          </Markdown>
          <Button size="sm" className="mt-2" icon={NotebookPen} onClick={() => addToNotes(scene.treasure!)}>
            Into my notes
          </Button>
        </div>
      )}

      <div className="mt-6 grid gap-2">
        <h4 className="font-semibold">{scene.next.length ? 'What next?' : 'This is where it ends'}</h4>
        {scene.next.map((step) => (
          <Button key={step.scene + step.label} full className="h-auto min-h-11 justify-start py-2 text-left whitespace-normal" icon={running.done.includes(step.scene) ? Check : MapPin} onClick={() => goToScene(running, step.scene)}>
            {step.label}
          </Button>
        ))}
        {!scene.next.length && adventure.hooks.length > 0 && (
          <Disclosure title="Where the story can go from here" open>
            <ul className="grid list-disc gap-2 pl-4 marker:text-faint">
              {adventure.hooks.map((hook) => (
                <li key={hook}>
                  <Markdown small>{hook}</Markdown>
                </li>
              ))}
            </ul>
          </Disclosure>
        )}
      </div>
      {cover && <Cover adventure={adventure} running onClose={() => setCover(false)} />}
    </section>
  );
}

/** Where the scene happens: one press puts a fitting board and everyone in it on the table. */
function Place({ scene, running }: { scene: Scene; running: Running }) {
  const { ruleset } = useTable();
  const session = useSession()!;
  const encounter = sliceOf(session, 'encounter');
  const [busy, setBusy] = useState(false);
  const mine = running.boards?.[scene.id];
  const made = mine ? encounter.scenes[mine] : undefined;
  if (made && encounter.activeId === made.id) return null;
  const set = async () => {
    setBusy(true);
    try {
      const name = await setTheScene(running, scene, ruleset, heroCount(session));
      if (name) toast({ text: `${name} is on the table.${!made && scene.foes.length ? ' Only you see who waits there.' : ''}`, tone: 'good' });
    } catch (error) {
      toast({ text: error instanceof Error ? error.message : 'The board could not be set up.', tone: 'bad' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      <Button variant="primary" icon={MapPlus} disabled={busy} onClick={() => void set()}>
        {busy ? 'Setting up' : made ? 'Back to its board' : 'Set up the board'}
      </Button>
      {!made && (
        <Button icon={LibraryBig} onClick={() => openBoardPicker({ tags: scene.boardTags })}>
          Choose one
        </Button>
      )}
    </div>
  );
}

function Aloud({ title, text, onShare }: { title: string; text: string; onShare: (text: string) => void }) {
  return (
    <blockquote className="paper plaque mt-4 bg-panel p-5 shadow-card">
      <p className="text-sm text-soft">{title}</p>
      <Markdown className="mt-1.5 text-lg leading-relaxed">{text}</Markdown>
      <Button size="sm" className="mt-3" icon={ScrollText} onClick={() => onShare(text)}>
        Also show the text
      </Button>
    </blockquote>
  );
}

function CheckCard({ check }: { check: Scene['checks'][number] }) {
  const { ruleset } = useTable();
  const session = useSession()!;
  const heroes = Object.values(sliceOf(session, 'characters')).map((entry) => entry.character);
  const roll = (character: Character) => void requestSpec(rollFor(ruleset, character, check), { actorId: character.id, actorName: character.name });
  return (
    <div className="rounded-control bg-raised p-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            {check.label}
            {check.roll.target && !check.label.includes(String(check.roll.target.value)) && <span className="nums text-soft"> {check.roll.target.value}</span>}
          </p>
          <p className="text-sm text-soft">{check.when}</p>
        </div>
        <Menu
          label="Who rolls?"
          icon={Dices}
          size="sm"
          variant="secondary"
          items={heroes.length ? heroes.map((character) => ({ label: character.name, onSelect: () => roll(character) })) : [{ label: 'Without a hero', onSelect: () => void requestSpec(check.roll, { visibility: 'gm' }) }]}
        >
          Roll
        </Menu>
      </div>
      <dl className="mt-2 grid gap-1 text-sm">
        <div>
          <dt className="inline font-semibold">It works: </dt>
          <dd className="inline">{check.success}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">It does not: </dt>
          <dd className="inline">{check.failure}</dd>
        </div>
      </dl>
    </div>
  );
}

function Foes({ scene }: { scene: Scene }) {
  const { ruleset } = useTable();
  const session = useSession()!;
  const heroes = heroCount(session);
  const board = useHasBoard();
  const place = async () => {
    const placed = await placeFoes(scene, ruleset, heroes);
    toast(placed.length ? { text: 'They are on the board. Only you see them.', tone: 'good' } : { text: 'There is no room for them on this board.', tone: 'bad' });
  };
  return (
    <div className="mt-5">
      <div className="flex items-center gap-2">
        <h4 className="flex flex-1 items-center gap-2 font-semibold">
          <Swords size={17} /> Who stands in the way
        </h4>
        {board && (
          <Button size="sm" onClick={() => void place()}>
            Put on the board
          </Button>
        )}
      </div>
      <ul className="mt-2 grid gap-1.5">
        {scene.foes.map((foe) => {
          const entity = ruleset.entities.find((one) => one.id === foe.entity);
          return (
            <li key={foe.entity + (foe.note ?? '')} className="rounded-control bg-raised px-3 py-2">
              <span className="nums font-semibold">
                {foeCount(foe, heroes)} × {entity?.name ?? foe.entity}
              </span>
              {foe.note && <span className="block text-sm text-soft">{foe.note}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
