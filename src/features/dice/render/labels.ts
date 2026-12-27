/** What stands on each face of a die. */
import type { DieDesign, FaceMark, NumeralId } from '../design/types';

/** Dice whose faces are not simply 1, 2, 3 … */
export type FaceKind = 'number' | 'tens' | 'ones' | 'fate' | 'faces';

export type FacePrint =
  | { kind: 'text'; text: string; underline?: boolean }
  | { kind: 'runes'; text: string }
  | { kind: 'pips'; count: number }
  | { kind: 'icon'; icon: string }
  | { kind: 'image'; asset: string }
  | { kind: 'none' };

export interface FaceOptions {
  sides: number;
  kind: FaceKind;
  /** Print of every face, for dice from a formula such as d{hit,miss}. */
  faces?: readonly string[];
  design: Pick<DieDesign, 'numerals' | 'faces'>;
}

const ROMAN: [number, string][] = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
  [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

export function roman(value: number): string {
  if (value === 0) return '0';
  let rest = value;
  let text = '';
  for (const [size, letters] of ROMAN) {
    while (rest >= size) {
      text += letters;
      rest -= size;
    }
  }
  return text;
}

/**
 * The nineteen runes that stood for the golden numbers 1 to 19 on Scandinavian rune calendars,
 * and one more for twenty.
 */
const GOLDEN = ['ᚠ', 'ᚢ', 'ᚦ', 'ᚬ', 'ᚱ', 'ᚴ', 'ᚼ', 'ᚾ', 'ᛁ', 'ᛅ', 'ᛋ', 'ᛏ', 'ᛒ', 'ᛚ', 'ᛘ', 'ᛦ', 'ᛮ', 'ᛯ', 'ᛰ', 'ᛟ'];

export function runic(value: number): string {
  if (value <= 0) return 'ᛜ';
  if (value <= 20) return GOLDEN[value - 1];
  const tens = Math.floor(value / 10);
  const ones = value % 10;
  return `${tens >= 10 ? GOLDEN[Math.floor(tens / 10) - 1] : ''}${GOLDEN[(tens % 10 || 10) - 1]}${ones ? GOLDEN[ones - 1] : ''}`;
}

const SMALL = [
  'Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

export function inWords(value: number): string {
  if (value < 20) return SMALL[value];
  if (value < 100) return TENS[Math.floor(value / 10)] + (value % 10 ? `-${SMALL[value % 10].toLowerCase()}` : '');
  return String(value);
}

/** Texts that turn into another text of the same die when they stand on their head. */
const UPSIDE_DOWN = new Set(['6', '9', '66', '99', '68', '89', '86', '98', '16', '91', '19', '61', '18', '81', 'IX', 'XI']);

function textFor(value: number, numerals: NumeralId): FacePrint {
  if (numerals === 'runes') return { kind: 'runes', text: runic(value) };
  if (numerals === 'pips' && value <= 12) return { kind: 'pips', count: value };
  if (numerals === 'words' && value < 100) return { kind: 'text', text: inWords(value) };
  return { kind: 'text', text: numerals === 'roman' ? roman(value) : String(value) };
}

const fromMark = (mark: FaceMark): FacePrint =>
  mark.kind === 'icon'
    ? { kind: 'icon', icon: mark.icon }
    : mark.kind === 'image'
      ? { kind: 'image', asset: mark.asset }
      : mark.text.trim()
        ? { kind: 'text', text: mark.text.trim().slice(0, 14) }
        : { kind: 'none' };

/** The player's own mark for a face, if there is one. */
export function markFor(design: Pick<DieDesign, 'faces'>, sides: number, value: number): FaceMark | undefined {
  const own = design.faces[String(sides)]?.[String(value)];
  if (own) return own;
  const any = design.faces.any;
  if (value === sides && any?.max) return any.max;
  if (value === 1 && any?.min) return any.min;
  return undefined;
}

export function facePrint(value: number, options: FaceOptions): FacePrint {
  const { sides, kind, design } = options;
  if (kind === 'faces') {
    const text = options.faces?.[value - 1] ?? String(value);
    return text === '' ? { kind: 'none' } : { kind: 'text', text: text.slice(0, 14) };
  }
  if (kind === 'fate') {
    // Two faces of each. The blank one stays blank.
    return value === 2 ? { kind: 'none' } : { kind: 'text', text: value === 1 ? '−' : '+' };
  }
  if (kind === 'tens') {
    const n = (value % 10) * 10;
    return design.numerals === 'digits' || design.numerals === 'pips' || n === 0
      ? { kind: 'text', text: n === 0 ? '00' : String(n) }
      : textFor(n, design.numerals);
  }
  if (kind === 'ones') {
    const n = value % 10;
    return design.numerals === 'pips' || n === 0 ? { kind: 'text', text: String(n), underline: n === 6 || n === 9 } : underlined(textFor(n, design.numerals), 10);
  }
  const mark = markFor(design, sides, value);
  if (mark) return fromMark(mark);
  return underlined(textFor(value, design.numerals), sides);
}

function underlined(print: FacePrint, sides: number): FacePrint {
  if (print.kind !== 'text' || sides < 9 || !UPSIDE_DOWN.has(print.text)) return print;
  // Only when the other reading exists on the same die.
  if (/^\d+$/.test(print.text)) {
    const turned = [...print.text].reverse().map((d) => (d === '6' ? '9' : d === '9' ? '6' : d)).join('');
    if (Number(turned) > sides) return print;
  }
  return { ...print, underline: true };
}

/** Where the dots go, each as x and y from -1 to 1. */
export function pipPlaces(count: number): [number, number][] {
  const a = 0.62;
  const middle: [number, number][] = [[0, 0]];
  const two: [number, number][] = [[-a, a], [a, -a]];
  const four: [number, number][] = [...two, [a, a], [-a, -a]];
  const six: [number, number][] = [...four, [-a, 0], [a, 0]];
  switch (count) {
    case 1: return middle;
    case 2: return two;
    case 3: return [...two, ...middle];
    case 4: return four;
    case 5: return [...four, ...middle];
    case 6: return six;
    case 7: return [...six, ...middle];
    case 8: return [...six, [0, a], [0, -a]];
    case 9: return [...six, [0, a], [0, -a], ...middle];
    default: {
      // Ten to twelve: three columns of three or four.
      const b = 0.78;
      const rows = [b, b / 3, -b / 3, -b];
      const side: [number, number][] = rows.flatMap((y): [number, number][] => [[-0.7, y], [0.7, y]]);
      if (count === 10) return [...side, [0, b * 0.62], [0, -b * 0.62]];
      if (count === 11) return [...side, [0, b * 0.72], [0, 0], [0, -b * 0.72]];
      return [...side, ...rows.map((y): [number, number] => [0, y])];
    }
  }
}
