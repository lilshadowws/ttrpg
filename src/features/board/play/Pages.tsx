import { Eye, EyeOff, Flag, Gem, Info, KeyRound, MapPin, Pencil, Skull, Sparkles, Swords, Trash2, X, type LucideIcon } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { dispatch } from '@/core/session';
import type { Ruleset } from '@/rules/types';
import { Badge, Button, ColorField, cx, Field, IconButton, Markdown, Menu, Spinner, TextArea, TextInput } from '@/ui';
import { figureOf, statsFromEntity } from '../encounter/place';
import type { Pin, Token } from '../model/types';
import { deedsOf, entityOf } from './deeds';
import { useBoard, type Now } from './now';
import { Sheet } from './parts';
import { setBoardUi, useBoardUi } from './ui';

const CreatureBody = lazy(() => import('@/features/compendium/Entry').then((entry) => ({ default: entry.CreatureBody })));

/* ---------------------------------------------------------- a creature's page */

/** Everything the rules say about a creature on the board. Only for the game master. */
export function CreaturePage({ ruleset }: { ruleset: Ruleset }) {
  const at = useBoard();
  const page = useBoardUi((ui) => ui.page);
  const token = page ? at?.scene.tokens[page] : undefined;
  if (!at?.isGm || !token || token.kind === 'character') return null;
  return <Page key={token.id} at={at} token={token} ruleset={ruleset} />;
}

function Page({ at, token, ruleset }: { at: Now; token: Token; ruleset: Ruleset }) {
  const entity = entityOf(token, ruleset);
  const [naming, setNaming] = useState(false);
  const patch = (value: Partial<Token>) => void dispatch({ type: 'encounter/patchToken', payload: { id: token.id, patch: value } });
  const others = Object.values(at.scene.tokens).filter((one) => one.entityId === token.entityId && one.id !== token.id).length;

  const change = (variant: string | null) => {
    const plain = ruleset.entities.find((one) => one.id === token.entityId);
    if (!plain) return;
    const next = variant && ruleset.applyVariant ? ruleset.applyVariant(plain, variant) : plain;
    const stats = statsFromEntity(next);
    patch({
      variant: variant ?? undefined,
      entity: variant ? { ...next, id: plain.id } : plain.homebrew ? plain : undefined,
      name: token.name.replace(entity?.name ?? plain.name, next.name),
      stats,
      vitals: Object.fromEntries(stats.vitals.map((vital) => [vital.id, vital.start])),
      figure: figureOf(next),
    });
  };

  return (
    <Sheet aria-label={token.name} className="absolute top-24 bottom-4 left-18 z-20 h-fit max-h-[calc(100%-7rem)] w-[27rem] max-md:inset-x-2 max-md:w-auto">
      <header className="flex items-start gap-2 px-5 pt-4 pb-2">
        <div className="min-w-0 flex-1">
          {naming ? (
            <TextInput
              autoFocus
              aria-label="Name"
              defaultValue={token.name}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
                if (event.key === 'Escape') {
                  event.stopPropagation();
                  setNaming(false);
                }
              }}
              onBlur={(event) => {
                const name = event.target.value.trim();
                if (name && name !== token.name) patch({ name });
                setNaming(false);
              }}
            />
          ) : (
            <h2 className="font-display text-3xl leading-tight text-balance">{token.name}</h2>
          )}
          {entity && (
            <p className="mt-1 flex flex-wrap gap-1.5">
              <Badge>{entity.category}</Badge>
              {entity.role && <Badge>{entity.role}</Badge>}
              <Badge>
                {entity.challenge.label} {entity.challenge.text}
              </Badge>
            </p>
          )}
        </div>
        <IconButton icon={Pencil} label="Give it another name" size="sm" onClick={() => setNaming(true)} />
        {ruleset.variants && ruleset.variants.length > 0 && token.entityId && (
          <Menu
            label="Another version of it"
            icon={Sparkles}
            size="sm"
            items={[
              { label: 'As it is in the rules', checked: !token.variant, onSelect: () => change(null) },
              'line',
              ...ruleset.variants.map((variant) => ({ label: variant.label, hint: variant.help, checked: token.variant === variant.id, onSelect: () => change(variant.id) })),
            ]}
          />
        )}
        <IconButton icon={X} label="Close" size="sm" onClick={() => setBoardUi({ page: null })} className="-mr-2" />
      </header>
      <div className="grid gap-5 overflow-y-auto px-5 pb-5">
        {others > 0 && <p className="text-sm text-soft">There {others === 1 ? 'is one more' : `are ${others} more`} of these on the board. Each has its own health.</p>}
        {entity ? (
          <Suspense fallback={<Spinner />}>
            <CreatureBody entity={entity} />
          </Suspense>
        ) : (
          <NoEntity at={at} token={token} ruleset={ruleset} />
        )}
        <Field label="Only you read this">
          <TextArea rows={3} placeholder="What it wants, what it carries, what it knows" defaultValue={token.notes ?? ''} onBlur={(event) => event.target.value !== (token.notes ?? '') && patch({ notes: event.target.value || undefined })} />
        </Field>
      </div>
    </Sheet>
  );
}

function NoEntity({ at, token, ruleset }: { at: Now; token: Token; ruleset: Ruleset }) {
  const deeds = deedsOf(at.session, token, ruleset);
  return <p className="text-soft">{deeds.length ? 'This one is not in the list of creatures of the game.' : 'There is nothing in the rules about it.'}</p>;
}

/* ------------------------------------------------------------------- notes */

export const PIN_ICONS: Record<string, { label: string; icon: LucideIcon }> = {
  note: { label: 'Note', icon: MapPin },
  info: { label: 'Information', icon: Info },
  danger: { label: 'Danger', icon: Skull },
  fight: { label: 'Fight', icon: Swords },
  treasure: { label: 'Treasure', icon: Gem },
  secret: { label: 'Secret', icon: KeyRound },
  goal: { label: 'Goal', icon: Flag },
};

const PIN_COLORS = ['#ffd166', '#ff6b5e', '#6bd6ff', '#7be08a', '#c79bff', '#ffffff'];

/** The note behind a pin. The game master writes it, players read it once it is shown to them. */
export function PinCard() {
  const at = useBoard();
  const id = useBoardUi((ui) => ui.pin);
  const pin = id ? at?.scene.board.pins[id] : undefined;
  if (!at || !pin) return null;
  return (
    <Sheet key={pin.id} aria-label={pin.title} className="absolute top-24 left-18 z-20 max-h-[calc(100%-7rem)] w-88 max-md:inset-x-2 max-md:w-auto">
      <header className="flex items-start gap-2 px-5 pt-4">
        <h2 className="min-w-0 flex-1 font-display text-2xl leading-tight">{pin.title}</h2>
        <IconButton icon={X} label="Close" size="sm" onClick={() => setBoardUi({ pin: null })} className="-mr-2" />
      </header>
      <div className="grid gap-4 overflow-y-auto px-5 pt-2 pb-5">{at.isGm ? <PinForm pin={pin} put={(next) => putPin(at.scene.id, pin.id, next)} /> : <Markdown>{pin.text || 'There is nothing written here.'}</Markdown>}</div>
    </Sheet>
  );
}

function putPin(sceneId: string, id: string, next: Pin | null) {
  if (!next) setBoardUi({ pin: null });
  void dispatch({ type: 'encounter/editBoard', payload: { sceneId, patch: { pins: { [id]: next } } } });
}

/** Everything a note says. Also used while a board is being drawn. */
export function PinForm({ pin, put }: { pin: Pin; put: (next: Pin | null) => void }) {
  const change = (patch: Partial<Pin>) => put({ ...pin, ...patch });
  return (
    <>
      <div className="flex gap-1" role="group" aria-label="Sign">
        {Object.entries(PIN_ICONS).map(([key, { label, icon: Icon }]) => (
          <button
            key={key}
            type="button"
            aria-label={label}
            data-tip={label}
            aria-pressed={pin.icon === key}
            onClick={() => change({ icon: key })}
            className={cx('grid size-9 place-items-center rounded-control', pin.icon === key ? 'bg-accent text-accent-ink' : 'text-soft hover:bg-raised hover:text-ink')}
          >
            <Icon size={18} />
          </button>
        ))}
      </div>
      <ColorField label="Colour" value={pin.color} swatches={PIN_COLORS} onChange={(color) => change({ color })} />
      <Field label="Title">
        <TextInput defaultValue={pin.title} onBlur={(event) => event.target.value.trim() && event.target.value !== pin.title && change({ title: event.target.value.trim() })} />
      </Field>
      <Field label="What the players read">
        <TextArea rows={3} defaultValue={pin.text ?? ''} onBlur={(event) => event.target.value !== (pin.text ?? '') && change({ text: event.target.value || undefined })} />
      </Field>
      <Field label="Only you read this">
        <TextArea rows={3} defaultValue={pin.notes ?? ''} onBlur={(event) => event.target.value !== (pin.notes ?? '') && change({ notes: event.target.value || undefined })} />
      </Field>
      <div className="flex gap-2">
        <Button size="sm" icon={pin.hidden ? Eye : EyeOff} onClick={() => change({ hidden: pin.hidden ? undefined : true })}>
          {pin.hidden ? 'Show to the players' : 'Hide from the players'}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={Trash2}
          onClick={() => put(null)}
        >
          Take it away
        </Button>
      </div>
    </>
  );
}
