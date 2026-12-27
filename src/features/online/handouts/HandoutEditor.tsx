import { ImagePlus, X } from 'lucide-react';
import { useId, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import { newId } from '@/core/ids';
import { dispatch, playersOf } from '@/core/session';
import { useSession } from '@/core/session/hooks';
import type { Id, Visibility } from '@/core/session/types';
import { putAsset, useAssetUrl } from '@/core/storage';
import type { Handout } from '@/core/sync/slices/room';
import { Avatar, Button, cx, Dialog, Field, IconButton, Segmented, Spinner, TextArea, TextInput, toast } from '@/ui';
import { PICTURE_TYPES, preparePicture } from './picture';

type Audience = 'all' | 'some' | 'gm';

/** Makes a handout or changes one. */
export function HandoutEditor({ handout, onClose }: { handout?: Handout; onClose: () => void }) {
  const session = useSession();
  const players = session ? playersOf(session) : [];
  const [title, setTitle] = useState(handout?.title ?? '');
  const [text, setText] = useState(handout?.text ?? '');
  const [image, setImage] = useState(handout?.image);
  const [audience, setAudience] = useState<Audience>(
    !handout || handout.visibility === 'all' ? 'all' : handout.visibility === 'gm' ? 'gm' : 'some',
  );
  const [some, setSome] = useState<readonly Id[]>(
    Array.isArray(handout?.visibility) ? handout.visibility : [],
  );
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);

  const takePicture = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      setImage(await putAsset(await preparePicture(file)));
      if (!title.trim()) setTitle(nameOf(file));
    } catch (error) {
      toast({ text: error instanceof Error ? error.message : 'This picture can’t be used.', tone: 'bad' });
    } finally {
      setBusy(false);
    }
  };
  const paste = (event: ClipboardEvent) => {
    const file = [...event.clipboardData.files].find((one) => one.type.startsWith('image/'));
    if (!file) return;
    event.preventDefault();
    void takePicture(file);
  };

  const nobody = audience === 'some' && some.length === 0;
  const empty = !title.trim() && !text.trim() && !image;
  const save = async (show: boolean) => {
    setAsked(true);
    if (empty || nobody || busy) return;
    const visibility: Visibility = audience === 'some' ? [...some] : audience;
    const next: Handout = {
      id: handout?.id ?? newId(),
      at: Date.now(),
      title: title.trim() || (image ? 'A picture' : 'A note'),
      ...(text.trim() && { text: text.trim() }),
      ...(image && { image }),
      visibility,
    };
    const verdict = await dispatch({ type: 'room/putHandout', payload: { handout: next } });
    if (verdict.ok && show) await dispatch({ type: 'room/show', payload: { id: next.id } });
    if (!verdict.ok) toast({ text: verdict.reason, tone: 'bad' });
    else onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={handout ? 'Change the handout' : 'New handout'}
      description="A letter, a map, a portrait: whatever you would put on the table."
      actions={
        <>
          <Button variant={audience === 'gm' ? 'primary' : 'ghost'} onClick={() => void save(false)} disabled={busy}>
            Save
          </Button>
          {audience !== 'gm' && (
            <Button variant="primary" onClick={() => void save(true)} disabled={busy}>
              Save and show it now
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-5" onPaste={paste}>
        <PictureField image={image} busy={busy} onFile={(file) => void takePicture(file)} onClear={() => setImage(undefined)} />
        <Field label="Title" error={asked && empty ? 'Give it a title, a text or a picture.' : undefined}>
          <TextInput value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Text" hint="**Two stars** make text bold, *one star* makes it slanted, and # starts a heading.">
          <TextArea rows={4} value={text} maxLength={20_000} onChange={(event) => setText(event.target.value)} />
        </Field>
        <div className="grid gap-2">
          <span className="font-semibold">Who can see it</span>
          <Segmented
            label="Who can see it"
            value={audience}
            onChange={setAudience}
            className="w-fit"
            options={[
              { value: 'all', label: 'Everyone' },
              { value: 'some', label: 'Some players', disabled: players.length === 0 },
              { value: 'gm', label: 'Only me for now' },
            ]}
          />
          {audience === 'some' && (
            <div className="flex flex-wrap gap-2 pt-1">
              {players.map((player) => {
                const chosen = some.includes(player.id);
                return (
                  <button
                    key={player.id}
                    type="button"
                    aria-pressed={chosen}
                    onClick={() =>
                      setSome(chosen ? some.filter((id) => id !== player.id) : [...some, player.id])
                    }
                    className={cx(
                      'flex h-10 items-center gap-2 rounded-full pr-4 pl-1.5 font-medium',
                      chosen ? 'bg-accent text-accent-ink' : 'bg-raised text-soft hover:text-ink',
                    )}
                  >
                    <Avatar name={player.name} color={player.color} size={28} />
                    {player.name}
                  </button>
                );
              })}
            </div>
          )}
          {asked && nobody && <p className="text-sm text-bad">Choose at least one player.</p>}
        </div>
      </div>
    </Dialog>
  );
}

const nameOf = (file: File) =>
  file.name
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_-]+/g, ' ')
    .slice(0, 120);

function PictureField({
  image,
  busy,
  onFile,
  onClear,
}: {
  image?: string;
  busy: boolean;
  onFile: (file: File | undefined) => void;
  onClear: () => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const picture = useAssetUrl(image);
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    onFile([...event.dataTransfer.files].find((file) => file.type.startsWith('image/')));
  };
  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={cx(
        'relative rounded-card border-2 border-dashed transition-colors',
        over ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-strong',
      )}
    >
      <input
        ref={input}
        id={id}
        type="file"
        accept={PICTURE_TYPES}
        className="peer sr-only"
        onChange={(event) => {
          onFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <label
        htmlFor={id}
        className="grid min-h-32 cursor-pointer place-items-center rounded-card p-3 text-center text-soft peer-focus-visible:outline-2 peer-focus-visible:outline-accent"
      >
        {busy ? (
          <Spinner label="Getting the picture ready" />
        ) : picture ? (
          <img src={picture} alt="" className="max-h-52 max-w-full rounded-control object-contain" />
        ) : (
          <span className="grid justify-items-center gap-1.5">
            <ImagePlus size={30} />
            <span>
              <strong className="font-semibold text-ink">Add a picture</strong>
              <br />
              Choose a file, drop it here, or paste it
            </span>
          </span>
        )}
      </label>
      {image && !busy && (
        <IconButton
          icon={X}
          label="Remove the picture"
          size="sm"
          variant="secondary"
          className="absolute top-2 right-2"
          onClick={onClear}
        />
      )}
    </div>
  );
}
