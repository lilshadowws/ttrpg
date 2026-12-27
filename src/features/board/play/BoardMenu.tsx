import {
  ArrowDownToLine, ArrowUpToLine, BookOpenText, CloudFog, Copy, Crosshair, DoorOpen, Drama, Eye, EyeOff, Flame, HeartPlus, KeyRound, Lock, LockOpen, MapPin, MoveRight, Presentation, Radio, Ruler, ScrollText, Swords, Trash2, UserPlus, UsersRound, Wrench,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { newId } from '@/core/ids';
import { dispatch } from '@/core/session';
import { openSessionTab } from '@/core/shell';
import type { Ruleset } from '@/rules/types';
import { toast } from '@/ui';
import { controls } from '../encounter/people';
import { nextNumber } from '../encounter/place';
import { OPENINGS, propDefOr } from '../model/catalog';
import { nextDoorState } from '../model/edit';
import { isHostile } from '../model/movement';
import { freeSpots } from '../model/movement';
import { roomCells } from '../model/rooms';
import type { DoorState, LightSpec, Side, Token } from '../model/types';
import { openHarm, removeFigures, undoable } from './combat';
import { ConditionDialog } from './Conditions';
import { director } from './director';
import { useBoard, type Now } from './now';
import { Choices, Item } from './parts';
import { partyTokens } from './party';
import { setBoardUi, useBoardUi, type MenuAt } from './ui';

/** What can be done with the thing under the pointer. Opens with a right click or a long touch. */
export function BoardMenu({ ruleset }: { ruleset: Ruleset }) {
  const at = useBoard();
  const menu = useBoardUi((ui) => ui.menu);
  const [conditions, setConditions] = useState<string | null>(null);
  return (
    <>
      {at && menu && <Popup key={`${menu.x}:${menu.y}`} menu={menu}>{<Content at={at} menu={menu} ruleset={ruleset} onConditions={setConditions} />}</Popup>}
      {conditions && <ConditionDialog ids={[conditions]} ruleset={ruleset} onClose={() => setConditions(null)} />}
    </>
  );
}

const close = () => setBoardUi({ menu: null });

function Popup({ menu, children }: { menu: MenuAt; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState({ left: menu.x, top: menu.y });
  useLayoutEffect(() => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    setSpot({ left: Math.max(8, Math.min(menu.x + 2, innerWidth - rect.width - 8)), top: Math.max(8, Math.min(menu.y + 2, innerHeight - rect.height - 8)) });
    box.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus({ preventScroll: true });
  }, [menu]);
  useEffect(() => {
    const away = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) close();
    };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('blur', close);
    };
  }, []);
  return (
    <div
      ref={box}
      role="menu"
      aria-label="What to do here"
      className="paper pointer-events-auto fixed z-30 max-h-[80vh] w-64 overflow-y-auto rounded-card bg-panel p-1.5 text-ink shadow-pop"
      style={spot}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          close();
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        event.preventDefault();
        const all = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled)')];
        const next = all.indexOf(document.activeElement as HTMLElement) + (event.key === 'ArrowDown' ? 1 : -1);
        all[(next + all.length) % all.length]?.focus();
      }}
    >
      {children}
    </div>
  );
}

const Line = () => <hr className="mx-2 my-1.5 border-line" />;
const Title = ({ children }: { children: ReactNode }) => <p className="truncate px-3 pt-1.5 pb-1 font-semibold">{children}</p>;

/** Runs an action and closes the menu. */
const doing = (run: () => void) => () => {
  close();
  run();
};

function Content({ at, menu, ruleset, onConditions }: { at: Now; menu: MenuAt; ruleset: Ruleset; onConditions: (id: string) => void }) {
  const token = menu.token ? at.scene.tokens[menu.token] : undefined;
  if (token) return <ForFigure at={at} token={token} ruleset={ruleset} onConditions={onConditions} />;
  if (menu.wall && at.scene.board.walls[menu.wall]) return <ForDoor at={at} edge={menu.wall} menu={menu} />;
  if (menu.prop && at.scene.board.props[menu.prop]) return <ForProp at={at} id={menu.prop} menu={menu} />;
  return <ForGround at={at} menu={menu} ruleset={ruleset} />;
}

/* ----------------------------------------------------------------- figures */

const LIGHTS: { value: string; label: string; light?: LightSpec }[] = [
  { value: 'none', label: 'None' },
  { value: 'candle', label: 'Candle', light: { color: '#ffb35c', bright: 1, dim: 2, flicker: true } },
  { value: 'torch', label: 'Torch', light: { color: '#ff9a3c', bright: 4, dim: 8, flicker: true } },
  { value: 'lantern', label: 'Lantern', light: { color: '#ffc27a', bright: 6, dim: 12 } },
  { value: 'magic', label: 'Magic', light: { color: '#a9d4ff', bright: 4, dim: 8 } },
];

function ForFigure({ at, token, ruleset, onConditions }: { at: Now; token: Token; ruleset: Ruleset; onConditions: (id: string) => void }) {
  const selected = useBoardUi((ui) => ui.selected);
  const chosen = selected.length === 1 ? at.scene.tokens[selected[0]] : undefined;
  const mine = controls(at.session, at.viewer, token);
  const patch = (value: Partial<Token>) => void dispatch({ type: 'encounter/patchToken', payload: { id: token.id, patch: value } });
  const light = LIGHTS.find((one) => one.light && one.light.color === token.light?.color)?.value ?? 'none';
  const copy = () => {
    const spot = freeSpots(at.scene, token, token.size, 1)[0];
    if (!spot) return toast('There is no free place for it.');
    const number = token.entityId ? nextNumber(Object.values(at.scene.tokens), token.entityId) : 2;
    const next: Token = { ...token, id: newId(), ...spot, name: `${token.name.replace(/ \d+$/, '')} ${number}`, turn: { moved: 0 }, addedAt: Date.now() };
    void dispatch({ type: 'encounter/addTokens', payload: { sceneId: at.scene.id, tokens: [next] } });
  };
  return (
    <>
      <Title>{token.name}</Title>
      {(token.characterId || at.isGm) && (
        <Item icon={token.characterId ? ScrollText : BookOpenText} onClick={doing(() => director()?.open(token))}>
          {token.characterId ? 'Open the sheet' : 'Read its page'}
        </Item>
      )}
      {chosen && chosen.id !== token.id && controls(at.session, at.viewer, chosen) && (
        <Item icon={Crosshair} hint={isHostile(chosen, token) ? undefined : 'They are on the same side'} onClick={doing(() => setBoardUi({ targets: [token.id] }))}>
          Aim at it with {chosen.name}
        </Item>
      )}
      {mine && (
        <>
          <Item icon={Swords} onClick={doing(() => openHarm(ruleset, { title: 'Damage', targets: [token.id] }))}>
            Take damage
          </Item>
          <Item icon={HeartPlus} onClick={doing(() => openHarm(ruleset, { title: 'Healing', kind: 'heal', targets: [token.id] }))}>
            Heal
          </Item>
          <Item icon={Drama} onClick={doing(() => onConditions(token.id))}>
            Conditions
          </Item>
          <Line />
          <Item icon={ArrowUpToLine} hint={(token.lift ?? 0) > 0 ? `${Math.round((token.lift ?? 0) * 5)} ft up now` : undefined} onClick={() => patch({ lift: Math.min(20, (token.lift ?? 0) + 1) })}>
            Higher
          </Item>
          {(token.lift ?? 0) > 0 && (
            <Item icon={ArrowDownToLine} onClick={() => patch({ lift: Math.max(0, (token.lift ?? 0) - 1) || undefined })}>
              Lower
            </Item>
          )}
          <Choices label="Carries a light" value={light} options={LIGHTS} onChange={(value) => patch({ light: LIGHTS.find((one) => one.value === value)?.light })} />
        </>
      )}
      {at.isGm && (
        <>
          <Line />
          <Choices<Side>
            label="Side"
            value={token.side}
            options={[
              { value: 'party', label: 'Party' },
              { value: 'ally', label: 'Friend' },
              { value: 'neutral', label: 'Neutral' },
              { value: 'foe', label: 'Foe' },
            ]}
            onChange={(side) => patch({ side })}
          />
          <Item icon={token.visibility === 'gm' ? Eye : EyeOff} onClick={doing(() => patch({ visibility: token.visibility === 'gm' ? undefined : 'gm' }))}>
            {token.visibility === 'gm' ? 'Show to the players' : 'Hide from the players'}
          </Item>
          <Item icon={token.locked ? LockOpen : Lock} onClick={doing(() => patch({ locked: token.locked ? undefined : true }))}>
            {token.locked ? 'Let it move again' : 'Keep it in place'}
          </Item>
          {token.kind === 'creature' && (
            <Item icon={Copy} onClick={doing(copy)}>
              One more of these
            </Item>
          )}
          <Item icon={Trash2} danger onClick={doing(() => void removeFigures([token.id]))}>
            Take it off the board
          </Item>
        </>
      )}
    </>
  );
}

/* --------------------------------------------------------- doors and things */

const DOOR_WORDS: Record<DoorState, string> = { open: 'Open it', closed: 'Shut it', locked: 'Lock it', broken: 'Break it' };

function ForDoor({ at, edge, menu }: { at: Now; edge: string; menu: MenuAt }) {
  const wall = at.scene.board.walls[edge];
  const opening = wall.opening ? OPENINGS[wall.opening] : undefined;
  const set = (state: DoorState) => () => {
    close();
    void dispatch({ type: 'encounter/door', payload: { sceneId: at.scene.id, edge, state } }).then((answer) => {
      if (!answer.ok) toast({ text: answer.reason, tone: 'bad' });
    });
  };
  if (!opening?.moves) return <ForGround at={at} menu={menu} />;
  const edit = (next: typeof wall) => () => {
    close();
    void dispatch({ type: 'encounter/editBoard', payload: { sceneId: at.scene.id, patch: { walls: { [edge]: next } } } });
  };
  return (
    <>
      <Title>{opening.name}</Title>
      <Item icon={DoorOpen} onClick={set(nextDoorState(wall) ?? 'open')}>
        {DOOR_WORDS[nextDoorState(wall) ?? 'open']}
      </Item>
      {at.isGm && (
        <>
          {wall.state !== 'locked' && (
            <Item icon={KeyRound} onClick={set('locked')}>
              Lock it
            </Item>
          )}
          {wall.state === 'locked' && (
            <Item icon={LockOpen} onClick={set('closed')}>
              Unlock it
            </Item>
          )}
          {wall.state !== 'broken' && (
            <Item icon={Wrench} onClick={set('broken')}>
              Break it
            </Item>
          )}
          <Item icon={wall.secret ? Eye : EyeOff} hint={wall.secret ? 'The players see a plain wall' : undefined} onClick={edit(wall.secret ? { ...wall, secret: undefined } : { ...wall, secret: true })}>
            {wall.secret ? 'The players find it' : 'Make it a secret door'}
          </Item>
        </>
      )}
    </>
  );
}

const stateWords = (state: string) => state.charAt(0).toUpperCase() + state.slice(1);

function ForProp({ at, id, menu }: { at: Now; id: string; menu: MenuAt }) {
  const prop = at.scene.board.props[id];
  const def = propDefOr(prop.kind);
  const set = (state: string) => () => {
    close();
    void dispatch({ type: 'encounter/prop', payload: { sceneId: at.scene.id, id, state } }).then((answer) => {
      if (!answer.ok) toast({ text: answer.reason, tone: 'bad' });
    });
  };
  const patch = (next: typeof prop | null) => () => {
    close();
    void dispatch({ type: 'encounter/editBoard', payload: { sceneId: at.scene.id, patch: { props: { [id]: next } } } });
  };
  const usable = (def.states?.length ?? 0) > 1 && (at.isGm || def.group !== 'traps');
  if (!usable && !at.isGm) return <ForGround at={at} menu={menu} />;
  return (
    <>
      <Title>{prop.label ?? def.name}</Title>
      {usable &&
        def.states!.map((state) => (
          <Item key={state} icon={state === 'lit' ? Flame : MoveRight} disabled={(prop.state ?? def.states![0]) === state} onClick={set(state)}>
            {stateWords(state)}
          </Item>
        ))}
      {at.isGm && (
        <>
          <Line />
          <Item icon={prop.hidden ? Eye : EyeOff} onClick={patch({ ...prop, hidden: prop.hidden ? undefined : true })}>
            {prop.hidden ? 'Show to the players' : 'Hide from the players'}
          </Item>
          <Item icon={Trash2} danger onClick={patch(null)}>
            Take it away
          </Item>
        </>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ ground */

function ForGround({ at, menu }: { at: Now; menu: MenuAt; ruleset?: Ruleset }) {
  const selected = useBoardUi((ui) => ui.selected);
  const sceneId = at.scene.id;
  const own = selected.map((id) => at.scene.tokens[id]).filter((token): token is Token => token !== undefined && controls(at.session, at.viewer, token));
  const bring = (tokens: readonly Token[]) => {
    const spots = freeSpots(at.scene, menu.at, 1, tokens.length, tokens.map((token) => token.id));
    void dispatch({ type: 'encounter/place', payload: { places: tokens.slice(0, spots.length).map((token, i) => ({ id: token.id, ...spots[i] })) } }).then((answer) => {
      if (answer.ok) undoable('Everyone is there');
    });
  };
  const party = partyTokens(at);
  return (
    <>
      {own.length === 1 && (
        <Item icon={MoveRight} onClick={doing(() => void director()?.walk(own[0], menu.at))}>
          {own[0].name} goes here
        </Item>
      )}
      <Item icon={Radio} onClick={doing(() => director()?.ping(menu.at))}>
        Point here
      </Item>
      <Item icon={Ruler} onClick={doing(() => setBoardUi({ tool: 'measure' }))}>
        Measure
      </Item>
      {at.isGm && (
        <>
          <Item icon={Presentation} onClick={doing(() => director()?.ping(menu.at, true))}>
            Everyone looks here
          </Item>
          <Line />
          {party.length > 0 && (
            <Item icon={UsersRound} onClick={doing(() => bring(party))}>
              Bring the party here
            </Item>
          )}
          <Item icon={UserPlus} onClick={doing(() => openSessionTab('board'))}>
            Put a creature here
          </Item>
          <Item
            icon={MapPin}
            onClick={doing(() => {
              const id = newId();
              void dispatch({
                type: 'encounter/editBoard',
                payload: { sceneId, patch: { pins: { [id]: { id, x: menu.at.x, z: menu.at.z, icon: 'note', color: '#ffd166', title: 'Note', hidden: true } } } },
              }).then(() => setBoardUi({ pin: id }));
            })}
          >
            Write a note here
          </Item>
          {at.scene.fog.enabled && (
            <Item icon={CloudFog} onClick={doing(() => void dispatch({ type: 'encounter/reveal', payload: { sceneId, cells: roomCells(at.scene.board, menu.at), on: true } }))}>
              Uncover this room
            </Item>
          )}
        </>
      )}
    </>
  );
}
