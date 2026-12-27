import { UsersRound } from 'lucide-react';
import { dispatch, useSessionValue } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import type { Ruleset } from '@/rules/types';
import { Button, Chip, Disclosure, Segmented, Select, Switch } from '@/ui';
import { bringEveryone } from '../library/table';
import { boardProfile } from '../model/games';
import type { Ambience, EncounterState, FogState, GridSettings, HealthView, Scene, TableRules, TimeOfDay, Weather } from '../model/types';

export const TIMES: { value: TimeOfDay; label: string }[] = [
  { value: 'dawn', label: 'Dawn' },
  { value: 'day', label: 'Day' },
  { value: 'dusk', label: 'Dusk' },
  { value: 'night', label: 'Night' },
  { value: 'underground', label: 'No sky' },
];

export const WEATHERS: { value: Weather; label: string }[] = [
  { value: 'clear', label: 'Clear' },
  { value: 'rain', label: 'Rain' },
  { value: 'storm', label: 'Storm' },
  { value: 'snow', label: 'Snow' },
  { value: 'mist', label: 'Mist' },
  { value: 'leaves', label: 'Leaves' },
  { value: 'petals', label: 'Petals' },
  { value: 'embers', label: 'Embers' },
  { value: 'ash', label: 'Ash' },
  { value: 'fireflies', label: 'Fireflies' },
  { value: 'sand', label: 'Blowing sand' },
  { value: 'bubbles', label: 'Bubbles' },
  { value: 'motes', label: 'Magic dust' },
];

/** The place itself: light, weather, fog, and how this table moves and fights. */
export function PlacePart({ scene, encounter, ruleset }: { scene: Scene; encounter: EncounterState; ruleset: Ruleset }) {
  const heroes = useSessionValue((session) => Object.keys(sliceOf(session, 'characters')).length) ?? 0;
  const { ambience, grid } = scene.board;
  const setAmbience = (patch: Partial<Ambience>) => void dispatch({ type: 'encounter/editBoard', payload: { sceneId: scene.id, patch: { meta: { ambience: { ...ambience, ...patch } } } } });
  const setGrid = (patch: Partial<GridSettings>) => void dispatch({ type: 'encounter/editBoard', payload: { sceneId: scene.id, patch: { meta: { grid: { ...grid, ...patch } } } } });
  const setFog = (patch: Partial<FogState>) => void dispatch({ type: 'encounter/fog', payload: { sceneId: scene.id, patch } });
  return (
    <div className="grid gap-6">
      <section>
        <h3 className="font-semibold">Light</h3>
        <Segmented full size="sm" label="Time of day" className="mt-2" value={ambience.time} onChange={(time) => setAmbience({ time })} options={TIMES} />
      </section>
      <section>
        <h3 className="font-semibold">In the air</h3>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {WEATHERS.map((one) => (
            <Chip key={one.value} selected={ambience.weather === one.value} onClick={() => setAmbience({ weather: one.value })}>
              {one.label}
            </Chip>
          ))}
        </div>
      </section>
      <section>
        <h3 className="font-semibold">What the players see</h3>
        <Segmented
          full
          size="sm"
          className="mt-2"
          label="Fog"
          value={!scene.fog.enabled ? 'off' : scene.fog.mode}
          onChange={(mode) => setFog(mode === 'off' ? { enabled: false } : { enabled: true, mode })}
          options={[
            { value: 'off', label: 'Everything' },
            { value: 'sight', label: 'Where they look' },
            { value: 'manual', label: 'What I uncover' },
          ]}
        />
        <p className="mt-2 text-sm text-soft">
          {!scene.fog.enabled
            ? 'The whole board lies open. Hidden creatures and secret doors stay hidden.'
            : scene.fog.mode === 'sight'
              ? 'The board uncovers itself while the heroes explore it. The fog tool helps out by hand.'
              : 'Choose the fog tool on the left and uncover room by room.'}
        </p>
        <Switch label="Lines of the grid" checked={grid.visible} onChange={(visible) => setGrid({ visible })} />
      </section>
      {heroes > 0 && (
        <Button icon={UsersRound} onClick={() => void bringEveryone(scene.id, ruleset)}>
          Bring all heroes to the start
        </Button>
      )}
      <Disclosure title="How this table plays">
        <RulesOfTable rules={encounter.rules} gameId={scene.board.gameId} ruleset={ruleset} />
      </Disclosure>
    </div>
  );
}

const HEALTH: { value: HealthView; label: string }[] = [
  { value: 'words', label: 'In words: hurt, badly hurt' },
  { value: 'bar', label: 'As a bar' },
  { value: 'exact', label: 'All numbers' },
  { value: 'hidden', label: 'Nothing' },
];

const DIAGONALS: { value: TableRules['diagonals']; label: string }[] = [
  { value: 'equal', label: 'Every step is 5 feet' },
  { value: 'alternate', label: '5 feet, then 10 feet' },
  { value: 'true', label: 'As the crow flies' },
];

function RulesOfTable({ rules, gameId, ruleset }: { rules: TableRules; gameId: string; ruleset: Ruleset }) {
  const profile = boardProfile(gameId);
  const set = (patch: Partial<TableRules>) => void dispatch({ type: 'encounter/rules', payload: { patch } });
  return (
    <div className="grid gap-3">
      <label className="grid gap-1.5">
        <span className="font-medium">Players see the health of foes</span>
        <Select value={rules.foeHealth} onChange={(foeHealth) => set({ foeHealth })} options={HEALTH} />
      </label>
      <label className="grid gap-1.5">
        <span className="font-medium">Steps to the side and forward at once</span>
        <Select value={rules.diagonals} onChange={(diagonals) => set({ diagonals })} options={DIAGONALS} />
      </label>
      <div>
        {ruleset.play.turns !== 'spotlight' && <Switch label="Move only on your turn" hint="Players can’t move their figure at other times" checked={rules.turnLock} onChange={(turnLock) => set({ turnLock })} />}
        {profile.movement === 'speed' && <Switch label="Speed is the limit" hint="Players can’t walk farther than their speed" checked={rules.limitMoves} onChange={(limitMoves) => set({ limitMoves })} />}
        {profile.opportunityAttacks && (
          <Switch label="Warn about leaving reach" hint="Says so before a step gives somebody a free attack" checked={rules.opportunityAttacks} onChange={(opportunityAttacks) => set({ opportunityAttacks })} />
        )}
        <Switch label="The party shares its sight" hint="Everyone sees what one of them sees" checked={rules.sharedSight} onChange={(sharedSight) => set({ sharedSight })} />
        <Switch label="Darkness hides" hint="Without light or eyes for the dark there is nothing to see" checked={rules.darkness} onChange={(darkness) => set({ darkness })} />
        <Switch label="Players deal damage themselves" hint="Otherwise you confirm every hit" checked={rules.playerDamage} onChange={(playerDamage) => set({ playerDamage })} />
        <Switch label="Players may draw on the board" checked={rules.playersDraw} onChange={(playersDraw) => set({ playersDraw })} />
      </div>
    </div>
  );
}
