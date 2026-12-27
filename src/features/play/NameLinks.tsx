import { NotebookPen } from 'lucide-react';
import { useCallback, useMemo, type ReactNode } from 'react';
import type { IconType } from 'react-icons';
import { GiMeeple } from 'react-icons/gi';
import { peekAt } from '@/app/Search';
import { useSession } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { catalogue } from '@/features/compendium/catalogue';
import { cx, NameLinkContext, type NameLink } from '@/ui';
import { useTable } from './context';
import { openPage, pagesOf, startPage } from './journal';
import { GM_PAGE } from './journalSlice';

/** Something a name can lead to. */
export interface Target {
  key: string;
  name: string;
  /** What it is: "Hero", "Creature", "Page". */
  kind: string;
  hint?: string;
  icon: IconType;
  open: () => void;
}

/** Heroes and pages first, because those are what people write about. Then everything the game knows. */
export function useTargets(): readonly Target[] {
  const { ruleset, viewer, openCharacter } = useTable();
  const session = useSession()!;
  const characters = sliceOf(session, 'characters');
  const journal = sliceOf(session, 'journal');
  const rules = useMemo<Target[]>(
    () =>
      catalogue(ruleset).flatMap((shelf) =>
        shelf.entries.map((entry) => ({ key: `${shelf.id}/${entry.id}`, name: entry.name, kind: shelf.singular, hint: entry.summary, icon: shelf.icon, open: () => peekAt({ shelf, entry }) })),
      ),
    [ruleset],
  );
  return useMemo(() => {
    const heroes = Object.values(characters).map(({ character }) => ({
      key: `hero/${character.id}`,
      name: character.name,
      kind: 'Hero',
      hint: character.headline,
      icon: GiMeeple,
      open: () => openCharacter(character.id),
    }));
    const pages = pagesOf({ ...session, slices: { ...session.slices, journal } }, viewer)
      .filter((page) => page.id !== GM_PAGE && page.name.trim())
      .map((page) => ({ key: `page/${page.id}`, name: page.name, kind: 'Page', icon: NotebookPen as IconType, open: () => openPage(page.id) }));
    return [...heroes, ...pages, ...rules];
    // The pages and heroes are all that is read from the session here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [characters, journal, viewer, rules, openCharacter]);
}

/** Up to `count` things whose name fits what somebody typed. Without any letters, the heroes and pages. */
export function suggest(targets: readonly Target[], typed: string, count = 6): Target[] {
  const words = typed.trim().toLowerCase();
  if (!words) return targets.slice(0, count);
  const starts: Target[] = [];
  const holds: Target[] = [];
  for (const target of targets) {
    const at = target.name.toLowerCase().indexOf(words);
    if (at === 0) starts.push(target);
    else if (at > 0) holds.push(target);
    if (starts.length >= count) break;
  }
  return [...starts, ...holds].slice(0, count);
}

/** Makes `[[Name]]` in every text inside lead to the hero, the page or the rule with that name. */
export function NameLinks({ children }: { children: ReactNode }) {
  const targets = useTargets();
  const { viewer } = useTable();
  const byName = useMemo(() => {
    const all = new Map<string, Target>();
    // The first one with a name wins, so a hero called Goblin beats the creature.
    for (const target of targets) if (!all.has(target.name.toLowerCase())) all.set(target.name.toLowerCase(), target);
    return all;
  }, [targets]);
  const link = useCallback<NameLink>(
    (name, shown) => {
      // "Goblins" finds "Goblin" too.
      const target = byName.get(name.toLowerCase()) ?? byName.get(name.toLowerCase().replace(/s$/, ''));
      if (!target && viewer.role === 'spectator') return shown;
      return (
        <button
          type="button"
          onClick={target ? target.open : () => startPage(name)}
          data-tip={target ? (target.hint ? `${target.kind}. ${target.hint}` : target.kind) : 'Nothing is called that yet. Click to write a page about it.'}
          className={cx('inline cursor-pointer text-left font-semibold underline underline-offset-3', target ? 'text-accent-text' : 'text-soft decoration-dotted')}
        >
          {shown}
        </button>
      );
    },
    [byName, viewer.role],
  );
  return <NameLinkContext value={link}>{children}</NameLinkContext>;
}
