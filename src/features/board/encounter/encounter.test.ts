import { beforeEach, describe, expect, it } from 'vitest';
import '@/core/session/slices';
import { applyAction, completeAction, createSessionState, redactSession, sliceOf } from '@/core/session/engine';
import type { ActionInput, SessionState } from '@/core/session/types';
import { gmOf, playersOf, viewerOf } from '@/core/session/visibility';
import { emptySheet, type Character } from '@/core/types/character';
import type { Entity } from '@/rules/types';
import { applyPatch, createBoard } from '../model/board';
import { drawRoom, makeProp, setOpening } from '../model/edit';
import { terrainCode } from '../model/terrain';
import type { Board, Scene, Token, TokenStats } from '../model/types';
import { applyHit } from './health';
import { sceneFromBoard, startSpots, statsFromEntity, tokenFromCharacter, tokenFromEntity } from './place';

const orc: Entity = {
  id: 'test-brute',
  gameId: 'dnd5e-2024',
  name: 'Brute',
  category: 'Humanoid',
  summary: '',
  challenge: { label: 'CR', value: 0.5, text: '1/2' },
  size: 'medium',
  squares: 1,
  speedFeet: 30,
  speeds: { fly: 0, climb: 20 },
  vitals: [
    { id: 'hp', label: 'Hit Points', help: '', max: 15, start: 15, style: 'pool', display: 'bar', recover: 'long', color: '#f00' },
  ],
  stats: [
    { id: 'ac', label: 'Armor Class', value: '13 (hide)' },
    { id: 'initiative', label: 'Initiative', value: '+1' },
    { id: 'resistances', label: 'Resistances', value: 'Cold, fire' },
    { id: 'senses', label: 'Senses', value: 'Darkvision 60 ft., passive Perception 10' },
  ],
  actions: [{ id: 'axe', name: 'Axe', kind: 'action', text: '', reachFeet: 10 }],
  model: { archetype: 'humanoid', colors: { primary: '#556b2f', secondary: '#333', accent: '#a00' }, features: [], heightFeet: 6 },
  tags: [],
  source: 'test',
} as unknown as Entity;

function character(id: string, name: string): Character {
  return {
    v: 1,
    id,
    name,
    gameId: 'dnd5e-2024',
    createdAt: 1,
    updatedAt: 1,
    level: 1,
    choices: { level: 1, picks: {} } as unknown as Character['choices'],
    sheet: { ...emptySheet(), vitals: { hp: 10 } },
    appearance: { builder: 'pawn', params: {} },
    color: '#3b82f6',
  };
}

const heroStats: TokenStats = {
  vitals: [{ id: 'hp', label: 'Hit Points', max: 12, start: 12, style: 'pool', display: 'bar', color: '#f00' }],
  speeds: { walk: 30 },
  defence: { label: 'Armor Class', value: 15 },
};

let state: SessionState;
let gm: string;
let ann: string;
let bob: string;
let scene: Scene;
let hero: Token;
let brute: Token;

const run = (input: ActionInput, actorId = gm) => {
  const result = applyAction(state, completeAction(input, actorId));
  state = result.state;
  return result;
};
const encounter = () => sliceOf(state, 'encounter');
const figure = (id: string) => encounter().scenes[scene.id].tokens[id];
const sees = (id: string) => redactSession(state, viewerOf(state, id));
const lines = () => sliceOf(state, 'log').map((entry) => `${entry.name} ${entry.text}`);

function dungeon(): Board {
  let b = createBoard({ gameId: 'dnd5e-2024', width: 16, depth: 8, fill: 'void', now: 1, ambience: { time: 'day' } });
  const floor = terrainCode('flagstone');
  b = applyPatch(b, drawRoom(b, { x: 0, z: 0, width: 8, depth: 8 }, { floor, wall: 'stone' }));
  b = applyPatch(b, drawRoom(b, { x: 8, z: 0, width: 8, depth: 8 }, { floor, wall: 'stone' }));
  b = applyPatch(b, setOpening(b, 'v:8:4', 'door'));
  return b;
}

beforeEach(() => {
  state = createSessionState({
    gameId: 'dnd5e-2024',
    name: 'Test',
    gm: { name: 'Gil', color: '#111' },
    players: [
      { name: 'Ann', color: '#222' },
      { name: 'Bob', color: '#333' },
    ],
  });
  gm = gmOf(state)?.id ?? '';
  [ann, bob] = playersOf(state).map((p) => p.id);
  run({ type: 'characters/add', payload: { character: character('c1', 'Mira'), ownerId: ann } });
  scene = sceneFromBoard(dungeon(), new Map(), 1);
  hero = { ...tokenFromCharacter(character('c1', 'Mira'), undefined, { x: 4.5, z: 4.5 }, { now: 1 }), stats: heroStats };
  brute = { ...tokenFromEntity(orc, { x: 12.5, z: 4.5 }, { now: 1 }), id: 'brute' };
  scene = { ...scene, tokens: { [hero.id]: hero, [brute.id]: brute }, fog: { ...scene.fog, enabled: true } };
  run({ type: 'encounter/addScene', payload: { scene, show: true } });
});

describe('placing', () => {
  it('reads the numbers a board needs from the rules', () => {
    expect(statsFromEntity(orc)).toMatchObject({
      defence: { label: 'Armor Class', value: 13 },
      speeds: { walk: 30, climb: 20 },
      initiative: 1,
      resist: ['cold', 'fire'],
      darkvision: 60,
      reach: 10,
    });
  });

  it('numbers creatures of one kind and starts the party at the marked place', () => {
    const board = applyPatch(dungeon(), {
      roster: {
        a: { id: 'a', entityId: orc.id, x: 10.2, z: 3.9, facing: 0, side: 'foe' },
        b: { id: 'b', entityId: orc.id, x: 12.5, z: 3.5, facing: 0, side: 'foe', hidden: true },
        c: { id: 'c', entityId: 'not-loaded', x: 1, z: 1, facing: 0, side: 'foe' },
      },
      meta: { starts: [{ x: 1.5, z: 1.5 }] },
    });
    const made = sceneFromBoard(board, new Map([[orc.id, orc]]), 1);
    const tokens = Object.values(made.tokens);
    expect(tokens.map((t) => t.name)).toEqual(['Brute 1', 'Brute 2']);
    expect(tokens[0]).toMatchObject({ x: 10.5, z: 3.5, vitals: { hp: 15 } });
    expect(tokens[1].visibility).toBe('gm');
    expect(startSpots(made, 3)[0]).toEqual({ x: 1.5, z: 1.5 });
  });
});

describe('bringing heroes', () => {
  const bring = (id: string, actor: string) => run({ type: 'encounter/addTokens', payload: { sceneId: scene.id, tokens: [tokenFromCharacter(character(id, 'Rook'), undefined, { x: 2.5, z: 2.5 }, { now: 1 })] } }, actor);
  beforeEach(() => void run({ type: 'characters/add', payload: { character: character('c2', 'Rook'), ownerId: bob } }));

  it('lets a player put their own hero on the board, once', () => {
    expect(bring('c2', ann).verdict.ok).toBe(false);
    expect(bring('c2', bob).verdict.ok).toBe(true);
    expect(Object.values(encounter().scenes[scene.id].tokens).filter((token) => token.characterId === 'c2')).toHaveLength(1);
    expect(bring('c2', bob).verdict.ok).toBe(false);
  });

  it('keeps players from adding creatures', () => {
    const wolf = { ...tokenFromEntity(orc, { x: 3.5, z: 3.5 }, { now: 1 }), id: 'wolf' };
    expect(run({ type: 'encounter/addTokens', payload: { sceneId: scene.id, tokens: [wolf] } }, bob).verdict.ok).toBe(false);
  });
});

describe('moving', () => {
  it('walks its own figure, finds the way and uncovers what it passes', () => {
    expect(run({ type: 'encounter/move', payload: { id: hero.id, to: { x: 7.5, z: 4.5 } } }, bob).verdict).toMatchObject({ ok: false });
    expect(run({ type: 'encounter/move', payload: { id: hero.id, to: { x: 12.5, z: 6.5 } } }, ann).verdict).toMatchObject({
      ok: false,
      reason: 'Something is in the way.',
    });
    expect(run({ type: 'encounter/move', payload: { id: hero.id, to: { x: 7.5, z: 4.5 } } }, ann).verdict.ok).toBe(true);
    expect(figure(hero.id)).toMatchObject({ x: 7.5, z: 4.5, turn: { moved: 0 } });
    expect(encounter().scenes[scene.id].fog.seen[4 * 16 + 12]).toBe('0');
    expect(run({ type: 'encounter/door', payload: { edge: 'v:8:4', state: 'open' } }, ann).verdict.ok).toBe(true);
    expect(encounter().scenes[scene.id].fog.seen[4 * 16 + 12]).toBe('1');
  });

  it('keeps to the turn and the speed while a fight runs', () => {
    run({
      type: 'turns/setOrder',
      payload: {
        mode: 'initiative',
        order: [
          { id: 'h', name: 'Mira', playerId: ann, tokenId: hero.id, initiative: 12 },
          { id: 'b', name: 'Brute', playerId: null, tokenId: brute.id, initiative: 9 },
        ],
      },
    });
    expect(run({ type: 'encounter/move', payload: { id: hero.id, to: { x: 0.5, z: 4.5 } } }, ann).verdict.ok).toBe(true);
    expect(figure(hero.id).turn.moved).toBe(20);
    expect(run({ type: 'encounter/move', payload: { id: hero.id, to: { x: 6.5, z: 4.5 } } }, ann).verdict).toMatchObject({
      ok: false,
      reason: 'That takes 30 feet, and Mira has 10 feet left.',
    });
    run({ type: 'turns/next', payload: {} }, ann);
    expect(run({ type: 'encounter/move', payload: { id: hero.id, to: { x: 1.5, z: 4.5 } } }, ann).verdict).toMatchObject({
      ok: false,
      reason: "Wait for Mira's turn.",
    });
    run({ type: 'turns/next', payload: {} });
    expect(figure(hero.id).turn.moved).toBe(0);
  });

  it('lets the game master put figures anywhere', () => {
    run({ type: 'encounter/move', payload: { id: brute.id, to: { x: 2.5, z: 2.5 } } });
    expect(figure(brute.id)).toMatchObject({ x: 2.5, z: 2.5 });
  });
});

describe('health', () => {
  it('takes damage off the sheet of a character and off the figure of a creature', () => {
    run({ type: 'encounter/damage', payload: { hits: [{ id: hero.id, amount: 4 }], from: brute.id, label: 'Axe' } });
    expect(sliceOf(state, 'characters').c1.character.sheet.vitals.hp).toBe(6);
    run({ type: 'encounter/damage', payload: { hits: [{ id: brute.id, amount: 9, type: 'fire' }], from: hero.id } }, ann);
    expect(figure(brute.id).vitals.hp).toBe(11);
    expect(lines()).toContain('Mira takes 4 damage from Axe.');
    expect(lines()).toContain('Brute takes 4 fire damage (resists fire).');
  });

  it('defeats creatures and puts characters down, and gets them up again', () => {
    run({ type: 'turns/setOrder', payload: { mode: 'initiative', order: [{ id: 'b', name: 'Brute', playerId: null, tokenId: brute.id }] } });
    run({ type: 'encounter/damage', payload: { hits: [{ id: brute.id, amount: 40 }, { id: hero.id, amount: 40 }] } });
    expect(figure(brute.id).status).toBe('dead');
    expect(sliceOf(state, 'turns').order).toEqual([]);
    expect(figure(hero.id).status).toBe('down');
    expect(encounter().scenes[scene.id].beats.map((beat) => beat.kind)).toEqual(['damage', 'fall', 'damage', 'fall']);
    run({ type: 'encounter/heal', payload: { ids: [hero.id], amount: 5 } }, bob);
    expect(figure(hero.id).status).toBe('up');
    expect(sliceOf(state, 'characters').c1.character.sheet.vitals.hp).toBe(5);
  });

  it('marks hit points by threshold in Daggerheart', () => {
    const stats: TokenStats = {
      vitals: [{ id: 'hp', label: 'Hit Points', max: 6, start: 0, style: 'damage', display: 'pips', color: '#f00' }],
      speeds: {},
      thresholds: { major: 7, severe: 14 },
    };
    expect(applyHit(stats, {}, { amount: 5 })).toMatchObject({ lost: 1, vitals: { hp: 1 } });
    expect(applyHit(stats, { hp: 1 }, { amount: 9 })).toMatchObject({ lost: 2, vitals: { hp: 3 } });
    expect(applyHit(stats, { hp: 4 }, { amount: 20 })).toMatchObject({ lost: 2, falls: true });
  });

  it('lets damage beyond the health hit STR in Cairn', () => {
    const pool = { style: 'pool', display: 'bar', color: '#f00' } as const;
    const stats: TokenStats = { vitals: [{ id: 'hp', label: 'HP', max: 4, start: 4, ...pool }, { id: 'str', label: 'STR', max: 10, start: 10, ...pool }], speeds: {}, soak: 1, overflow: 'str' };
    expect(applyHit(stats, {}, { amount: 5 })).toMatchObject({ lost: 4, vitals: { hp: 0 }, falls: false });
    expect(applyHit(stats, {}, { amount: 8 })).toMatchObject({ lost: 7, vitals: { hp: 0, str: 7 }, falls: false });
    expect(applyHit(stats, { hp: 0, str: 3 }, { amount: 9 })).toMatchObject({ lost: 3, vitals: { str: 0 }, falls: true });
  });
});

describe('attacks and conditions', () => {
  it('compares the total with the defence', () => {
    run({ type: 'encounter/attack', payload: { from: hero.id, to: [brute.id], name: 'Bow', style: 'ranged', total: 12 } }, ann);
    run({ type: 'encounter/attack', payload: { from: hero.id, to: [brute.id], name: 'Bow', style: 'ranged', total: 13 } }, ann);
    expect(encounter().scenes[scene.id].beats.map((beat) => beat.result)).toEqual(['miss', 'hit']);
  });

  it('ends conditions when their time is up, on sheets too', () => {
    const order = [
      { id: 'h', name: 'Mira', playerId: ann, tokenId: hero.id, initiative: 12 },
      { id: 'b', name: 'Brute', playerId: null, tokenId: brute.id, initiative: 9 },
    ];
    run({ type: 'turns/setOrder', payload: { mode: 'initiative', order } });
    const until = { kind: 'turn' as const, tokenId: brute.id, edge: 'end' as const, rounds: 0 };
    run({ type: 'encounter/condition', payload: { id: hero.id, condition: { id: 'prone', name: 'Prone', until }, on: true } });
    run({ type: 'encounter/condition', payload: { id: brute.id, condition: { id: 'stunned', name: 'Stunned', until }, on: true } });
    expect(sliceOf(state, 'characters').c1.character.sheet.conditions).toEqual([{ id: 'prone' }]);
    run({ type: 'turns/next', payload: {} });
    expect(figure(brute.id).conditions.stunned).toBeDefined();
    run({ type: 'turns/next', payload: {} });
    expect(figure(brute.id).conditions).toEqual({});
    expect(sliceOf(state, 'characters').c1.character.sheet.conditions).toEqual([]);
    expect(lines()).toContain('Mira is no longer Prone.');
  });
});

describe('what players know', () => {
  it('hides unseen ground, figures out of sight, exact health and secrets', () => {
    const view = sees(ann);
    const shown = sliceOf(view, 'encounter').scenes[scene.id];
    expect(shown.tokens[brute.id]).toBeUndefined();
    expect(shown.board.ground[4 * 16 + 12]).toBe(0);
    expect(shown.board.ground[4 * 16 + 3]).toBe(terrainCode('flagstone'));

    run({ type: 'encounter/door', payload: { edge: 'v:8:4', state: 'open' } });
    run({ type: 'encounter/damage', payload: { hits: [{ id: brute.id, amount: 9 }] } });
    const after = sliceOf(sees(ann), 'encounter').scenes[scene.id];
    expect(after.tokens[brute.id]).toMatchObject({ healthHint: 'bloodied', vitals: {}, stats: { vitals: [] } });
    expect(after.beats.every((beat) => beat.amount === undefined)).toBe(true);

    run({ type: 'encounter/patchToken', payload: { id: brute.id, patch: { visibility: 'gm' } } });
    expect(sliceOf(sees(ann), 'encounter').scenes[scene.id].tokens[brute.id]).toBeUndefined();
  });

  it('changes nothing when a redacted state is redacted again', () => {
    run({ type: 'encounter/door', payload: { edge: 'v:8:4', state: 'open' } });
    const once = sees(ann);
    const twice = redactSession(once, viewerOf(state, ann));
    expect(sliceOf(twice, 'encounter')).toEqual(sliceOf(once, 'encounter'));
  });

  it('keeps the identity of parts that did not change', () => {
    const before = sliceOf(sees(ann), 'encounter').scenes[scene.id];
    run({ type: 'encounter/face', payload: { id: hero.id, facing: 1 } }, ann);
    const after = sliceOf(sees(ann), 'encounter').scenes[scene.id];
    expect(after).not.toBe(before);
    expect(after.board).toBe(before.board);
  });

  it('shows a secret door as plain wall', () => {
    const edge = 'v:8:2';
    run({
      type: 'encounter/editBoard',
      payload: { patch: { walls: { [edge]: { kind: 'stone', opening: 'door', state: 'closed', secret: true, dc: 15 } } } },
    });
    expect(sliceOf(sees(ann), 'encounter').scenes[scene.id].board.walls[edge]).toEqual({ kind: 'stone' });
    expect(run({ type: 'encounter/door', payload: { edge, state: 'open' } }, ann).verdict.ok).toBe(false);
  });

  it('lets players use things near them only', () => {
    const chest = makeProp('chest', { x: 5.5, z: 5.5 }, { id: 'chest' });
    const far = makeProp('chest', { x: 1.5, z: 0.5 }, { id: 'far' });
    run({ type: 'encounter/editBoard', payload: { patch: { props: { chest, far } } } });
    expect(run({ type: 'encounter/prop', payload: { id: 'chest', state: 'open' } }, ann).verdict.ok).toBe(true);
    expect(run({ type: 'encounter/prop', payload: { id: 'far', state: 'open' } }, ann).verdict).toMatchObject({ reason: 'Move closer first.' });
    expect(run({ type: 'encounter/rules', payload: { patch: { turnLock: false } } }, ann).verdict.ok).toBe(false);
  });
});
