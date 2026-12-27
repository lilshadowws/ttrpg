import { Bird, ChevronDown, Crosshair, Dices, Drama, EyeOff, Footprints, HeartPlus, Lightbulb, MoreHorizontal, Pickaxe, ScrollText, Shield, Skull, Sword, Swords, Target, Trash2, Waves } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { GiArrowhead, GiSpellBook } from 'react-icons/gi';
import { requestRoll, requestSpec } from '@/core/dice';
import { dispatch } from '@/core/session';
import type { Ruleset } from '@/rules/types';
import { Badge, Button, cx, IconButton, Menu, Pips, Popover, ProgressBar, Segmented, toast, type IconType, type MenuItem } from '@/ui';
import { healthVital, valueOf } from '../encounter/health';
import { conditionsOf, controls, turnsOf, valuesOf } from '../encounter/people';
import { boardProfile } from '../model/games';
import { defaultMode, movementLeft, speedOf } from '../model/movement';
import type { MoveMode, Token } from '../model/types';
import { openHarm, rollerOf, strike } from './combat';
import { ConditionDialog } from './Conditions';
import { deedsOf, type Deed } from './deeds';
import { director } from './director';
import { suggest } from './ideas';
import { useBoard, type Now } from './now';
import { healthShown } from './pictures';
import { Float } from './parts';
import { setBoardUi, useBoardUi } from './ui';
import { distanceWords, feetBetween, signed } from './words';

/** What the chosen figure is and what it can do, at the bottom of the board. */
export function ActorBar({ ruleset }: { ruleset: Ruleset }) {
  const at = useBoard();
  const selected = useBoardUi((ui) => ui.selected);
  const resolving = useBoardUi((ui) => ui.resolve !== null);
  const tokens = selected.map((id) => at?.scene.tokens[id]).filter((token): token is Token => token !== undefined);
  if (!at || !tokens.length || resolving) return null;
  const own = tokens.filter((token) => controls(at.session, at.viewer, token));
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-20 max-md:px-3">
      {tokens.length > 1 ? own.length > 0 && <GroupBar tokens={own} at={at} ruleset={ruleset} /> : own.length ? <OwnBar key={tokens[0].id} token={tokens[0]} at={at} ruleset={ruleset} /> : <OtherBar token={tokens[0]} at={at} ruleset={ruleset} />}
    </div>
  );
}

const MODES: Record<MoveMode, { label: string; icon: IconType }> = {
  walk: { label: 'Walk', icon: Footprints },
  fly: { label: 'Fly', icon: Bird },
  swim: { label: 'Swim', icon: Waves },
  climb: { label: 'Climb', icon: Pickaxe },
  burrow: { label: 'Dig', icon: Pickaxe },
  teleport: { label: 'Teleport', icon: Drama },
};

/* -------------------------------------------------------------- one of mine */

function OwnBar({ token, at, ruleset }: { token: Token; at: Now; ruleset: Ruleset }) {
  const { session, scene, encounter, isGm } = at;
  const profile = boardProfile(session.gameId);
  const deeds = useMemo(() => deedsOf(session, token, ruleset), [session, token, ruleset]);
  const targets = useBoardUi((ui) => ui.targets);
  const edge = useBoardUi((ui) => ui.edge);
  const [conditions, setConditions] = useState(false);
  const [numbered, setNumbered] = useState<number | null>(null);
  const turns = turnsOf(session);
  const running = turns.running;
  const target = targets.length === 1 ? scene.tokens[targets[0]] : undefined;
  const feet = target ? feetBetween(scene, token, target, encounter.rules) : undefined;
  const useful = deeds.filter((deed) => deed.attack || deed.damage.length || deed.save || deed.area || deed.kind === 'action' || deed.kind === 'bonus' || deed.kind === 'legendary');
  const quiet = deeds.filter((deed) => !useful.includes(deed));
  const highest = Math.max(0, ...deeds.map((deed) => deed.number ?? 0));

  const decide = async () => {
    const kind = highest > 4 ? 'guardian-action' : 'monster-action';
    const type = ruleset.rollTypes.find((one) => one.id === kind);
    const result = await requestRoll({ gameId: ruleset.meta.id, kind: type ? kind : 'formula', formula: `1d${highest}`, label: `${token.name}, what does it do?`, ...rollerOf(session, token), visibility: 'gm' });
    setNumbered(result.total);
  };

  return (
    <Float className="grid max-w-[min(56rem,100%)] animate-rise gap-2.5 p-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Name token={token} at={at} ruleset={ruleset} />
        <Health token={token} at={at} />
        <Movement token={token} at={at} ruleset={ruleset} />
        {profile.marks.length > 0 && running && <Marks token={token} marks={profile.marks} />}
        <div className="ml-auto flex items-center gap-1">
          {isGm && token.side === 'foe' && <Idea token={token} at={at} ruleset={ruleset} deeds={deeds} />}
          <MoreMenu token={token} at={at} ruleset={ruleset} onConditions={() => setConditions(true)} />
        </div>
      </div>
      {token.status === 'down' && profile.deathSaves && <DeathSaves token={token} at={at} ruleset={ruleset} />}
      {token.status !== 'dead' && useful.length > 0 && (
        <div className="flex flex-wrap items-stretch gap-1.5">
          {highest > 0 && isGm && (
            <Button size="sm" variant="primary" icon={Dices} onClick={() => void decide()} data-tip="Rolls which of its numbered actions it takes">
              What does it do?
            </Button>
          )}
          {useful.slice(0, 9).map((deed) => (
            <DeedButton key={deed.id} deed={deed} feet={feet} ruleset={ruleset} chosen={numbered !== null && deed.number === numbered} onUse={() => void strike(ruleset, token.id, deed)} />
          ))}
          {(quiet.length > 0 || useful.length > 9) && (
            <Popover
              place="top"
              align="end"
              label="Everything else"
              className="w-96"
              trigger={(props) => (
                <Button {...props} size="sm" variant="ghost" iconRight={ChevronDown}>
                  More
                </Button>
              )}
            >
              <ul className="grid gap-3">
                {[...useful.slice(9), ...quiet].map((deed) => (
                  <li key={deed.id}>
                    <p className="font-semibold">{deed.name}</p>
                    <p className="text-sm text-soft">{plain(deed.text)}</p>
                    {(useful.includes(deed) || deed.cost) && (
                      <Button size="sm" className="mt-1.5" onClick={() => void strike(ruleset, token.id, deed)}>
                        Use it
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </Popover>
          )}
          {deeds.some((deed) => deed.attack) && (
            <Segmented
              size="sm"
              label="Advantage on the next roll"
              className="ml-auto"
              value={String(edge)}
              onChange={(value) => setBoardUi({ edge: Number(value) as -1 | 0 | 1 })}
              options={[
                { value: '-1', label: 'Disadvantage' },
                { value: '0', label: 'Even' },
                { value: '1', label: 'Advantage' },
              ]}
            />
          )}
        </div>
      )}
      {conditions && <ConditionDialog ids={[token.id]} ruleset={ruleset} onClose={() => setConditions(false)} />}
    </Float>
  );
}

/** Rules text on one line, without the marks of its layout. */
const plain = (text: string) => text.replace(/[*_#>]/g, '').replace(/\s+/g, ' ').trim();

const STYLE_ICON: Record<Deed['style'], IconType> = { melee: Sword, ranged: GiArrowhead, magic: GiSpellBook };

function DeedButton({ deed, feet, ruleset, chosen, onUse }: { deed: Deed; feet?: number; ruleset: Ruleset; chosen: boolean; onUse: () => void }) {
  const Icon = deed.heals ? HeartPlus : deed.attack || deed.damage.length ? STYLE_ICON[deed.style] : deed.area ? Target : ScrollText;
  const reach = deed.far ?? deed.reach;
  const out = feet !== undefined && reach !== undefined && !deed.area && feet > reach + 0.5;
  const bits: string[] = [];
  if (deed.attack && deed.attack.modifier) bits.push(signed(deed.attack.modifier));
  if (deed.damage.length) bits.push(deed.damage.map((spec) => spec.notation).join(' or '));
  if (deed.area) bits.push(`${deed.area.cells * ruleset.play.grid.feetPerSquare} ft`);
  if (deed.cost) bits.push(`costs ${deed.cost.amount}`);
  const help = [plain(deed.text), deed.range ?? (reach ? `Reaches ${distanceWords(reach, ruleset)}.` : ''), out ? 'The target is too far away.' : ''].filter(Boolean).join(' ');
  return (
    <button
      type="button"
      onClick={onUse}
      data-tip={help.length > 260 ? `${help.slice(0, 257)}…` : help}
      className={cx(
        'flex min-h-11 max-w-56 items-center gap-2 rounded-control px-3 py-1.5 text-left transition-colors',
        chosen ? 'bg-accent text-accent-ink' : 'bg-raised hover:bg-line',
        out && !chosen && 'opacity-55',
      )}
    >
      {deed.number !== undefined ? <span className="nums grid size-6 shrink-0 place-items-center rounded-full bg-sunken text-sm font-bold text-ink">{deed.number}</span> : <Icon size={18} className="shrink-0" />}
      <span className="min-w-0">
        <span className="block truncate leading-tight font-semibold">{deed.name}</span>
        {bits.length > 0 && <span className={cx('nums block truncate text-sm leading-tight', chosen ? 'opacity-85' : 'text-soft')}>{bits.join(' · ')}</span>}
      </span>
    </button>
  );
}

function Name({ token, at, ruleset }: { token: Token; at: Now; ruleset: Ruleset }) {
  const list = conditionsOf(at.session, token);
  const character = token.characterId;
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <button type="button" className="min-w-0 rounded-control text-left hover:underline" data-tip={character ? 'Open the sheet' : at.isGm ? 'Read its page' : undefined} onClick={() => director()?.open(token)}>
        <span className="block max-w-52 truncate text-lg leading-tight font-bold">{token.name}</span>
      </button>
      {token.visibility && token.visibility !== 'all' && <EyeOff size={17} aria-label="Hidden from the players" className="text-soft" />}
      {list.slice(0, 3).map((condition) => (
        <button
          key={condition.id}
          type="button"
          data-tip={`${ruleset.conditions.find((one) => one.id === condition.id)?.summary ?? ''} Click to end it.`}
          onClick={() => void dispatch({ type: 'encounter/condition', payload: { id: token.id, condition, on: false } })}
          className="paper hover:brightness-95"
        >
          <Badge tone="warn">{condition.name}</Badge>
        </button>
      ))}
      {list.length > 3 && <span className="text-sm text-soft">+{list.length - 3}</span>}
    </div>
  );
}

function Health({ token, at }: { token: Token; at: Now }) {
  const vital = healthVital(token.stats);
  if (!vital) return null;
  const value = valueOf(valuesOf(at.session, token), vital);
  const others = token.stats.vitals.filter((one) => one !== vital && one.max > 0 && one.max <= 12 && one.display === 'pips').slice(0, token.characterId ? 0 : 1);
  const set = (id: string, next: number) => {
    if (token.characterId) void dispatch({ type: 'characters/sheet', payload: { id: token.characterId, patch: { vitals: { [id]: next } } } });
    else void dispatch({ type: 'encounter/vitals', payload: { id: token.id, vitals: { [id]: next } } });
  };
  return (
    <div className="flex items-center gap-3">
      {vital.display === 'pips' && vital.max <= 14 ? (
        <Pips value={value} max={vital.max} label={vital.label} color={vital.color} size={15} onChange={(next) => set(vital.id, next)} />
      ) : (
        <div className="w-36">
          <ProgressBar value={vital.style === 'damage' ? vital.max - value : value} max={vital.max} color={vital.color} label={vital.label} text={`${value} of ${vital.max}`} />
        </div>
      )}
      {others.map((one) => (
        <Pips key={one.id} value={valueOf(token.vitals, one)} max={one.max} label={one.label} color={one.color} size={13} onChange={(next) => set(one.id, next)} />
      ))}
    </div>
  );
}

function Movement({ token, at, ruleset }: { token: Token; at: Now; ruleset: Ruleset }) {
  const chosen = useBoardUi((ui) => ui.mode);
  const { session } = at;
  const profile = boardProfile(session.gameId);
  const mode = chosen ?? defaultMode(token);
  const modes = (['walk', 'fly', 'swim', 'climb', 'burrow'] as const).filter((one) => (token.stats.speeds[one] ?? 0) > 0);
  const speed = speedOf(token, mode);
  const left = movementLeft(token, mode);
  const running = turnsOf(session).running;
  const Icon = MODES[mode].icon;
  return (
    <div className="flex items-center gap-1.5 text-sm">
      {modes.length > 1 ? (
        <Menu
          label="How it moves"
          icon={Icon}
          size="sm"
          align="start"
          items={modes.map((one) => ({ label: MODES[one].label, hint: `${token.stats.speeds[one]} ft`, icon: MODES[one].icon, checked: one === mode, onSelect: () => setBoardUi({ mode: one }) }))}
        />
      ) : (
        <Icon size={17} className="text-soft" />
      )}
      {profile.movement === 'bands' ? (
        <span className="text-soft">{profile.freeMove?.label ?? distanceWords(speed, ruleset)}</span>
      ) : running ? (
        <span className="nums">
          <b>{Math.max(0, Math.round(left))}</b> <span className="text-soft">of {speed + (token.turn.extra ?? 0)} ft left</span>
        </span>
      ) : (
        <span className="nums text-soft">{speed} ft</span>
      )}
      {running && token.turn.moved > 0 && profile.movement === 'speed' && (
        <Button size="sm" variant="ghost" className="!h-7 !px-2" onClick={() => void dispatch({ type: 'encounter/useTurn', payload: { id: token.id, patch: { moved: 0, diagonals: 0 } } })}>
          Reset
        </Button>
      )}
    </div>
  );
}

const MARKS = { action: 'Action', bonus: 'Bonus', reaction: 'Reaction' } as const;

function Marks({ token, marks }: { token: Token; marks: readonly (keyof typeof MARKS)[] }) {
  return (
    <div className="flex gap-1" role="group" aria-label="Used this turn">
      {marks.map((mark) => {
        const used = token.turn[mark] === true;
        return (
          <button
            key={mark}
            type="button"
            aria-pressed={used}
            data-tip={used ? 'Used. Click to give it back' : 'Not used yet. Click when it is'}
            onClick={() => void dispatch({ type: 'encounter/useTurn', payload: { id: token.id, patch: { [mark]: !used } } })}
            className={cx('h-7 rounded-full px-2.5 text-sm font-medium', used ? 'bg-sunken text-faint line-through' : 'bg-accent-soft text-accent-text')}
          >
            {MARKS[mark]}
          </button>
        );
      })}
    </div>
  );
}

function Idea({ token, at, ruleset, deeds }: { token: Token; at: Now; ruleset: Ruleset; deeds: readonly Deed[] }) {
  const idea = useMemo(() => suggest(at, token, deeds, ruleset), [at, token, deeds, ruleset]);
  if (!idea) return null;
  return (
    <Button
      size="sm"
      variant="ghost"
      icon={Lightbulb}
      data-tip="Something it could do next. Click to get it ready."
      onClick={() => {
        setBoardUi({ targets: idea.target ? [idea.target] : [] });
        if (idea.move) void director()?.walk(token, idea.move);
        else if (idea.deed) void strike(ruleset, token.id, idea.deed);
      }}
      className="max-w-64"
    >
      <span className="truncate">{idea.text}</span>
    </Button>
  );
}

function MoreMenu({ token, at, ruleset, onConditions }: { token: Token; at: Now; ruleset: Ruleset; onConditions: () => void }) {
  const profile = boardProfile(at.session.gameId);
  const turn = (patch: Partial<Token['turn']>) => void dispatch({ type: 'encounter/useTurn', payload: { id: token.id, patch } });
  const speed = speedOf(token, defaultMode(token));
  const items: MenuItem[] = [
    { label: 'Take damage', icon: Swords, onSelect: () => openHarm(ruleset, { title: 'Damage', targets: [token.id] }) },
    { label: 'Heal', icon: HeartPlus, onSelect: () => openHarm(ruleset, { title: 'Healing', kind: 'heal', targets: [token.id] }) },
    { label: 'Conditions', icon: Drama, onSelect: onConditions },
    ...(profile.maneuvers
      ? ([
          'line',
          { label: 'Dash', hint: `${speed} ft more this turn`, icon: Footprints, onSelect: () => turn({ action: true, extra: (token.turn.extra ?? 0) + speed }) },
          { label: 'Dodge', hint: 'Attacks against it are harder until its next turn', icon: Shield, checked: token.turn.dodging, onSelect: () => turn({ action: true, dodging: !token.turn.dodging }) },
          { label: 'Disengage', hint: 'Nobody can strike when it walks away', icon: Crosshair, checked: token.turn.disengaged, onSelect: () => turn({ action: true, disengaged: !token.turn.disengaged }) },
        ] as MenuItem[])
      : []),
    ...(profile.concentration && token.concentration ? (['line', { label: `Stop concentrating on ${token.concentration}`, onSelect: () => void dispatch({ type: 'encounter/patchToken', payload: { id: token.id, patch: { concentration: undefined } } }) }] as MenuItem[]) : []),
    ...(at.isGm ? (['line', { label: 'Take it off the board', icon: Trash2, danger: true, onSelect: () => director()?.removeFigures([token.id]) }] as MenuItem[]) : []),
  ];
  return <Menu label="More" icon={MoreHorizontal} size="sm" items={items} />;
}

function DeathSaves({ token, at, ruleset }: { token: Token; at: Now; ruleset: Ruleset }) {
  const saves = token.deathSaves ?? { success: 0, failure: 0 };
  const put = (next: typeof saves) => void dispatch({ type: 'encounter/patchToken', payload: { id: token.id, patch: { deathSaves: next } } });
  const type = ruleset.rollTypes.find((one) => /death/i.test(one.id));
  const roll = async () => {
    const label = `${token.name}, death save`;
    const extra = { ...rollerOf(at.session, token), target: 10 };
    const result = type
      ? await requestSpec({ label, gameId: ruleset.meta.id, rollType: type.id, dice: type.dice, modifier: 0, target: { label: 'Target', value: 10 }, notation: '1d20' }, extra)
      : await requestRoll({ gameId: ruleset.meta.id, kind: 'formula', formula: '1d20', label, ...extra });
    const natural = result.dice.find((die) => die.kept)?.value ?? result.total;
    if (natural === 20) {
      put({ success: 0, failure: 0 });
      void dispatch({ type: 'encounter/heal', payload: { ids: [token.id], amount: 1, label: 'a natural 20' } });
      return;
    }
    const next = { success: Math.min(3, saves.success + (result.total >= 10 ? 1 : 0)), failure: Math.min(3, saves.failure + (natural === 1 ? 2 : result.total < 10 ? 1 : 0)) };
    put(next);
    if (next.success === 3) toast({ text: `${token.name} is stable and will wake up later.`, tone: 'good' });
    if (next.failure === 3) toast({ text: `${token.name} has died.`, tone: 'bad' });
  };
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-control bg-sunken px-3 py-2">
      <Skull size={20} className="text-soft" />
      <span className="flex items-center gap-2 text-sm">
        Made <Pips value={saves.success} max={3} label="Death saves made" color="var(--ui-good)" size={16} onChange={(success) => put({ ...saves, success })} />
      </span>
      <span className="flex items-center gap-2 text-sm">
        Failed <Pips value={saves.failure} max={3} label="Death saves failed" color="var(--ui-bad)" size={16} onChange={(failure) => put({ ...saves, failure })} />
      </span>
      <Button size="sm" variant="primary" icon={Dices} disabled={saves.success >= 3 || saves.failure >= 3} onClick={() => void roll()}>
        Roll a death save
      </Button>
    </div>
  );
}

/* ----------------------------------------------------------------- several */

function GroupBar({ tokens, at, ruleset }: { tokens: readonly Token[]; at: Now; ruleset: Ruleset }) {
  const [conditions, setConditions] = useState(false);
  const ids = tokens.map((token) => token.id);
  const hidden = tokens.every((token) => token.visibility === 'gm');
  return (
    <Float className="flex max-w-full animate-rise flex-wrap items-center gap-2 p-3">
      <span className="mr-2 text-lg font-bold">{tokens.length} figures</span>
      <Button size="sm" variant="primary" icon={Swords} onClick={() => openHarm(ruleset, { title: 'Damage', targets: ids })}>
        Deal damage
      </Button>
      <Button size="sm" icon={HeartPlus} onClick={() => openHarm(ruleset, { title: 'Healing', kind: 'heal', targets: ids })}>
        Heal
      </Button>
      <Button size="sm" icon={Drama} onClick={() => setConditions(true)}>
        Conditions
      </Button>
      {at.isGm && (
        <>
          <Button
            size="sm"
            icon={EyeOff}
            onClick={() => {
              for (const id of ids) void dispatch({ type: 'encounter/patchToken', payload: { id, patch: { visibility: hidden ? undefined : 'gm' } } });
            }}
          >
            {hidden ? 'Show to players' : 'Hide'}
          </Button>
          <IconButton size="sm" icon={Trash2} label="Take them off the board" onClick={() => director()?.removeFigures(ids)} />
        </>
      )}
      {conditions && <ConditionDialog ids={ids} ruleset={ruleset} onClose={() => setConditions(false)} />}
    </Float>
  );
}

/* ---------------------------------------------------------- somebody else's */

function OtherBar({ token, at, ruleset }: { token: Token; at: Now; ruleset: Ruleset }) {
  const health = healthShown(at.session, token);
  const list = conditionsOf(at.session, token);
  const nearest = Object.values(at.scene.tokens)
    .filter((one) => one.id !== token.id && controls(at.session, at.viewer, one))
    .map((one) => ({ one, feet: feetBetween(at.scene, one, token, at.encounter.rules) }))
    .sort((a, b) => a.feet - b.feet)[0];
  const facts: ReactNode[] = [];
  if (health.words) facts.push(health.words);
  if (nearest) facts.push(`${distanceWords(nearest.feet, ruleset)} from ${nearest.one.name}`);
  return (
    <Float className="flex animate-rise items-center gap-4 px-4 py-3">
      <span className="text-lg font-bold">{token.name}</span>
      {facts.length > 0 && <span className="text-soft">{facts.join(' · ')}</span>}
      {list.map((condition) => (
        <span key={condition.id} className="paper" data-tip={ruleset.conditions.find((one) => one.id === condition.id)?.summary}>
          <Badge tone="warn">{condition.name}</Badge>
        </span>
      ))}
    </Float>
  );
}
