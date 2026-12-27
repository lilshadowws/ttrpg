import { Drama, Eye, EyeOff, HeartPlus, Skull, Swords, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSession, type SessionState } from '@/core/session';
import type { Ruleset } from '@/rules/types';
import { Button, cx, IconButton } from '@/ui';
import { conditionsOf } from '../encounter/people';
import { useTokenPicture } from '../library/figurePicture';
import type { Id, Scene, Side, Token } from '../model/types';
import { openHarm, removeFigures, setHidden } from '../play/combat';
import { ConditionDialog } from '../play/Conditions';
import { director } from '../play/director';
import { bringHeroes, missingHeroes } from '../play/party';
import { healthShown } from '../play/pictures';
import { select, setBoardUi, toggle, useBoardUi } from '../play/ui';
import { listWords } from '../play/words';

const SIDES: { side: Side; label: string }[] = [
  { side: 'foe', label: 'Foes' },
  { side: 'party', label: 'Heroes' },
  { side: 'ally', label: 'Allies' },
  { side: 'neutral', label: 'Others' },
];

/** Everyone on the board with their health. Choose some of them to harm, heal, hide or move them together. */
export function Figures({ ruleset, scene }: { ruleset: Ruleset; scene: Scene }) {
  const session = useSession()!;
  const selected = useBoardUi((ui) => ui.selected);
  const groups = useMemo(() => {
    const all = Object.values(scene.tokens).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    return SIDES.map(({ side, label }) => ({ side, label, tokens: all.filter((token) => token.side === side && token.status !== 'dead') })).filter((group) => group.tokens.length);
  }, [scene.tokens]);
  const dead = Object.values(scene.tokens).filter((token) => token.status === 'dead' && token.kind !== 'character');
  const missing = missingHeroes(session, scene);
  const chosen = selected.filter((id) => scene.tokens[id]);

  return (
    <div className="grid gap-5">
      {missing.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-control bg-raised px-3 py-2.5">
          <p className="min-w-0 text-sm">
            <b>{listWords(missing.map((hero) => hero.name))}</b> {missing.length === 1 ? 'is' : 'are'} not on this board.
          </p>
          <Button size="sm" onClick={() => void bringHeroes(session, scene, ruleset)}>
            Bring {missing.length === 1 ? 'them' : 'all'}
          </Button>
        </div>
      )}
      {groups.map((group) => {
        const ids = group.tokens.map((token) => token.id);
        const all = ids.every((id) => selected.includes(id));
        return (
          <section key={group.side} aria-label={group.label}>
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">
                {group.label} <span className="nums font-normal text-soft">{group.tokens.length}</span>
              </h3>
              {group.tokens.length > 1 && (
                <Button size="sm" variant="ghost" onClick={() => select(all ? selected.filter((id) => !ids.includes(id)) : [...new Set([...selected, ...ids])])}>
                  {all ? 'Choose none' : 'Choose all'}
                </Button>
              )}
            </div>
            <ul className="mt-1 grid gap-1">
              {group.tokens.map((token) => (
                <Row key={token.id} token={token} session={session} chosen={selected.includes(token.id)} />
              ))}
            </ul>
          </section>
        );
      })}
      {!groups.length && <p className="py-6 text-center text-soft">Nobody is here yet. Add creatures, or bring the heroes.</p>}
      {dead.length > 0 && (
        <div className="flex items-center justify-between gap-3 text-sm text-soft">
          <span className="flex min-w-0 items-center gap-2">
            <Skull size={18} className="shrink-0" />
            <span className="truncate">Defeated: {listWords(dead.map((token) => token.name))}</span>
          </span>
          <Button size="sm" variant="ghost" onClick={() => void removeFigures(dead.map((token) => token.id))}>
            Clear away
          </Button>
        </div>
      )}
      {chosen.length > 0 && <Actions ids={chosen} scene={scene} ruleset={ruleset} />}
    </div>
  );
}

function Row({ token, session, chosen }: { token: Token; session: SessionState; chosen: boolean }) {
  const health = healthShown(session, token);
  const marks = conditionsOf(session, token);
  const picture = useTokenPicture(token.id);
  const hidden = token.visibility !== undefined && token.visibility !== 'all';
  const color = token.color ?? (token.side === 'foe' ? 'var(--ui-bad)' : token.side === 'neutral' ? 'var(--ui-warn)' : 'var(--ui-good)');
  return (
    <li className={cx('group flex items-center gap-1 rounded-control pr-1 transition-colors', chosen ? 'bg-accent-soft' : 'hover:bg-raised')}>
      <button
        type="button"
        aria-pressed={chosen}
        className="flex min-w-0 flex-1 items-center gap-3 py-1.5 pl-2 text-left"
        onClick={(event) => {
          if (event.shiftKey || event.ctrlKey || event.metaKey) return setBoardUi((ui) => ({ selected: toggle(ui.selected, token.id) }));
          director()?.visit(token.id);
        }}
        onDoubleClick={() => setBoardUi({ page: token.id })}
      >
        <span aria-hidden="true" className="size-10 shrink-0 overflow-hidden rounded-full border-2 bg-sunken" style={{ borderColor: color }}>
          {picture && <img src={picture} alt="" className="size-full object-cover" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cx('block truncate font-medium', hidden && 'italic opacity-75')}>{token.name}</span>
          {(marks.length > 0 || token.status === 'down') && <span className="block truncate text-sm text-soft">{[...(token.status === 'down' ? ['Down'] : []), ...marks.map((mark) => mark.name)].join(', ')}</span>}
        </span>
        {health.part !== null && (
          <span className="w-24 shrink-0">
            <span className="nums block text-right text-sm text-soft">{health.words}</span>
            <span className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-sunken">
              <span
                className="block h-full rounded-full transition-[width] duration-300"
                style={{ width: `${health.part * 100}%`, background: health.part > 0.5 ? '#5fbf6b' : health.part > 0.25 ? '#e0a83a' : '#e2503f' }}
              />
            </span>
          </span>
        )}
      </button>
      <IconButton
        size="sm"
        icon={hidden ? EyeOff : Eye}
        label={hidden ? `Show ${token.name} to the players` : `Hide ${token.name} from the players`}
        className={cx(!hidden && 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100')}
        onClick={() => void setHidden([token.id], !hidden)}
      />
    </li>
  );
}

/** Stays in sight below the list while somebody is chosen. */
function Actions({ ids, scene, ruleset }: { ids: readonly Id[]; scene: Scene; ruleset: Ruleset }) {
  const [conditions, setConditions] = useState(false);
  const tokens = ids.map((id) => scene.tokens[id]);
  const hidden = tokens.every((token) => token.visibility === 'gm');
  const one = tokens.length === 1;
  return (
    <div className="sticky -bottom-4 -mx-4 -mb-4 grid gap-2 border-t border-line bg-panel px-4 pt-3 pb-4">
      <p className="truncate text-sm font-semibold">{one ? tokens[0].name : `${tokens.length} figures`}</p>
      <div className="flex gap-2">
        <Button size="sm" variant="primary" icon={Swords} className="flex-1" onClick={() => openHarm(ruleset, { title: 'Damage', targets: ids })}>
          Damage
        </Button>
        <Button size="sm" icon={HeartPlus} className="flex-1" onClick={() => openHarm(ruleset, { title: 'Healing', kind: 'heal', targets: ids })}>
          Heal
        </Button>
        <IconButton size="sm" icon={Drama} label="Conditions" onClick={() => setConditions(true)} />
        <IconButton size="sm" icon={hidden ? Eye : EyeOff} label={hidden ? 'Show to the players' : 'Hide from the players'} onClick={() => void setHidden(ids, !hidden)} />
        <IconButton size="sm" icon={Trash2} label="Take off the board" onClick={() => void removeFigures(ids)} />
      </div>
      {conditions && <ConditionDialog ids={ids} ruleset={ruleset} onClose={() => setConditions(false)} />}
    </div>
  );
}
