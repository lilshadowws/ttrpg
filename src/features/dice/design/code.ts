/** A design as one line of text, to paste into a chat. Pictures stay at home, because they would make it endless. */
import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import { cleanLook, cleanTray, type CollectionLook } from './clean';
import type { DiceCollection, DiceTray, DieDesign, FaceMark, TrayDesign } from './types';

const HEAD = { dice: 'DICE1.', tray: 'TRAY1.' } as const;
/** No real design comes near this. */
const LONGEST = 20_000;

export type Shared = { kind: 'dice'; name: string; look: CollectionLook } | { kind: 'tray'; name: string; design: TrayDesign };

const noPicture = (key: string, value: unknown): unknown => ((value as FaceMark | null)?.kind === 'image' ? (key === 'emblem' ? { kind: 'none' } : undefined) : value);

function pack(head: string, value: unknown): string {
  const bytes = deflateSync(strToU8(JSON.stringify(value, noPicture)), { level: 9 });
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return head + btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const diceCode = ({ name, design, slots, cuts, percentile }: DiceCollection): string => pack(HEAD.dice, { name, design, slots, cuts, percentile });
export const trayCode = ({ name, design }: DiceTray): string => pack(HEAD.tray, { name, design });

/** Reads a code. null when it is none, or a broken one. */
export function readCode(text: string): Shared | null {
  const code = text.replace(/\s+/g, '');
  const kind = code.startsWith(HEAD.dice) ? 'dice' : code.startsWith(HEAD.tray) ? 'tray' : null;
  if (!kind || code.length > LONGEST) return null;
  try {
    const raw = atob(code.slice(HEAD[kind].length).replace(/-/g, '+').replace(/_/g, '/'));
    const value = JSON.parse(strFromU8(inflateSync(Uint8Array.from(raw, (c) => c.charCodeAt(0))))) as { name?: unknown; design?: Partial<DieDesign> };
    const name = typeof value.name === 'string' && value.name.trim() ? value.name.trim().slice(0, 60) : kind === 'dice' ? 'Dice from a friend' : 'Tray from a friend';
    return kind === 'dice' ? { kind, name, look: cleanLook(value) } : { kind, name, design: cleanTray(value.design) };
  } catch {
    return null;
  }
}
