import { Plus, Trash2 } from 'lucide-react';
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import type { CollectionDef, Entity, EntityAction, ModelArchetype, RuleOption, Ruleset, Size } from '@/rules/types';
import { FigureView, moodForGame } from '@/three';
import { Button, Chip, ColorField, Drawer, Field, IconButton, NumberStepper, Select, Switch, TextArea, TextInput, toast } from '@/ui';
import { facetName } from './catalogue';
import { homebrewId, readAttack, saveCreature, saveOption, writeAttack, type AttackDraft } from './homebrew';

const label = (key: string) => {
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

function Section({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-line pt-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h3 className="font-display text-2xl">{title}</h3>
          {hint && <p className="text-sm text-soft">{hint}</p>}
        </div>
        {action}
      </div>
      <div className="mt-4 grid gap-4">{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ options */

export interface OptionEditorProps {
  ruleset: Ruleset;
  def: CollectionDef;
  /** The one to change, or the one to start from. */
  from: RuleOption;
  /** Changes `from` itself. Otherwise it stays as it is and a new one is made. */
  editing: boolean;
  onClose: () => void;
  onSaved: (id: string) => void;
}

/** Writes an option: a class, a card, a sword. It starts as a copy of something that already works in the game. */
export function OptionEditor({ ruleset, def, from, editing, onClose, onSaved }: OptionEditorProps) {
  const [draft, setDraft] = useState<RuleOption>(() => (editing ? from : { ...from, id: homebrewId(from.name), name: `${from.name}, my version` }));
  const set = (patch: Partial<RuleOption>) => setDraft((old) => ({ ...old, ...patch }));
  const siblings = ruleset.collections[def.id] ?? [];

  /** The filters and the numbers often hold the same thing twice, so both change together. */
  const setFacet = (key: string, value: string | number | boolean) =>
    setDraft((old) => ({
      ...old,
      facets: { ...old.facets, [key]: value },
      ...(old.data && key in old.data && old.data[key] === old.facets[key] ? { data: { ...old.data, [key]: value } } : {}),
    }));
  const facetKeys = new Set(def.facets.map((facet) => facet.key));
  const numbers = Object.entries(draft.data ?? {}).filter(([key, value]) => !facetKeys.has(key) && ['string', 'number', 'boolean'].includes(typeof value) && !(typeof value === 'string' && value.length > 60));

  const save = async () => {
    const id = draft.id;
    await saveOption(ruleset.meta.id, def.id, { ...draft, name: draft.name.trim(), summary: draft.summary.trim() || draft.name.trim() });
    toast({ text: `${draft.name.trim()} is in the game`, tone: 'good' });
    onSaved(id);
  };

  return (
    <Drawer
      open
      size="lg"
      onClose={onClose}
      title={editing ? `Change ${from.name}` : `New ${def.singular.toLowerCase()}`}
      description={editing ? undefined : `It starts as a copy of ${from.name}, so everything it needs is there.`}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!draft.name.trim()} onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-6">
        <div className="grid gap-4">
          <Field label="Name">
            <TextInput value={draft.name} maxLength={80} onChange={(event) => set({ name: event.target.value })} />
          </Field>
          <Field label="In one sentence" hint="Shown in lists and on cards">
            <TextInput value={draft.summary} maxLength={240} onChange={(event) => set({ summary: event.target.value })} />
          </Field>
          <Field label="What it does" hint="**Bold** and lists with - work here">
            <TextArea rows={7} value={draft.text ?? ''} onChange={(event) => set({ text: event.target.value })} />
          </Field>
        </div>

        {(def.facets.length > 0 || numbers.length > 0) && (
          <Section title="Numbers" hint="What the sheet and the dice work with">
            <div className="grid gap-4 sm:grid-cols-2">
              {def.facets.map((facet) => {
                const value = draft.facets[facet.key];
                if (Array.isArray(value)) {
                  const known = [...new Set(siblings.flatMap((one) => (one.facets[facet.key] as string[] | undefined) ?? []))];
                  return (
                    <Field key={facet.key} label={facet.label} className="sm:col-span-2" group>
                      <div className="flex flex-wrap gap-1.5">
                        {known.map((one) => (
                          <Chip key={one} selected={value.includes(one)} onClick={() => setDraft((old) => ({ ...old, facets: { ...old.facets, [facet.key]: value.includes(one) ? value.filter((other) => other !== one) : [...value, one] }, ...(old.data && Array.isArray(old.data[facet.key]) ? { data: { ...old.data, [facet.key]: value.includes(one) ? value.filter((other) => other !== one) : [...value, one] } } : {}) }))}>
                            {facetName(ruleset, facet.key, one)}
                          </Chip>
                        ))}
                      </div>
                    </Field>
                  );
                }
                if (facet.type === 'toggle' || typeof value === 'boolean') return <Switch key={facet.key} label={facet.label} checked={value === true} onChange={(on) => setFacet(facet.key, on)} />;
                if (facet.type === 'number' || typeof value === 'number')
                  return (
                    <Field key={facet.key} label={facet.label}>
                      <NumberStepper label={facet.label} value={typeof value === 'number' ? value : 0} min={0} max={999} onChange={(next) => setFacet(facet.key, next)} />
                    </Field>
                  );
                const known = [...new Set(siblings.map((one) => one.facets[facet.key]).filter((one): one is string => typeof one === 'string'))];
                return (
                  <Field key={facet.key} label={facet.label}>
                    <Select value={typeof value === 'string' ? value : ''} onChange={(next) => setFacet(facet.key, next)} options={[...(value ? [] : [{ value: '', label: 'None' }]), ...known.map((one) => ({ value: one, label: facetName(ruleset, facet.key, one) }))]} />
                  </Field>
                );
              })}
              {numbers.map(([key, value]) => {
                const change = (next: unknown) => setDraft((old) => ({ ...old, data: { ...old.data, [key]: next } }));
                if (typeof value === 'boolean') return <Switch key={key} label={label(key)} checked={value} onChange={change} />;
                if (typeof value === 'number')
                  return (
                    <Field key={key} label={label(key)}>
                      <NumberStepper label={label(key)} value={value} min={-99} max={9999} onChange={change} />
                    </Field>
                  );
                return (
                  <Field key={key} label={label(key)}>
                    <TextInput value={value as string} onChange={(event) => change(event.target.value)} />
                  </Field>
                );
              })}
            </div>
          </Section>
        )}

        <Section
          title="Features"
          hint="Abilities that show up on the sheet"
          action={
            <Button size="sm" icon={Plus} onClick={() => set({ features: [...(draft.features ?? []), { id: homebrewId('feature'), name: '', text: '' }] })}>
              Add a feature
            </Button>
          }
        >
          {(draft.features ?? []).map((feature, index) => {
            const change = (patch: Partial<typeof feature>) => set({ features: draft.features!.map((one, at) => (at === index ? { ...one, ...patch } : one)) });
            return (
              <div key={feature.id} className="grid gap-3 rounded-card bg-raised p-4">
                <div className="flex gap-3">
                  <TextInput aria-label="Name of the feature" placeholder="Name" value={feature.name} onChange={(event) => change({ name: event.target.value })} />
                  <IconButton icon={Trash2} label={`Remove ${feature.name || 'this feature'}`} onClick={() => set({ features: draft.features!.filter((_, at) => at !== index) })} />
                </div>
                <TextArea aria-label="What it does" placeholder="What it does" rows={3} value={feature.text} onChange={(event) => change({ text: event.target.value })} />
              </div>
            );
          })}
        </Section>
      </div>
    </Drawer>
  );
}

/* ---------------------------------------------------------------- creatures */

const SIZES: Size[] = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'];
const SQUARES: Record<Size, number> = { tiny: 1, small: 1, medium: 1, large: 2, huge: 3, gargantuan: 4 };
const SHAPES: ModelArchetype[] = [
  'humanoid', 'giant', 'skeleton', 'ghost', 'winged-humanoid', 'centaur', 'quadruped', 'hoofed', 'dragon', 'dinosaur', 'serpent', 'worm', 'avian',
  'insect', 'spider', 'crab', 'aquatic', 'tentacled', 'ooze', 'cube', 'plant', 'tree', 'elemental', 'construct', 'swarm', 'orb', 'object',
];
const KINDS: { value: EntityAction['kind']; label: string }[] = [
  { value: 'action', label: 'Action' },
  { value: 'passive', label: 'Always on' },
  { value: 'reaction', label: 'Reaction' },
  { value: 'bonus', label: 'Bonus action' },
  { value: 'fear', label: 'Costs Fear' },
  { value: 'legendary', label: 'Legendary' },
];
const HELD = ['sword', 'greatsword', 'dagger', 'axe', 'greataxe', 'club', 'mace', 'hammer', 'spear', 'staff', 'bow', 'longbow', 'crossbow', 'shield', 'torch', 'whip', 'scythe', 'wand'];

export interface CreatureEditorProps {
  ruleset: Ruleset;
  from: Entity;
  editing: boolean;
  onClose: () => void;
  onSaved: (id: string) => void;
}

/** Builds a creature: its numbers, what it can do, and how its figure looks. The figure changes while you work. */
export function CreatureEditor({ ruleset, from, editing, onClose, onSaved }: CreatureEditorProps) {
  const [draft, setDraft] = useState<Entity>(() => (editing ? from : { ...from, id: homebrewId(from.name), name: `${from.name}, my version` }));
  const [attacks, setAttacks] = useState<Record<string, AttackDraft>>(() => Object.fromEntries(from.actions.map((action) => [action.id, readAttack(action)])));
  const set = (patch: Partial<Entity>) => setDraft((old) => ({ ...old, ...patch }));
  const setModel = (patch: Partial<Entity['model']>) => setDraft((old) => ({ ...old, model: { ...old.model, ...patch } }));
  const model = useDeferredValue(draft.model);
  const categories = useMemo(() => [...new Set(ruleset.entities.map((entity) => entity.category))].sort(), [ruleset]);
  const parts = useMemo(() => {
    const count = new Map<string, number>();
    for (const entity of ruleset.entities) for (const feature of entity.model.features) count.set(feature, (count.get(feature) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1]).map(([feature]) => feature);
  }, [ruleset]);
  const [more, setMore] = useState(false);
  const shownParts = [...new Set([...draft.model.features, ...parts.slice(0, more ? 200 : 24)])];

  const save = async () => {
    const name = draft.name.trim();
    const actions = draft.actions.filter((action) => action.name.trim()).map((action) => writeAttack(ruleset, { ...action, name: action.name.trim() }, attacks[action.id] ?? readAttack(action)));
    await saveCreature(ruleset.meta.id, { ...draft, name, summary: draft.summary.trim() || name, actions });
    toast({ text: `${name} is in the game`, tone: 'good' });
    onSaved(draft.id);
  };
  const addAction = () => {
    const id = homebrewId('action');
    setAttacks((old) => ({ ...old, [id]: { bonus: null, damage: '', damageType: '' } }));
    set({ actions: [...draft.actions, { id, name: '', kind: 'action', text: '' }] });
  };

  return (
    <Drawer
      open
      size="lg"
      onClose={onClose}
      title={editing ? `Change ${from.name}` : 'New creature'}
      description={editing ? undefined : `It starts as a copy of ${from.name}. Change what you like.`}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!draft.name.trim()} onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-6">
        <FigureView
          spec={{ builder: 'creature', params: { id: draft.id, name: draft.name, hint: model } }}
          mood={moodForGame(ruleset.meta.id)}
          color={draft.model.colors.accent}
          label="The figure as it will stand on the board"
          className="h-72 overflow-hidden rounded-panel"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name">
            <TextInput value={draft.name} maxLength={80} onChange={(event) => set({ name: event.target.value })} />
          </Field>
          <Field label="Kind">
            <Select value={draft.category} onChange={(category) => set({ category })} options={categories.map((one) => ({ value: one, label: one }))} />
          </Field>
          <Field label="In one sentence" className="sm:col-span-2">
            <TextInput value={draft.summary} maxLength={240} onChange={(event) => set({ summary: event.target.value })} />
          </Field>
          <Field label="Size">
            <Select value={draft.size} onChange={(size) => set({ size, squares: SQUARES[size] })} options={SIZES.map((one) => ({ value: one, label: `${label(one)}${SQUARES[one] > 1 ? `, ${SQUARES[one]}×${SQUARES[one]} squares` : ''}` }))} />
          </Field>
          <Field label={draft.challenge.label}>
            <NumberStepper label={draft.challenge.label} value={draft.challenge.value} min={0} max={30} onChange={(value) => set({ challenge: { ...draft.challenge, value, text: String(value) } })} />
          </Field>
        </div>

        <Section title="How it looks">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Shape">
              <Select value={draft.model.archetype} onChange={(archetype) => setModel({ archetype })} options={SHAPES.map((one) => ({ value: one, label: label(one) }))} />
            </Field>
            <Field label="Height in feet">
              <NumberStepper label="Height in feet" value={Math.round(draft.model.heightFeet)} min={1} max={60} onChange={(heightFeet) => setModel({ heightFeet })} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            {(['primary', 'secondary', 'accent'] as const).map((part) => (
              <div key={part} className="flex items-center gap-3">
                <ColorField label={part === 'primary' ? 'Main colour' : part === 'secondary' ? 'Second colour' : 'Eyes and glow'} value={draft.model.colors[part]} onChange={(color) => setModel({ colors: { ...draft.model.colors, [part]: color } })} swatches={[draft.model.colors[part]]} />
                <span>{part === 'primary' ? 'Main colour' : part === 'secondary' ? 'Second colour' : 'Eyes and glow'}</span>
              </div>
            ))}
          </div>
          <Field label="Parts" group>
            <div className="flex flex-wrap gap-1.5">
              {shownParts.map((part) => {
                const on = draft.model.features.includes(part);
                return (
                  <Chip key={part} selected={on} onClick={() => setModel({ features: on ? draft.model.features.filter((one) => one !== part) : [...draft.model.features, part] })}>
                    {part.replace(':', ' ').replace(/-/g, ' ')}
                  </Chip>
                );
              })}
              {!more && parts.length > 24 && (
                <Button size="sm" variant="ghost" onClick={() => setMore(true)}>
                  Show all parts
                </Button>
              )}
            </div>
          </Field>
          <Field label="In its hands" group>
            <div className="flex flex-wrap gap-1.5">
              {HELD.map((thing) => {
                const held = draft.model.held ?? [];
                const on = held.includes(thing);
                return (
                  <Chip key={thing} selected={on} onClick={() => setModel({ held: on ? held.filter((one) => one !== thing) : [...held.slice(-1), thing] })}>
                    {label(thing)}
                  </Chip>
                );
              })}
            </div>
          </Field>
        </Section>

        <Section title="Numbers">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {draft.vitals.map((vital, index) => (
              <Field key={vital.id} label={vital.label}>
                <NumberStepper
                  label={vital.label}
                  value={vital.max}
                  min={0}
                  max={9999}
                  onChange={(max) => set({ vitals: draft.vitals.map((one, at) => (at === index ? { ...one, max, start: one.style === 'pool' ? max : one.start } : one)) })}
                />
              </Field>
            ))}
            <Field label="Speed in feet">
              <NumberStepper label="Speed in feet" value={draft.speedFeet} min={0} max={200} step={5} onChange={(speedFeet) => set({ speedFeet })} />
            </Field>
            {draft.stats.map((stat, index) => (
              <Field key={stat.id} label={stat.label}>
                <TextInput value={stat.value} onChange={(event) => set({ stats: draft.stats.map((one, at) => (at === index ? { ...one, value: event.target.value } : one)) })} />
              </Field>
            ))}
            {draft.traits.map((trait, index) => (
              <Field key={trait.id} label={trait.label}>
                <NumberStepper label={trait.label} value={trait.modifier} min={-10} max={30} onChange={(modifier) => set({ traits: draft.traits.map((one, at) => (at === index ? { ...one, modifier } : one)) })} />
              </Field>
            ))}
          </div>
        </Section>

        <Section
          title="What it can do"
          action={
            <Button size="sm" icon={Plus} onClick={addAction}>
              Add one
            </Button>
          }
        >
          {draft.actions.map((action, index) => {
            const change = (patch: Partial<EntityAction>) => set({ actions: draft.actions.map((one, at) => (at === index ? { ...one, ...patch } : one)) });
            const attack = attacks[action.id] ?? readAttack(action);
            const changeAttack = (patch: Partial<AttackDraft>) => setAttacks((old) => ({ ...old, [action.id]: { ...attack, ...patch } }));
            return (
              <div key={action.id} className="grid gap-3 rounded-card bg-raised p-4">
                <div className="flex gap-3">
                  <TextInput aria-label="Name" placeholder="Name" value={action.name} onChange={(event) => change({ name: event.target.value })} />
                  <Select aria-label="When it can be used" className="!w-44 shrink-0" value={action.kind} onChange={(kind) => change({ kind })} options={KINDS.some((kind) => kind.value === action.kind) ? KINDS : [...KINDS, { value: action.kind, label: label(action.kind) }]} />
                  <IconButton icon={Trash2} label={`Remove ${action.name || 'this'}`} onClick={() => set({ actions: draft.actions.filter((_, at) => at !== index) })} />
                </div>
                <TextArea aria-label="What it does" placeholder="What it does" rows={2} value={action.text} onChange={(event) => change({ text: event.target.value })} />
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                  <Switch label="Rolls to hit" checked={attack.bonus !== null} onChange={(on) => changeAttack({ bonus: on ? 2 : null })} />
                  {attack.bonus !== null && <NumberStepper label="Bonus to hit" value={attack.bonus} min={-5} max={30} onChange={(bonus) => changeAttack({ bonus })} />}
                  <TextInput aria-label="Damage" placeholder="Damage, like 2d6+3" className="!w-44" value={attack.damage} onChange={(event) => changeAttack({ damage: event.target.value })} />
                  <TextInput aria-label="Kind of damage" placeholder="Kind, like fire" className="!w-40" value={attack.damageType} onChange={(event) => changeAttack({ damageType: event.target.value })} />
                </div>
              </div>
            );
          })}
        </Section>
      </div>
    </Drawer>
  );
}
