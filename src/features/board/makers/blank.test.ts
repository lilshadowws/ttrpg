import { describe, expect, it } from 'vitest';
import { cellIndex } from '../model/grid';
import { VOID } from '../model/terrain';
import type { Board } from '../model/types';
import { drawPreset, presetById } from '../presets';
import { BLANK_FEATURES, BLANK_SHAPES, BLANK_SIZES, dressBlank, type BlankOptions } from './blank';

const bare: BlankOptions = { width: 28, depth: 20, shape: 'box', features: [], growth: 'none' };
const field = () => drawPreset(presetById('open-field')!, 'freeform');
const count = (board: Board, code: number) => board.ground.filter((one) => one === code).length;

describe('empty boards with something on them', () => {
  it('has the asked size with every shape', () => {
    for (const { value: shape } of BLANK_SHAPES) {
      for (const { width, depth } of BLANK_SIZES) {
        const board = dressBlank(field(), { ...bare, width, depth, shape }, 1);
        expect([board.width, board.depth]).toEqual([width, depth]);
        for (const layer of [board.ground, board.height]) expect(layer).toHaveLength(width * depth);
      }
    }
  });

  it('cuts corners off round boards and leaves the middle', () => {
    const board = dressBlank(field(), { ...bare, shape: 'round' }, 1);
    expect(board.ground[0]).toBe(VOID);
    expect(board.ground[cellIndex(board, 14, 10)]).not.toBe(VOID);
  });

  it('draws every feature on every shape, the same each time', () => {
    for (const { value: shape } of BLANK_SHAPES) {
      for (const { id } of BLANK_FEATURES) {
        const options: BlankOptions = { ...bare, shape, features: [id], growth: 'some' };
        const one = dressBlank(field(), options, 7);
        const plain = dressBlank(field(), { ...options, features: [] }, 7);
        expect([one.ground, one.height], `${shape} ${id}`).not.toEqual([plain.ground, plain.height]);
        expect(dressBlank(field(), options, 7).ground).toEqual(one.ground);
      }
    }
  });

  it('keeps things on the ground', () => {
    const board = dressBlank(field(), { ...bare, shape: 'sky', growth: 'much' }, 3);
    expect(Object.keys(board.props).length).toBeGreaterThan(5);
    for (const prop of Object.values(board.props)) expect(board.ground[cellIndex(board, Math.floor(prop.x), Math.floor(prop.z))]).not.toBe(VOID);
    expect(count(board, VOID)).toBeGreaterThan(0);
  });
});
