import { MapPinPlus, Plus } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { PackNotice } from '@/features/settings/PackNotice';
import type { Entity, Ruleset } from '@/rules/types';
import { Button, Checkbox, cx, IconButton, SearchInput, Segmented, Select, toast } from '@/ui';
import { addFoes } from '../library/table';
import type { Scene, Side } from '../model/types';
import { undoable } from '../play/combat';
import { pickTool, setBoardUi, useBoardUi } from '../play/ui';
import { CREATURE_ICONS } from './icons';

const STEP = 40;

/** The creatures of the game: put them on the board one by one with a click, or let them find a place near the heroes. */
export function AddCreatures({ ruleset, scene }: { ruleset: Ruleset; scene: Scene }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [challenge, setChallenge] = useState('');
  const [side, setSide] = useState<Exclude<Side, 'party'>>('foe');
  const [hidden, setHidden] = useState(false);
  const [shown, setShown] = useState(STEP);
  const placing = useBoardUi((ui) => (ui.tool === 'place' ? ui.placing : null));
  const words = useDeferredValue(query);

  const categories = useMemo(() => [...new Set(ruleset.entities.map((entity) => entity.category))].sort(), [ruleset]);
  const levels = useMemo(() => {
    const found = new Map(ruleset.entities.map((entity) => [entity.challenge.value, entity.challenge.text]));
    return [...found].sort((a, b) => a[0] - b[0]);
  }, [ruleset]);
  const list = useMemo(() => {
    const wanted = words.toLowerCase().split(/\s+/).filter(Boolean);
    return ruleset.entities
      .filter((entity) => (!category || entity.category === category) && (!challenge || String(entity.challenge.value) === challenge))
      .filter((entity) => {
        if (!wanted.length) return true;
        const text = `${entity.name} ${entity.category} ${entity.role ?? ''} ${entity.tags.join(' ')}`.toLowerCase();
        return wanted.every((word) => text.includes(word));
      })
      .sort((a, b) => a.challenge.value - b.challenge.value || a.name.localeCompare(b.name));
  }, [ruleset, words, category, challenge]);
  const here = useMemo(() => {
    const counts = new Map<string, number>();
    for (const token of Object.values(scene.tokens)) if (token.entityId && token.status !== 'dead') counts.set(token.entityId, (counts.get(token.entityId) ?? 0) + 1);
    return counts;
  }, [scene.tokens]);

  const add = async (entity: Entity) => {
    const made = await addFoes([entity.id], { sceneId: scene.id, side, hidden, ruleset });
    if (made.length) undoable(`${entity.name} is on the board`);
    else toast({ text: 'There is no free place for it here.', tone: 'bad' });
  };
  const place = (entity: Entity) => {
    if (placing?.entityId === entity.id) return pickTool('move');
    setBoardUi({ tool: 'place', placing: { entityId: entity.id, side, hidden }, aim: null, menu: null });
  };
  const challengeName = ruleset.entities[0]?.challenge.label ?? 'Level';

  return (
    <div className="grid gap-4">
      <PackNotice ruleset={ruleset} />
      <SearchInput value={query} onChange={(text) => (setQuery(text), setShown(STEP))} placeholder="Find a creature" />
      <div className="grid grid-cols-2 gap-2">
        <Select aria-label="Kind" value={category} onChange={(value) => (setCategory(value), setShown(STEP))} options={[{ value: '', label: 'Every kind' }, ...categories.map((one) => ({ value: one, label: one }))]} />
        <Select
          aria-label={challengeName}
          value={challenge}
          onChange={(value) => (setChallenge(value), setShown(STEP))}
          options={[
            { value: '', label: `Any ${challengeName.length <= 3 ? challengeName : challengeName.toLowerCase()}` },
            ...levels.map(([value, text]) => ({ value: String(value), label: `${challengeName} ${text}` })),
          ]}
        />
      </div>
      <div className="grid gap-1">
        <Segmented
          full
          size="sm"
          label="Which side it is on"
          value={side}
          onChange={(next) => {
            setSide(next);
            if (placing) setBoardUi({ placing: { ...placing, side: next } });
          }}
          options={[
            { value: 'foe', label: 'Foe' },
            { value: 'ally', label: 'Ally' },
            { value: 'neutral', label: 'Neither' },
          ]}
        />
        <Checkbox
          checked={hidden}
          onChange={(next) => {
            setHidden(next);
            if (placing) setBoardUi({ placing: { ...placing, hidden: next } });
          }}
          className="mt-1 text-sm"
        >
          Hidden from the players at first
        </Checkbox>
      </div>
      <ul className="grid gap-1">
        {list.slice(0, shown).map((entity) => (
          <Row key={entity.id} entity={entity} count={here.get(entity.id) ?? 0} active={placing?.entityId === entity.id} onPlace={() => place(entity)} onAdd={() => void add(entity)} />
        ))}
      </ul>
      {!list.length && <p className="py-4 text-center text-soft">{ruleset.entities.length ? 'Nothing fits. Try fewer words.' : 'This game has no creatures in the app yet.'}</p>}
      {list.length > shown && (
        <Button size="sm" onClick={() => setShown(shown + STEP * 2)}>
          Show more ({list.length - shown})
        </Button>
      )}
    </div>
  );
}

function Row({ entity, count, active, onPlace, onAdd }: { entity: Entity; count: number; active: boolean; onPlace: () => void; onAdd: () => void }) {
  const Icon = CREATURE_ICONS[entity.model.archetype] ?? CREATURE_ICONS.humanoid;
  return (
    <li className={cx('flex items-center gap-2 rounded-control pr-1.5', active ? 'bg-accent-soft' : 'hover:bg-raised')}>
      <button type="button" aria-pressed={active} onClick={onPlace} title={entity.summary} className="flex min-w-0 flex-1 items-center gap-3 py-1.5 pl-2 text-left">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full text-white"
          style={{ background: `linear-gradient(150deg, ${entity.model.colors.primary}, color-mix(in oklab, ${entity.model.colors.secondary} 70%, #14121c))` }}
        >
          <Icon size={24} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{entity.name}</span>
          <span className="block truncate text-sm text-soft">{active ? 'Now click on the board' : [`${entity.challenge.label} ${entity.challenge.text}`, entity.role ?? entity.category].join(', ')}</span>
        </span>
        {active ? <MapPinPlus size={18} className="shrink-0 text-accent-text" /> : count > 0 && <span className="nums shrink-0 text-sm text-soft">{count} here</span>}
      </button>
      <IconButton size="sm" icon={Plus} variant="secondary" label={`Add ${entity.name} near the heroes`} onClick={onAdd} />
    </li>
  );
}
