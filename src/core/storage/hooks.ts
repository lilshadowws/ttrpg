import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { assets, type AssetId } from './assets';
import { collection, type CollectionKind, type StoredDoc } from './collection';

/** All records of a kind, last changed first. `undefined` while they load. */
export function useCollection<T extends StoredDoc>(kind: CollectionKind): readonly T[] | undefined {
  const store = useMemo(() => collection<T>(kind), [kind]);
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store]);
  return useSyncExternalStore(subscribe, () => store.snapshot());
}

/** One record. `undefined` while it loads, `null` when it does not exist. */
export function useDoc<T extends StoredDoc>(kind: CollectionKind, id: string | undefined): T | null | undefined {
  const all = useCollection<T>(kind);
  if (!id) return null;
  if (!all) return undefined;
  return all.find((doc) => doc.id === id) ?? null;
}

/** An address for a saved picture. Accepts data: and http addresses too and returns them as they are. */
export function useAssetUrl(id: AssetId | undefined): string | undefined {
  const [found, setFound] = useState<{ id: string; url: string | undefined }>();
  const direct = id && /^(data:|blob:|https?:|\.?\/)/.test(id) ? id : undefined;
  useEffect(() => {
    if (!id || direct) return;
    let live = true;
    void assets.url(id).then((url) => {
      if (live) setFound({ id, url });
    });
    return () => {
      live = false;
    };
  }, [id, direct]);
  return direct ?? (found && found.id === id ? found.url : undefined);
}
