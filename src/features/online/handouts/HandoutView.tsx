import { useAssetUrl } from '@/core/storage';
import type { Handout } from '@/core/sync/slices/room';
import { cx, Markdown, Spinner } from '@/ui';

/** The picture of a handout. Takes a moment when it still has to come from the game master's device. */
export function HandoutPicture({ handout, className }: { handout: Handout; className?: string }) {
  const picture = useAssetUrl(handout.image);
  if (!handout.image) return null;
  return picture ? (
    <img src={picture} alt={handout.title} className={cx('object-contain', className)} />
  ) : (
    <div className={cx('grid min-h-48 place-items-center', className)}>
      <Spinner label="Fetching the picture" />
    </div>
  );
}

/** A letter, a map, a portrait: the picture first, then the words. */
export function HandoutView({ handout }: { handout: Handout }) {
  return (
    <div className="grid justify-items-center gap-5">
      <HandoutPicture handout={handout} className="max-h-[66vh] max-w-full rounded-control" />
      {handout.text && (
        <Markdown className="w-full max-w-[68ch] text-lg leading-relaxed">{handout.text}</Markdown>
      )}
    </div>
  );
}
