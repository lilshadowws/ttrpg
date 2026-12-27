import { Eye, EyeOff, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { GiScrollUnfurled } from 'react-icons/gi';
import { dispatch } from '@/core/session';
import { useIsGm, useSlice } from '@/core/session/hooks';
import { useAssetUrl } from '@/core/storage';
import type { Handout } from '@/core/sync/slices/room';
import { Badge, Button, Dialog, EmptyState, Menu, toast } from '@/ui';
import { useSeatKey } from '../chat/state';
import { HandoutEditor } from './HandoutEditor';
import { HandoutView } from './HandoutView';
import { holdUp, putAway } from './showing';
import { markRead, plainWords, useHandoutMemory, useHandouts, useIsNew, useWhoSees } from './state';

/** Letters, maps and portraits that lie on the table. The game master makes them and holds them up. */
export default function HandoutsPanel() {
  const isGm = useIsGm();
  const handouts = useHandouts();
  const isNew = useIsNew();
  const seatKey = useSeatKey();
  const [editing, setEditing] = useState<Handout | 'new' | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const open = handouts.find((handout) => handout.id === reading);
  useHandoutMemory();
  useEffect(() => {
    if (open && seatKey) markRead(seatKey, [open]);
  }, [open, seatKey]);

  return (
    <div className="grid h-full content-start gap-3 overflow-y-auto p-4">
      {isGm && (
        <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
          New handout
        </Button>
      )}
      {handouts.length === 0 ? (
        <EmptyState icon={GiScrollUnfurled} title="Nothing handed out yet" className="mt-2 !py-10">
          {isGm
            ? 'Prepare a letter, a map or a portrait, and show it at the right moment.'
            : 'What the game master shows you stays here, so you can look at it again.'}
        </EmptyState>
      ) : (
        <ul className="grid gap-3">
          {handouts.map((handout) => (
            <li key={handout.id}>
              <HandoutCard
                handout={handout}
                fresh={!isGm && isNew(handout)}
                onOpen={() => setReading(handout.id)}
                onEdit={isGm ? () => setEditing(handout) : undefined}
              />
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <HandoutEditor
          handout={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {open && (
        <Dialog open size="lg" title={open.title} onClose={() => setReading(null)}>
          <HandoutView handout={open} />
        </Dialog>
      )}
    </div>
  );
}

function HandoutCard({
  handout,
  fresh,
  onOpen,
  onEdit,
}: {
  handout: Handout;
  fresh: boolean;
  onOpen: () => void;
  /** Only the game master can change it. */
  onEdit?: () => void;
}) {
  const picture = useAssetUrl(handout.image);
  const shown = useSlice('room')?.showing?.id === handout.id;
  const audience = useWhoSees(handout.visibility);
  const remove = async () => {
    await dispatch({ type: 'room/removeHandout', payload: { id: handout.id } });
    toast({
      text: `${handout.title} is gone`,
      action: {
        label: 'Undo',
        run: () => void dispatch({ type: 'room/putHandout', payload: { handout } }),
      },
    });
  };
  return (
    <article className="paper relative flex items-start gap-3.5 rounded-card bg-panel p-3 shadow-card transition-shadow hover:shadow-pop">
      <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-control bg-raised text-second-text">
        {picture ? (
          <img src={picture} alt="" className="size-full object-cover" />
        ) : (
          <GiScrollUnfurled size={34} />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 font-semibold">
          <button type="button" onClick={onOpen} className="text-left after:absolute after:inset-0">
            {handout.title}
          </button>
        </h3>
        {onEdit ? (
          <p className="text-sm text-soft">{audience}</p>
        ) : (
          handout.text && <p className="line-clamp-2 text-sm text-soft">{plainWords(handout.text)}</p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          {fresh && <Badge tone="accent">New</Badge>}
          {onEdit && (
            <Button
              size="sm"
              icon={shown ? EyeOff : Eye}
              className="relative z-1"
              onClick={() => void (shown ? putAway() : holdUp(handout))}
            >
              {shown ? 'Put away' : handout.visibility === 'gm' ? 'Show to everyone' : 'Show'}
            </Button>
          )}
        </div>
      </div>
      {onEdit && (
        <Menu
          label={`More for ${handout.title}`}
          icon={MoreHorizontal}
          size="sm"
          className="relative z-1"
          items={[
            { label: 'Change', icon: Pencil, onSelect: onEdit },
            { label: 'Delete', icon: Trash2, danger: true, onSelect: () => void remove() },
          ]}
        />
      )}
    </article>
  );
}
