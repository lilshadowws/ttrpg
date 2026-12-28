/** The sky over a board, from its time of day and its weather. Underground there is none. */

import type { MoodName, SkyLook } from '@/three';
import { mood } from '@/three';
import type { Board } from '../model/types';

export function skyFor(board: Board, name: MoodName): SkyLook | null {
  const { time, weather, table } = board.ambience;
  const { key, fog, fill } = mood(name);
  // The horizon has the colour of the haze, so that the table fades into it without an edge.
  const horizon = fog?.color ?? '#c3d9e6';
  if (table === 'stars') return { top: '#05031a', horizon: '#1d1140', below: '#120a30', sun: { color: '#ffe0a8', from: key.from, power: 9, size: 0.02 }, glow: '#4a2a86', glowPower: 0.5, clouds: 0.3, cloudLight: '#5a3aa8', cloudDark: '#160c33', stars: 1 };
  if (time === 'underground' || name === 'astral') return null;
  const grey = weather === 'rain' || weather === 'storm' || weather === 'mist' || weather === 'snow' || weather === 'ash' || weather === 'sand';
  const clouds = weather === 'storm' ? 1 : grey ? 0.85 : 0.42;
  if (time === 'night') {
    const ember = name === 'volcano';
    return {
      top: ember ? '#12060a' : '#050b1f', horizon, below: fill.ground,
      sun: { color: '#cfe0ff', from: key.from, power: grey ? 2 : 14, size: 0.035 },
      clouds: clouds * 0.9, cloudLight: ember ? '#5a2418' : '#33476e', cloudDark: ember ? '#1c0a0a' : '#0c1428', stars: grey ? 0 : 0.9,
    };
  }
  if (time === 'dawn' || time === 'dusk') {
    const dusk = time === 'dusk';
    return {
      top: dusk ? '#26386e' : '#46709f', horizon, below: fill.ground,
      sun: { color: dusk ? '#ff9a5a' : '#ffc58a', from: [key.from[0], 2.4, key.from[2]], power: grey ? 6 : 32, size: 0.045 },
      glow: dusk ? '#ff7a3c' : '#ffb27a', glowPower: grey ? 0.25 : 0.8,
      clouds, cloudLight: dusk ? '#e8967c' : '#f6cfb4', cloudDark: dusk ? '#4a3f66' : '#7a7690', stars: dusk && !grey ? 0.25 : 0,
    };
  }
  if (name === 'volcano') return { top: '#3a1a1a', horizon, below: '#5a2010', sun: { color: '#ffb27a', from: key.from, power: 12 }, glow: '#ff5a1a', glowPower: 0.5, clouds: 0.8, cloudLight: '#8a4a34', cloudDark: '#2a1210' };
  return {
    top: grey ? '#77858f' : name === 'snow' ? '#6d9bc9' : '#3f7fc4', horizon, below: fill.ground,
    sun: { color: '#fff3dc', from: key.from, power: grey ? 4 : 40 },
    clouds, cloudLight: grey ? '#c3cbd1' : '#ffffff', cloudDark: weather === 'storm' ? '#454e58' : grey ? '#7c8790' : '#93a5b8',
  };
}

/** How much the air itself shines where the sun comes through. */
export function shaftsFor(board: Board, name: MoodName): { strength: number; settle: number; top: number } | null {
  const { time, weather } = board.ambience;
  if (time === 'underground') return weather === 'mist' ? { strength: 0.5, settle: 0.7, top: 4 } : null;
  if (weather === 'mist') return { strength: time === 'day' ? 0.75 : 0.9, settle: 0.5, top: 6 };
  if (weather === 'rain' || weather === 'storm' || weather === 'snow') return null;
  if (name === 'forest') return { strength: 0.2, settle: 0.12, top: 7 };
  if (time === 'dawn' || time === 'dusk') return { strength: 0.25, settle: 0.22, top: 7 };
  if (time === 'night') return { strength: 0.13, settle: 0.25, top: 6 };
  return { strength: 0.06, settle: 0.12, top: 7 };
}
