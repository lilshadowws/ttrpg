import { Dices, NotebookPen, ScrollText, UserRound } from 'lucide-react';
import { useState } from 'react';
import { requestFromSpec, resolveRoll } from '@/core/dice';
import { newId } from '@/core/ids';
import { randomInt } from '@/core/random';
import { dispatch, getSession } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import type { NameList, RollTable } from '@/rules/types';
import { Button, EmptyState, Markdown, Select, toast } from '@/ui';
import { useTable } from './context';

/** Adds a line to the end of the game master's notes. */
export function addToNotes(line: string) {
  const session = getSession();
  if (!session) return;
  const { notes = '' } = sliceOf(session, 'gm') ?? {};
  void dispatch({ type: 'gm/notes', payload: { notes: notes.trim() ? `${notes.trimEnd()}\n${line}` : line } });
  toast('Added to your notes');
}

interface Idea {
  key: string;
  title: string;
  text: string;
}

/** For when the players go left and you only prepared the right: a name, a face, some weather, what is in the chest. */
export function Ideas() {
  const { ruleset, viewer } = useTable();
  const [idea, setIdea] = useState<Idea | null>(null);
  const tables = ruleset.tables ?? [];
  const names = ruleset.names ?? [];
  const groups = [...new Set(tables.map((table) => table.group))];

  const ask = async (table: RollTable) => {
    const { total } = await resolveRoll(requestFromSpec(table.roll));
    const row = table.rows.find((one) => total >= one.from && total <= one.to) ?? table.rows.at(-1);
    if (row) setIdea({ key: newId(), title: table.name, text: row.text });
  };

  if (!tables.length && !names.length) return <EmptyState title="No ideas here yet">This game has no lists of names and surprises.</EmptyState>;
  return (
    <div className="grid gap-5">
      {idea && (
        <article key={idea.key} className="paper plaque animate-rise bg-panel p-5 shadow-card">
          <h3 className="text-sm text-soft">{idea.title}</h3>
          <Markdown className="mt-1 text-lg">{idea.text}</Markdown>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" icon={NotebookPen} onClick={() => addToNotes(idea.text)}>
              Into my notes
            </Button>
            <Button
              size="sm"
              icon={ScrollText}
              data-tip="Everyone can read it in the log"
              onClick={() => {
                void dispatch({ type: 'log/add', payload: { entry: { id: newId(), at: Date.now(), kind: 'event', byId: viewer.id, name: '', text: idea.text, visibility: 'all' } } });
                toast('Added to the log for everyone');
              }}
            >
              Tell everyone
            </Button>
          </div>
        </article>
      )}
      {names.length > 0 && <Names lists={names} onName={(title, text) => setIdea({ key: newId(), title, text })} />}
      {groups.map((group) => (
        <section key={group}>
          <h3 className="font-display text-xl">{group}</h3>
          <ul className="mt-2 grid gap-1.5">
            {tables
              .filter((table) => table.group === group)
              .map((table) => (
                <li key={table.id}>
                  <button type="button" onClick={() => void ask(table)} className="flex w-full items-center gap-3 rounded-control bg-raised px-3 py-2 text-left hover:bg-line">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{table.name}</span>
                      <span className="block text-sm text-soft">{table.help}</span>
                    </span>
                    <Dices size={18} className="shrink-0 text-faint" />
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** A made-up name from one of the lists. */
export function nameFrom(list: NameList): string {
  const first = list.first[randomInt(list.first.length)] ?? '';
  const last = list.last?.length ? list.last[randomInt(list.last.length)] : undefined;
  return last ? `${first} ${last}` : first;
}

function Names({ lists, onName }: { lists: readonly NameList[]; onName: (title: string, name: string) => void }) {
  const [id, setId] = useState(lists[0]!.id);
  const list = lists.find((one) => one.id === id) ?? lists[0]!;
  return (
    <section>
      <h3 className="font-display text-xl">Somebody's name</h3>
      <div className="mt-2 flex gap-2">
        {lists.length > 1 && <Select aria-label="What kind of name" value={list.id} onChange={setId} options={lists.map((one) => ({ value: one.id, label: one.label }))} />}
        <Button icon={UserRound} onClick={() => onName(list.label, nameFrom(list))}>
          Name
        </Button>
      </div>
    </section>
  );
}
