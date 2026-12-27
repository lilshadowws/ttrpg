/**
 * COLOUR GRADING
 * The last step: exposure, white balance, film curve, contrast, saturation, tinted shadows and
 * highlights, vignette and a little grain. Each game and mood has its own look.
 */
export interface Grade {
  exposure: number;
  /** -1 cool to 1 warm. */
  temperature: number;
  /** -1 green to 1 magenta. */
  tint: number;
  contrast: number;
  saturation: number;
  /** Colour pushed into the dark and the bright parts, with its strength. */
  shadows: string;
  shadowAmount: number;
  highlights: string;
  highlightAmount: number;
  /** Lifts the darkest tones. */
  lift: number;
  vignette: number;
  grain: number;
  /** Film curve: 0 neutral keeps colours as they are, 1 filmic rolls off softly and adds punch. */
  filmic: number;
}

const base: Grade = {
  exposure: 1,
  temperature: 0,
  tint: 0,
  contrast: 1.04,
  saturation: 1.06,
  shadows: '#000000',
  shadowAmount: 0,
  highlights: '#ffffff',
  highlightAmount: 0,
  lift: 0,
  vignette: 0.28,
  grain: 0.012,
  filmic: 0.55,
};

export const GRADES = {
  neutral: { ...base, vignette: 0.12, grain: 0, filmic: 0.2, contrast: 1, saturation: 1 },
  /** Candles and old wood. */
  tavern: {
    ...base, temperature: 0.16, contrast: 1.07, shadows: '#2b1a3d', shadowAmount: 0.16, highlights: '#ffd9a0', highlightAmount: 0.16,
  },
  dungeon: {
    ...base, exposure: 1.05, temperature: -0.05, contrast: 1.12, saturation: 0.95, shadows: '#0f2438', shadowAmount: 0.24,
    highlights: '#ffcf94', highlightAmount: 0.16, vignette: 0.42,
  },
  daylight: { ...base, temperature: 0.04, contrast: 1.03, saturation: 1.1, highlights: '#fff3d6', highlightAmount: 0.08, vignette: 0.18 },
  /** Daggerheart: violet shadow against gold. */
  hopeFear: {
    ...base, contrast: 1.08, saturation: 1.12, shadows: '#3b1d6e', shadowAmount: 0.22, highlights: '#ffdf9b', highlightAmount: 0.18, vignette: 0.34,
  },
  /** Twilight Sword: teal dusk with a peach sky. */
  twilight: {
    ...base, exposure: 1.08, temperature: -0.04, saturation: 1.16, shadows: '#0e4a5c', shadowAmount: 0.22, highlights: '#ffc3a1', highlightAmount: 0.2,
  },
  moonlight: {
    ...base, exposure: 1.1, temperature: -0.22, contrast: 1.08, saturation: 0.88, shadows: '#10214a', shadowAmount: 0.26, highlights: '#cfe4ff',
    highlightAmount: 0.14, vignette: 0.4,
  },
  ember: {
    ...base, temperature: 0.22, contrast: 1.14, saturation: 1.08, shadows: '#3a0f16', shadowAmount: 0.24, highlights: '#ffb36b', highlightAmount: 0.18,
    vignette: 0.42,
  },
  frost: {
    ...base, exposure: 1.02, temperature: -0.16, contrast: 1.04, saturation: 0.95, shadows: '#1c3f66', shadowAmount: 0.16, highlights: '#f0fbff',
    highlightAmount: 0.12,
  },
} as const satisfies Record<string, Grade>;

export type GradeName = keyof typeof GRADES;

export function mixGrade(a: Grade, b: Partial<Grade>): Grade {
  return { ...a, ...b };
}
