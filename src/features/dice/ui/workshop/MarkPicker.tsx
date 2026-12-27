import { ImagePlus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { pickFile } from '@/core/files';
import { putAsset } from '@/core/storage';
import { Button, cx, Popover, SearchInput, Segmented, TextInput, toast } from '@/ui';
import { ICON_IDS, ICONS } from '../../design/icons';
import type { FaceMark } from '../../design/types';
import { IconGlyph, MarkGlyph } from './parts';

/** Cuts the middle square out of a picture and makes it small enough to keep. */
async function squarePicture(file: Blob, size = 512): Promise<Blob> {
  const picture = await createImageBitmap(file);
  const side = Math.min(picture.width, picture.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(size, side);
  canvas.getContext('2d')!.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  picture.close();
  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('empty'))), 'image/webp', 0.9));
}

/** Chooses a picture, a word or an own image, for the face of a die or the middle of a tray. */
export function MarkPicker({
  value,
  none,
  onChange,
  onTouch,
  children,
  label,
  className,
  longText = 14,
}: {
  value: FaceMark | null;
  /** Name of the way back, such as "Back to the number". */
  none: string;
  onChange: (mark: FaceMark | null) => void;
  /** The button is pressed, before the box opens. */
  onTouch?: () => void;
  children: ReactNode;
  label: string;
  className?: string;
  longText?: number;
}) {
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'icon' | 'text' | 'image'>(value?.kind ?? 'icon');
  const words = search.trim().toLowerCase();
  const upload = async () => {
    const file = await pickFile('image/*');
    if (!file) return;
    try {
      onChange({ kind: 'image', asset: await putAsset(await squarePicture(file)) });
    } catch {
      toast({ text: 'This picture could not be read. Try a PNG or JPG.', tone: 'bad' });
    }
  };
  return (
    <Popover
      place="left"
      align="center"
      label={label}
      trigger={(props) => (
        <button {...props} type="button" aria-label={label} onClick={onTouch} className={className}>
          {children}
        </button>
      )}
    >
      {(close) => (
        <div className="grid w-80 gap-3">
          <Segmented
            full
            size="sm"
            label="Kind of mark"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'icon', label: 'Picture' },
              { value: 'text', label: 'Text' },
              { value: 'image', label: 'Own image' },
            ]}
          />
          {tab === 'icon' && (
            <>
              <SearchInput value={search} onChange={setSearch} placeholder="Search pictures" />
              <div className="-mx-1 grid max-h-64 grid-cols-7 gap-0.5 overflow-y-auto px-1">
                {ICON_IDS.filter((id) => !words || ICONS[id].label.toLowerCase().includes(words)).map((id) => {
                  const on = value?.kind === 'icon' && value.icon === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-label={ICONS[id].label}
                      aria-pressed={on}
                      data-tip={ICONS[id].label}
                      onClick={() => {
                        onChange({ kind: 'icon', icon: id });
                        close();
                      }}
                      className={cx('grid aspect-square place-items-center rounded-control', on ? 'bg-accent text-accent-ink' : 'hover:bg-raised')}
                    >
                      <IconGlyph icon={id} />
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {tab === 'text' && (
            <TextInput
              autoFocus
              aria-label="Text"
              placeholder="Yes"
              maxLength={longText}
              value={value?.kind === 'text' ? value.text : ''}
              onChange={(event) => onChange(event.target.value ? { kind: 'text', text: event.target.value } : null)}
              onKeyDown={(event) => event.key === 'Enter' && close()}
            />
          )}
          {tab === 'image' && (
            <div className="grid justify-items-center gap-3 py-2 text-center">
              {value?.kind === 'image' && <MarkGlyph mark={value} size={90} />}
              <Button icon={ImagePlus} onClick={() => void upload()}>
                {value?.kind === 'image' ? 'Another image' : 'Choose an image'}
              </Button>
              <p className="text-sm text-soft">The middle square is used. It stays on this device, so others at an online table see the usual face.</p>
            </div>
          )}
          {value && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange(null);
                close();
              }}
            >
              {none}
            </Button>
          )}
        </div>
      )}
    </Popover>
  );
}
