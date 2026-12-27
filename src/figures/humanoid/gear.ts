import { seeded } from '@/core/random';
import {
  along,
  blade,
  block,
  extrude,
  flipX,
  gem,
  hoop,
  lathe,
  type Look,
  orb,
  place,
  type RawGeometry,
  sheet,
  type Solid,
  spike,
  sweep,
  type V3,
} from '../sculpt';
import { gripPoint, type HandPose } from './body';
import type { Frame } from './frame';
import { mixHex, shade } from './color';
import { cloth, girth, hide, steel } from './outfit';
import type { BackItem, HeldItem, HumanoidLook } from './types';

/** How a thing is carried. The poses use it to decide where the arms go. */
export type Carry =
  | 'empty'
  /** Pointing up and forward from the fist: swords, axes, torches. */
  | 'blade'
  /** Long and heavy: a second hand helps when it is free. */
  | 'heavy'
  /** Stands on the ground. */
  | 'pole'
  | 'bow'
  | 'crossbow'
  | 'shield'
  /** Lies on the open palm. */
  | 'palm'
  /** Hangs below the fist. */
  | 'lamp'
  /** Played in front of the body. */
  | 'lute'
  /** Strapped over the knuckles. */
  | 'claws';

export const CARRY: Record<HeldItem, Carry> = {
  none: 'empty',
  sword: 'blade',
  shortsword: 'blade',
  greatsword: 'heavy',
  rapier: 'blade',
  scimitar: 'blade',
  katana: 'blade',
  dagger: 'blade',
  axe: 'blade',
  greataxe: 'heavy',
  mace: 'blade',
  hammer: 'blade',
  maul: 'heavy',
  flail: 'blade',
  spear: 'pole',
  halberd: 'pole',
  trident: 'pole',
  scythe: 'pole',
  club: 'blade',
  quarterstaff: 'pole',
  'wizard-staff': 'pole',
  'druid-staff': 'pole',
  'holy-staff': 'pole',
  wand: 'blade',
  bow: 'bow',
  crossbow: 'crossbow',
  slingshot: 'blade',
  boomerang: 'blade',
  'round-shield': 'shield',
  'kite-shield': 'shield',
  'tower-shield': 'shield',
  buckler: 'shield',
  book: 'palm',
  orb: 'palm',
  lute: 'lute',
  horn: 'blade',
  torch: 'blade',
  lantern: 'lamp',
  potion: 'blade',
  mug: 'blade',
  flame: 'palm',
  frost: 'palm',
  spark: 'palm',
  claws: 'claws',
  wrench: 'blade',
  fan: 'blade',
  banner: 'pole',
};

export const handFor = (item: HeldItem): HandPose => {
  switch (CARRY[item]) {
    case 'empty':
      return 'open';
    case 'palm':
      return 'cradle';
    case 'claws':
      return 'fist';
    default:
      return 'grip';
  }
};

type Piece = [Look, RawGeometry];

/**
 * Builds a held thing around its grip. +Y is up out of the fist on the thumb's side, +X is where the
 * knuckles point, which is forward when the forearm is raised, and +Z faces the palm's side.
 * Sizes are for an average human.
 */
function item(kind: HeldItem, look: HumanoidLook, reach: number, fine: boolean): Piece[] {
  const g = look.gear;
  const o = look.outfit;
  const out: Piece[] = [];
  const put = (l: Look, geo: RawGeometry) => out.push([l, geo]);
  const shine = Math.max(0, Math.min(1, g.enchanted));
  const metal = steel(o.metal);
  const edge: Look = {
    ...steel(mixHex(mixHex(o.metal, '#ffffff', 0.35), g.magic, shine * 0.55)),
    rough: 0.16,
    glow: shine * 0.45,
  };
  const brass = steel('#c9a227');
  const grip = hide(shade(o.leather, 0.8));
  const wood: Look = { color: '#7a5230', rough: 0.62, tex: 'wood' };
  const magic: Look = { color: g.magic, rough: 0.12, glow: 0.95 };
  const rod = (a: V3, b: V3, r: number, r2 = r, sides = 8) => sweep([a, b], [r, r2], { sides });
  const rune = (length: number, from = 0.05, x = 0) => {
    if (shine > 0.15)
      for (const z of [0.0062, -0.0062])
        put(
          { ...magic, glow: 0.5 + 0.5 * shine },
          place(block([0.007, length, 0.002], 0.0008), [x, from + length / 2, z]),
        );
  };
  const hilt = (guard: number, length: number, pommel = 0.019, above = 0.042) => {
    put(grip, rod([0, -length + above, 0], [0, above, 0], 0.0125, 0.0135));
    put(brass, place(orb(pommel, 7, 10), [0, -length + above - pommel * 0.5, 0]));
    if (guard > 0) {
      put(
        brass,
        sweep(
          [
            [-guard / 2, above + 0.012, 0],
            [-guard * 0.25, above, 0],
            [guard * 0.25, above, 0],
            [guard / 2, above + 0.012, 0],
          ],
          [0.012, 0.011, 0.011, 0.012],
          { sides: 6, steps: 3 },
        ),
      );
    }
    return above;
  };
  const stick = (geo: RawGeometry, y: number, x = 0, z = 0) => place(geo, [x, y, z]);
  const pole = (up: number, down: number, r = 0.0135, l = wood) =>
    put(l, rod([0, -down, 0], [0, up, 0], r, r * 0.94));
  const flames = (at: V3, s: number, color: string) => {
    const rnd = seeded(look.seed + 71);
    const n = fine ? 9 : 5;
    put(
      { color: '#fff0b8', glow: 1, rough: 0.6 },
      place(orb([0.3 * s, 0.42 * s, 0.3 * s], 7, 9), at),
    );
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd();
      const h = s * (0.9 + rnd() * 0.9);
      const c: V3 = [at[0] + Math.cos(a) * 0.2 * s, at[1] - 0.2 * s, at[2] + Math.sin(a) * 0.2 * s];
      put(
        { color: i % 2 ? color : mixHex(color, '#fff0b8', 0.45), glow: 1, rough: 0.7 },
        sweep(
          [
            c,
            [c[0] + Math.cos(a) * 0.24 * s, c[1] + h * 0.45, c[2] + Math.sin(a) * 0.24 * s],
            [at[0] + Math.cos(a + 0.7) * 0.1 * s, at[1] + h, at[2] + Math.sin(a + 0.7) * 0.1 * s],
          ],
          [0.2 * s, 0.17 * s, 0.012 * s],
          { sides: 6, steps: 4 },
        ),
      );
    }
  };
  const axeHead = (s: number): RawGeometry =>
    extrude(
      [
        [-0.012, 0.03],
        [0.03, 0.026],
        [0.085, 0.068],
        [0.108, 0.03],
        [0.114, -0.012],
        [0.106, -0.058],
        [0.08, -0.092],
        [0.034, -0.03],
        [-0.012, -0.03],
      ].map(([x, y]) => [x! * s, y! * s] as const),
      0.02 * s,
      0.006 * s,
    );

  switch (kind) {
    case 'none':
      break;
    case 'sword':
      put(edge, stick(blade(0.5, 0.044, 0.013), hilt(0.15, 0.12)));
      rune(0.3);
      break;
    case 'shortsword':
      put(edge, stick(blade(0.33, 0.046, 0.013, { taper: 0.9 }), hilt(0.1, 0.105)));
      rune(0.2);
      break;
    case 'dagger':
      put(edge, stick(blade(0.19, 0.032, 0.01), hilt(0.07, 0.092, 0.014)));
      rune(0.1);
      break;
    case 'greatsword':
      put(edge, stick(blade(0.8, 0.066, 0.017, { taper: 0.82 }), hilt(0.23, 0.24, 0.024)));
      rune(0.5);
      break;
    case 'rapier': {
      const y = hilt(0.13, 0.11, 0.015);
      put(edge, stick(blade(0.6, 0.02, 0.011, { taper: 0.5, tip: 0.05 }), y));
      put(
        brass,
        place(
          lathe(
            [
              [0.006, 0.004],
              [0.034, 0.008],
              [0.046, 0.024],
              [0.043, 0.024],
              [0.03, 0.013],
              [0.006, 0.01],
            ],
            fine ? 18 : 10,
          ),
          [0, y - 0.004, 0],
          [Math.PI, 0, 0],
        ),
      );
      put(
        brass,
        sweep(
          [
            [0.03, y, 0],
            [0.05, y - 0.05, 0],
            [0.012, -0.066, 0],
          ],
          [0.004, 0.004, 0.004],
          { sides: 5, steps: 5 },
        ),
      );
      break;
    }
    case 'scimitar':
      put(
        edge,
        stick(
          blade(0.48, 0.056, 0.012, {
            curve: -0.13,
            taper: 1.12,
            oneEdge: true,
            tip: 0.1,
            rings: 12,
          }),
          hilt(0.12, 0.11),
        ),
      );
      break;
    case 'katana': {
      const y = 0.05;
      put(hide('#22232b'), rod([0, -0.13, 0], [0, y, 0], 0.0125));
      for (let i = 0; i < 7; i++)
        put(
          { color: '#e9e2cf', rough: 0.7 },
          place(gem(0.009, 0.012, 4, 0.5), [0, -0.11 + i * 0.022, 0.011]),
        );
      put(
        brass,
        stick(
          lathe(
            [
              [0.004, 0],
              [0.034, 0],
              [0.034, 0.008],
              [0.004, 0.008],
            ],
            14,
          ),
          y,
        ),
      );
      put(
        edge,
        stick(
          blade(0.6, 0.032, 0.011, {
            curve: -0.07,
            taper: 0.9,
            oneEdge: true,
            tip: 0.045,
            rings: 12,
          }),
          y,
        ),
      );
      break;
    }
    case 'axe':
      put(wood, rod([0, -0.13, 0], [0, 0.34, 0], 0.013, 0.012));
      put(edge, place(axeHead(1), [0.008, 0.29, 0]));
      put(metal, place(block([0.034, 0.07, 0.034], 0.006), [0, 0.29, 0]));
      rune(0, 0.29, 0.07);
      break;
    case 'greataxe':
      put(wood, rod([0, -0.32, 0], [0, 0.56, 0], 0.015, 0.014));
      put(edge, place(axeHead(1.55), [0.01, 0.46, 0]));
      put(edge, place(flipX(axeHead(1.55)), [-0.01, 0.46, 0]));
      put(metal, place(block([0.044, 0.11, 0.044], 0.008), [0, 0.46, 0]));
      put(metal, spike([0, 0.56, 0], [0, 0.66, 0], 0.016));
      break;
    case 'mace': {
      put(wood, rod([0, -0.1, 0], [0, 0.28, 0], 0.0125));
      put(metal, place(orb([0.03, 0.045, 0.03], 7, 10), [0, 0.32, 0]));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        put(
          edge,
          place(
            extrude(
              [
                [0.012, -0.052],
                [0.05, -0.022],
                [0.058, 0.012],
                [0.026, 0.056],
                [0.008, 0.052],
              ],
              0.013,
              0.003,
            ),
            [0, 0.32, 0],
            [0, a, 0],
          ),
        );
      }
      put(brass, stick(hoop(0.014, 0.006, 12, 5), 0.268));
      put(brass, place(orb(0.017, 6, 8), [0, -0.105, 0]));
      break;
    }
    case 'hammer':
      put(wood, rod([0, -0.12, 0], [0, 0.32, 0], 0.0135));
      put(edge, place(block([0.15, 0.072, 0.066], 0.012), [0.022, 0.31, 0]));
      put(metal, along(gem(0.028, 0.09, 4, 0.1), [-0.05, 0.31, 0], [-0.12, 0.31, 0]));
      put(brass, place(block([0.036, 0.09, 0.076], 0.006), [0, 0.31, 0]));
      break;
    case 'maul':
      put(wood, rod([0, -0.3, 0], [0, 0.5, 0], 0.0165));
      put(edge, place(block([0.25, 0.13, 0.12], 0.016), [0, 0.47, 0]));
      for (const x of [-0.085, 0.085])
        put(brass, place(block([0.022, 0.142, 0.132], 0.006), [x, 0.47, 0]));
      break;
    case 'flail': {
      put(wood, rod([0, -0.12, 0], [0, 0.26, 0], 0.0135));
      put(brass, stick(hoop(0.014, 0.006, 12, 5), 0.25));
      let at: V3 = [0.012, 0.27, 0];
      for (let i = 0; i < 5; i++) {
        const next: V3 = [at[0] + 0.024 - i * 0.004, at[1] + 0.004 - i * 0.012, 0];
        put(
          metal,
          place(
            hoop(0.013, 0.004, 10, 5),
            [(at[0] + next[0]) / 2, (at[1] + next[1]) / 2, 0],
            [i % 2 ? Math.PI / 2 : 0, 0, -0.4 * i],
          ),
        );
        at = next;
      }
      const c: V3 = [at[0] + 0.03, at[1] - 0.034, 0];
      put(edge, place(orb(0.04, 8, 10), c));
      for (const d of [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
        [0.6, 0.6, 0.6],
        [-0.6, -0.6, 0.6],
        [0.6, -0.6, -0.6],
        [-0.6, 0.6, -0.6],
      ] as const)
        put(
          edge,
          spike(
            [c[0] + d[0] * 0.034, c[1] + d[1] * 0.034, c[2] + d[2] * 0.034],
            [c[0] + d[0] * 0.07, c[1] + d[1] * 0.07, c[2] + d[2] * 0.07],
            0.012,
            5,
          ),
        );
      break;
    }
    case 'spear':
      pole(0.52, reach);
      put(edge, stick(blade(0.19, 0.058, 0.016, { taper: 0.5, tip: 0.12, rings: 4 }), 0.52));
      put(brass, stick(hoop(0.015, 0.006, 12, 5), 0.52));
      put(
        cloth(o.second),
        sweep(
          [
            [0.012, 0.5, 0],
            [0.05, 0.43, 0.01],
            [0.045, 0.35, 0.02],
          ],
          [0.01, 0.022, 0.004],
          { sides: 5, steps: 4, flat: 0.4 },
        ),
      );
      rune(0.1, 0.54);
      break;
    case 'trident':
      pole(0.5, reach);
      put(edge, stick(blade(0.22, 0.026, 0.014, { taper: 0.9 }), 0.5));
      for (const m of [1, -1]) {
        put(
          metal,
          sweep(
            [
              [0, 0.5, 0],
              [m * 0.055, 0.52, 0],
              [m * 0.062, 0.58, 0],
            ],
            [0.01, 0.01, 0.009],
            { sides: 6, steps: 4 },
          ),
        );
        put(edge, place(blade(0.14, 0.024, 0.013, { taper: 0.9 }), [m * 0.062, 0.57, 0]));
      }
      break;
    case 'halberd':
      pole(0.6, reach);
      put(edge, place(axeHead(1.2), [0.006, 0.52, 0]));
      put(metal, along(gem(0.02, 0.11, 4, 0.1), [-0.01, 0.52, 0], [-0.12, 0.5, 0]));
      put(edge, stick(blade(0.18, 0.034, 0.014, { tip: 0.1 }), 0.6));
      put(metal, place(block([0.036, 0.12, 0.036], 0.006), [0, 0.52, 0]));
      break;
    case 'scythe':
      pole(0.58, reach);
      put(
        edge,
        place(
          blade(0.44, 0.07, 0.012, {
            curve: -0.16,
            taper: 0.5,
            oneEdge: true,
            tip: 0.16,
            rings: 12,
          }),
          [0, 0.56, 0],
          [0, 0, -Math.PI / 2 - 0.12],
        ),
      );
      put(metal, place(block([0.04, 0.08, 0.036], 0.006), [0, 0.56, 0]));
      put(wood, rod([0, -0.16, 0], [0.09, -0.15, 0], 0.01));
      break;
    case 'club':
      put(
        wood,
        sweep(
          [
            [0, -0.1, 0],
            [0.004, 0.1, 0],
            [-0.006, 0.28, 0],
            [0.004, 0.36, 0],
          ],
          [0.0135, 0.018, 0.04, 0.03],
          { sides: 9, steps: 4 },
        ),
      );
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4;
        const y = 0.22 + (i % 4) * 0.035;
        put(
          metal,
          spike(
            [Math.cos(a) * 0.028, y, Math.sin(a) * 0.028],
            [Math.cos(a) * 0.056, y + 0.006, Math.sin(a) * 0.056],
            0.009,
            5,
          ),
        );
      }
      break;
    case 'quarterstaff':
      pole(0.6, reach, 0.0155);
      put(metal, rod([0, 0.54, 0], [0, 0.61, 0], 0.0185));
      put(metal, rod([0, -reach, 0], [0, -reach + 0.07, 0], 0.0185));
      put(grip, rod([0, -0.07, 0], [0, 0.09, 0], 0.0172));
      break;
    case 'wizard-staff': {
      put(
        wood,
        sweep(
          [
            [0.004, -reach, 0],
            [-0.008, -reach * 0.4, 0.004],
            [0, 0, 0],
            [0.012, 0.3, -0.004],
            [0, 0.52, 0],
          ],
          [0.014, 0.0145, 0.0145, 0.017, 0.022],
          { sides: 7, steps: 5 },
        ),
      );
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        put(
          wood,
          sweep(
            [
              [Math.cos(a) * 0.012, 0.5, Math.sin(a) * 0.012],
              [Math.cos(a) * 0.056, 0.57, Math.sin(a) * 0.056],
              [Math.cos(a) * 0.05, 0.65, Math.sin(a) * 0.05],
              [Math.cos(a) * 0.02, 0.7, Math.sin(a) * 0.02],
            ],
            [0.012, 0.01, 0.008, 0.003],
            { sides: 6, steps: 3 },
          ),
        );
      }
      put(magic, stick(gem(0.038, 0.12, 6, 0.42), 0.61));
      put(brass, stick(hoop(0.018, 0.006, 12, 5), 0.42));
      break;
    }
    case 'druid-staff': {
      put(
        { ...wood, color: '#6b4a2b', tex: 'bark' },
        sweep(
          [
            [0.006, -reach, 0],
            [-0.012, -reach * 0.4, 0.004],
            [0, 0, 0],
            [0.02, 0.3, -0.004],
            [-0.008, 0.5, 0],
            [0.045, 0.62, 0],
            [0.09, 0.56, 0],
            [0.07, 0.5, 0],
            [0.048, 0.53, 0],
          ],
          [0.013, 0.015, 0.015, 0.018, 0.018, 0.015, 0.012, 0.009, 0.005],
          { sides: 7, steps: 5 },
        ),
      );
      for (let i = 0; i < (fine ? 8 : 5); i++) {
        const y = 0.28 + i * 0.042;
        const a = i * 2.2;
        const b: V3 = [0.01 + Math.cos(a) * 0.014, y, Math.sin(a) * 0.014];
        put(
          { color: i % 2 ? '#6fa044' : '#8cbf55', rough: 0.6 },
          sweep(
            [
              b,
              [b[0] + Math.cos(a) * 0.035, y + 0.018, b[2] + Math.sin(a) * 0.035],
              [b[0] + Math.cos(a) * 0.066, y + 0.008, b[2] + Math.sin(a) * 0.066],
            ],
            [0.004, 0.018, 0.002],
            { sides: 5, steps: 3, flat: 0.25, up: [0, 1, 0] },
          ),
        );
      }
      put(magic, place(orb(0.021, 7, 9), [0.05, 0.575, 0]));
      break;
    }
    case 'holy-staff':
      pole(0.5, reach, 0.0135, { ...brass, color: '#d8b13c' });
      put(brass, place(hoop(0.066, 0.009, 28, 7), [0, 0.6, 0], [Math.PI / 2, 0, 0]));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        put(
          brass,
          spike(
            [Math.cos(a) * 0.07, 0.6 + Math.sin(a) * 0.07, 0],
            [Math.cos(a) * 0.112, 0.6 + Math.sin(a) * 0.112, 0],
            0.01,
            4,
          ),
        );
      }
      put(magic, place(orb(0.03, 9, 12), [0, 0.6, 0]));
      put(cloth('#f4efe2'), stick(rod([0, -0.05, 0], [0, 0.08, 0], 0.0155), 0));
      break;
    case 'wand':
      put(
        wood,
        sweep(
          [
            [0, -0.06, 0],
            [0, 0.03, 0],
            [0.004, 0.2, 0],
          ],
          [0.011, 0.009, 0.005],
          { sides: 7, steps: 3 },
        ),
      );
      put(brass, stick(hoop(0.01, 0.004, 10, 5), 0.03));
      put(magic, place(orb(0.0135, 7, 9), [0.004, 0.208, 0]));
      break;
    case 'bow': {
      const pts: V3[] = [
        [0.02, -0.46, 0],
        [-0.012, -0.4, 0],
        [0.028, -0.2, 0],
        [0, 0, 0],
        [0.028, 0.2, 0],
        [-0.012, 0.4, 0],
        [0.02, 0.46, 0],
      ];
      put(
        wood,
        sweep(pts, [0.006, 0.0105, 0.014, 0.0165, 0.014, 0.0105, 0.006], {
          sides: 7,
          steps: 5,
          flat: 1.5,
        }),
      );
      put(grip, rod([0, -0.05, 0], [0, 0.05, 0], 0.0185));
      put(
        { color: '#efe8d6', rough: 0.7 },
        rod([0.004, -0.444, 0], [0.004, 0.444, 0], 0.0025, 0.0025, 4),
      );
      for (const y of [0.24, -0.24]) put(brass, place(hoop(0.014, 0.005, 10, 5), [0.022, y, 0]));
      break;
    }
    case 'crossbow':
      put(wood, place(block([0.34, 0.034, 0.03], 0.007), [0.1, 0.045, 0]));
      put(
        wood,
        sweep(
          [
            [-0.04, 0.045, 0],
            [-0.13, 0.03, 0],
          ],
          [0.018, 0.026],
          { sides: 6 },
        ),
      );
      put(wood, rod([0, -0.035, 0], [0.008, 0.04, 0], 0.0135));
      put(
        metal,
        sweep(
          [
            [0.2, 0.06, -0.19],
            [0.24, 0.06, -0.1],
            [0.262, 0.06, 0],
            [0.24, 0.06, 0.1],
            [0.2, 0.06, 0.19],
          ],
          [0.006, 0.011, 0.013, 0.011, 0.006],
          { sides: 6, steps: 4 },
        ),
      );
      put(
        { color: '#efe8d6', rough: 0.7 },
        sweep(
          [
            [0.2, 0.066, -0.188],
            [0.05, 0.066, 0],
            [0.2, 0.066, 0.188],
          ],
          [0.0025, 0.0025, 0.0025],
          { sides: 4, steps: 1 },
        ),
      );
      put(edge, along(gem(0.009, 0.05, 4, 0.2), [0.27, 0.068, 0], [0.33, 0.068, 0]));
      put(wood, rod([0.05, 0.068, 0], [0.27, 0.068, 0], 0.0045));
      break;
    case 'slingshot':
      put(wood, rod([0, -0.07, 0], [0, 0.06, 0], 0.014));
      for (const m of [1, -1]) {
        put(
          wood,
          sweep(
            [
              [0, 0.05, 0],
              [0, 0.09, m * 0.04],
              [0, 0.16, m * 0.052],
            ],
            [0.013, 0.012, 0.01],
            { sides: 6, steps: 4 },
          ),
        );
        put(
          { color: '#3a2a22', rough: 0.6 },
          sweep(
            [
              [0, 0.15, m * 0.052],
              [-0.05, 0.12, m * 0.026],
              [-0.07, 0.11, 0],
            ],
            [0.004, 0.0035, 0.004],
            { sides: 5, steps: 3 },
          ),
        );
      }
      put(grip, place(block([0.01, 0.026, 0.034], 0.004), [-0.072, 0.11, 0]));
      break;
    case 'boomerang':
      put(
        wood,
        sweep(
          [
            [-0.12, 0.24, 0],
            [-0.05, 0.16, 0],
            [0.01, 0.04, 0],
            [0, -0.06, 0],
          ],
          [0.012, 0.024, 0.026, 0.014],
          { sides: 6, steps: 5, flat: 0.4, up: [0, 0, 1] },
        ),
      );
      put(
        { color: o.second, rough: 0.6 },
        sweep(
          [
            [-0.05, 0.162, 0.002],
            [-0.03, 0.132, 0.002],
          ],
          [0.026, 0.027],
          { sides: 6, flat: 0.42, up: [0, 0, 1] },
        ),
      );
      break;
    case 'round-shield':
    case 'buckler': {
      const R = kind === 'buckler' ? 0.12 : 0.21;
      const face = steel(o.metal);
      const wide = fine ? 28 : 16;
      const s = (geo: RawGeometry): RawGeometry => place(geo, [0, 0, -0.045], [-Math.PI / 2, 0, 0]);
      put(
        kind === 'buckler' ? face : { color: o.primary, rough: 0.62, tex: 'wood' },
        s(
          lathe(
            [
              [0, 0.03],
              [R * 0.5, 0.026],
              [R * 0.92, 0.008],
              [R * 0.94, -0.006],
              [R * 0.5, 0.012],
              [0, 0.016],
            ].reverse() as [number, number][],
            wide,
          ),
        ),
      );
      if (kind === 'round-shield') {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          put(
            { color: o.second, rough: 0.6, tex: 'wood' },
            s(
              sweep(
                [
                  [Math.cos(a) * 0.05, 0.03, Math.sin(a) * 0.05],
                  [Math.cos(a) * R * 0.55, 0.027, Math.sin(a) * R * 0.55],
                  [Math.cos(a) * R * 0.9, 0.012, Math.sin(a) * R * 0.9],
                ],
                [0.012, 0.03, 0.05],
                { sides: 6, steps: 3, flat: 0.16, up: [0, 1, 0] },
              ),
            ),
          );
        }
      }
      put(face, s(place(hoop(R * 0.95, 0.0125, wide + 8, 7), [0, 0.002, 0])));
      put(
        brass,
        s(
          lathe(
            [
              [0.05, 0.022],
              [0.047, 0.04],
              [0.03, 0.056],
              [0, 0.062],
            ],
            fine ? 16 : 10,
          ),
        ),
      );
      if (fine)
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          put(
            brass,
            s(place(orb(0.0075, 4, 6), [Math.cos(a) * R * 0.95, 0.012, Math.sin(a) * R * 0.95])),
          );
        }
      break;
    }
    case 'kite-shield':
    case 'tower-shield': {
      const kite = kind === 'kite-shield';
      const w = kite ? 0.165 : 0.185;
      const top = kite ? 0.2 : 0.3;
      const low = kite ? -0.34 : -0.34;
      const edgeAt = (y: number) => {
        if (!kite) return w * (1 - 0.06 * Math.abs(y / 0.3) ** 4);
        const t = (y - low) / (top - low);
        return (
          w *
          Math.min(1, (t * 1.75) ** 0.62) *
          (t > 0.9 ? Math.sqrt(1 - ((t - 0.9) / 0.1) ** 2 * 0.24) : 1)
        );
      };
      const face = (lift: number, inset: number, u: number, v: number): V3 => {
        const y = top - inset - (top - low - inset * 2) * v;
        const x = (0.5 - u) * 2 * Math.max(0, edgeAt(y) - inset);
        return [x, y, -(0.03 + 0.05 * (1 - (x / w) ** 2)) - lift];
      };
      const dyed = (geo: RawGeometry, color: string): Piece => [
        { color, rough: 0.55, tex: kite ? 'metal' : 'wood', metal: 0 },
        geo,
      ];
      out.push(
        dyed(
          sheet((u, v) => face(0.004, 0.014, u, v), fine ? 14 : 8, fine ? 18 : 10, 0.012),
          o.primary,
        ),
      );
      // Emblem stripe or cross in the second colour.
      out.push(
        dyed(
          sheet(
            (u, v) => {
              const p = face(0.009, 0.014, 0.5 + (u - 0.5) * 0.3, v);
              return p;
            },
            4,
            fine ? 18 : 10,
            0.006,
          ),
          o.second,
        ),
      );
      if (kite)
        out.push(
          dyed(
            sheet((u, v) => face(0.0095, 0.014, u, 0.24 + v * 0.13), fine ? 14 : 8, 2, 0.006),
            o.second,
          ),
        );
      const rimPts: V3[] = [];
      const n = fine ? 16 : 9;
      for (let i = 0; i <= n; i++) rimPts.push(face(0.004, 0, 0, i / n));
      for (let i = kite ? n - 1 : n; i >= 0; i--) rimPts.push(face(0.004, 0, 1, i / n));
      for (let i = 1; i < 6; i++) rimPts.push(face(0.004, 0, 1 - i / 6, 0));
      rimPts.push(rimPts[0]!, rimPts[1]!);
      put(
        metal,
        sweep(
          rimPts,
          rimPts.map(() => 0.011),
          { sides: 6, steps: 2, cap: false },
        ),
      );
      put(brass, place(orb([0.036, 0.036, 0.024], 7, 12), [0, kite ? 0.05 : 0, -0.09]));
      break;
    }
    case 'book': {
      // Lies open on the palm.
      const cover = hide(shade(o.second, 0.9));
      for (const m of [1, -1]) {
        put(
          cover,
          place(block([0.17, 0.115, 0.008], 0.002), [0.03, m * 0.06, 0.03], [m * 0.2, 0, 0]),
        );
        put(
          { color: '#f3ead2', rough: 0.9 },
          place(block([0.156, 0.105, 0.016], 0.003), [0.03, m * 0.057, 0.042], [m * 0.16, 0, 0]),
        );
        if (fine)
          for (let i = 0; i < 5; i++)
            put(
              { color: '#5a4a3a', rough: 0.9, glow: shine * 0.4 },
              place(
                block([0.003, 0.07 - (i % 3) * 0.012, 0.001], 0.0004),
                [-0.03 + i * 0.027, m * 0.057, 0.0515],
                [m * 0.16, 0, 0],
              ),
            );
      }
      if (shine > 0.1)
        put(magic, place(gem(0.016, 0.045, 4, 0.5), [0.03, 0, 0.13], [Math.PI / 2, 0, 0]));
      break;
    }
    case 'orb':
      put({ color: g.magic, rough: 0.04, glow: 0.55 }, place(orb(0.056, 14, 18), [0.01, 0, 0.07]));
      put(brass, place(hoop(0.04, 0.007, 18, 6), [0.01, 0, 0.032], [Math.PI / 2, 0, 0]));
      if (fine)
        for (let i = 0; i < 5; i++) {
          const a = i * 1.26;
          put(
            { color: '#ffffff', glow: 1, rough: 0.4 },
            place(gem(0.006, 0.014, 4, 0.5), [
              0.01 + Math.cos(a) * 0.085,
              Math.sin(a) * 0.085,
              0.085 + Math.sin(a * 2) * 0.02,
            ]),
          );
        }
      break;
    case 'lute': {
      // Built with the neck along +Y and the strings facing +Z, the grip at the middle of the body.
      const body: Look = { color: '#a8672f', rough: 0.35, tex: 'wood' };
      put(body, place(orb([0.105, 0.14, 0.066], 12, 18), [0, -0.05, -0.012]));
      put(
        { ...body, color: '#d8a566' },
        place(
          lathe(
            [
              [0, 0],
              [0.96, 0],
              [0.96, 0.06],
              [0, 0.08],
            ],
            fine ? 26 : 14,
          ),
          [0, -0.05, 0.03],
          [Math.PI / 2, 0, 0],
          [0.104, 0.12, 0.139],
        ),
      );
      put(
        { color: '#2a1a10', rough: 0.8 },
        place(
          lathe(
            [
              [0, 0],
              [0.03, 0],
              [0.028, 0.004],
              [0, 0.004],
            ],
            16,
          ),
          [0, -0.01, 0.0375],
          [Math.PI / 2, 0, 0],
        ),
      );
      put(brass, place(hoop(0.032, 0.0035, 18, 5), [0, -0.01, 0.04], [Math.PI / 2, 0, 0]));
      put(wood, place(block([0.032, 0.27, 0.022], 0.005), [0, 0.2, 0.024]));
      put(wood, place(block([0.04, 0.09, 0.018], 0.005), [0, 0.365, 0.002], [-0.62, 0, 0]));
      put(wood, place(block([0.05, 0.012, 0.012], 0.003), [0, -0.12, 0.042]));
      for (let i = 0; i < 4; i++) {
        const x = -0.0105 + i * 0.007;
        put(
          { color: '#f3ecd8', rough: 0.4 },
          rod([x * 1.5, -0.12, 0.05], [x, 0.33, 0.037], 0.0011, 0.0011, 3),
        );
        if (fine)
          put(
            brass,
            place(orb(0.0065, 4, 6), [(i % 2 ? 1 : -1) * 0.028, 0.35 + (i > 1 ? 0.03 : 0), -0.006]),
          );
      }
      break;
    }
    case 'horn':
      put(
        { color: '#e8dcc0', rough: 0.35 },
        sweep(
          [
            [-0.05, -0.05, 0],
            [0, 0, 0],
            [0.03, 0.09, 0],
            [0.12, 0.16, 0],
          ],
          [0.008, 0.015, 0.028, 0.045],
          { sides: 12, steps: 6 },
        ),
      );
      put(brass, along(hoop(0.046, 0.007, 18, 6), [0.12, 0.16, 0], [0.18, 0.18, 0]));
      put(brass, place(orb(0.012, 6, 8), [-0.052, -0.053, 0]));
      break;
    case 'torch':
      put(wood, rod([0, -0.12, 0], [0, 0.2, 0], 0.011, 0.016));
      put(
        metal,
        stick(
          lathe(
            [
              [0.014, 0],
              [0.03, 0.03],
              [0.034, 0.05],
              [0.028, 0.05],
              [0.01, 0.02],
            ],
            12,
          ),
          0.18,
        ),
      );
      flames([0, 0.255, 0], 0.085, '#ff8a2b');
      break;
    case 'lantern': {
      put(
        metal,
        sweep(
          [
            [-0.03, -0.045, 0],
            [-0.034, 0, 0],
            [0, 0.014, 0],
            [0.034, 0, 0],
            [0.03, -0.045, 0],
          ],
          [0.005, 0.005, 0.006, 0.005, 0.005],
          { sides: 5, steps: 4 },
        ),
      );
      const c = -0.13;
      put(
        metal,
        stick(
          lathe(
            [
              [0, 0.082],
              [0.02, 0.08],
              [0.05, 0.05],
              [0.05, 0.042],
              [0, 0.042],
            ],
            8,
          ),
          c,
        ),
      );
      put(
        metal,
        stick(
          lathe(
            [
              [0, -0.07],
              [0.052, -0.07],
              [0.052, -0.055],
              [0, -0.055],
            ],
            8,
          ),
          c,
        ),
      );
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 8;
        put(
          metal,
          rod(
            [Math.cos(a) * 0.044, c - 0.06, Math.sin(a) * 0.044],
            [Math.cos(a) * 0.044, c + 0.05, Math.sin(a) * 0.044],
            0.0045,
            0.0045,
            4,
          ),
        );
      }
      put(
        { color: '#ffc861', glow: 1, rough: 0.5 },
        place(orb([0.03, 0.044, 0.03], 8, 10), [0, c - 0.005, 0]),
      );
      break;
    }
    case 'potion':
      put(
        { color: g.magic, rough: 0.06, glow: 0.45 },
        place(orb([0.038, 0.036, 0.038], 9, 14), [0, 0.02, 0]),
      );
      put(
        { color: '#dff1f2', rough: 0.05 },
        stick(
          lathe(
            [
              [0.03, 0.03],
              [0.014, 0.05],
              [0.0125, 0.08],
              [0.0175, 0.085],
              [0.0175, 0.09],
              [0.01, 0.09],
            ],
            12,
          ),
          0.02,
        ),
      );
      put({ color: '#a97b50', rough: 0.8 }, place(orb([0.012, 0.012, 0.012], 5, 8), [0, 0.115, 0]));
      break;
    case 'mug':
      put(
        { color: '#9a6a3b', rough: 0.6, tex: 'wood' },
        stick(
          lathe(
            [
              [0, -0.045],
              [0.038, -0.045],
              [0.034, 0.05],
              [0.028, 0.05],
              [0.03, 0],
              [0, 0],
            ],
            14,
          ),
          0.01,
          0.055,
        ),
      );
      put(
        { color: '#fff7e4', rough: 0.95 },
        place(orb([0.034, 0.02, 0.034], 7, 12), [0.055, 0.062, 0]),
      );
      for (const y of [-0.02, 0.04])
        put(metal, place(hoop(0.037, 0.004, 14, 5), [0.055, 0.01 + y, 0]));
      put(
        { color: '#9a6a3b', rough: 0.6, tex: 'wood' },
        sweep(
          [
            [0.02, 0.045, 0],
            [-0.006, 0.04, 0],
            [-0.006, -0.02, 0],
            [0.02, -0.025, 0],
          ],
          [0.007, 0.0085, 0.0085, 0.007],
          { sides: 6, steps: 4 },
        ),
      );
      break;
    case 'flame':
      for (const [l, geo] of palmMagic(flames, out)) put(l, geo);
      break;
    case 'frost': {
      const rnd = seeded(look.seed + 73);
      for (let i = 0; i < (fine ? 9 : 5); i++) {
        const a = i * 2.4;
        const lean = i === 0 ? 0 : 0.35 + rnd() * 0.4;
        const h = i === 0 ? 0.15 : 0.07 + rnd() * 0.05;
        const from: V3 = [Math.cos(a) * 0.02, Math.sin(a) * 0.02, 0.04];
        put(
          { color: i % 2 ? '#dff6ff' : mixHex(g.magic, '#bfefff', 0.6), rough: 0.05, glow: 0.4 },
          along(gem(0.017, h, 6, 0.24), from, [
            from[0] + Math.cos(a) * lean,
            from[1] + Math.sin(a) * lean,
            from[2] + 1,
          ]),
        );
      }
      break;
    }
    case 'spark': {
      const rnd = seeded(look.seed + 79);
      put(
        { color: mixHex(g.magic, '#ffffff', 0.5), glow: 1, rough: 0.4 },
        place(orb(0.032, 9, 12), [0.01, 0, 0.09]),
      );
      for (let i = 0; i < (fine ? 7 : 4); i++) {
        const a = i * 0.9 + rnd();
        const b = rnd() * 2 - 1;
        const pts: V3[] = [];
        for (let k = 0; k < 5; k++) {
          const r = 0.03 + k * 0.026;
          pts.push([
            0.01 + Math.cos(a) * r + (rnd() - 0.5) * 0.03,
            Math.sin(a) * r + (rnd() - 0.5) * 0.03,
            0.09 + b * r * 0.8 + (rnd() - 0.5) * 0.03,
          ]);
        }
        put(
          { color: g.magic, glow: 1, rough: 0.5 },
          sweep(pts, [0.006, 0.005, 0.0045, 0.0035, 0.001], { sides: 4, steps: 1 }),
        );
      }
      break;
    }
    case 'claws':
      put(grip, place(block([0.03, 0.09, 0.05], 0.008), [0.02, 0, -0.01]));
      for (const y of [-0.032, 0, 0.032])
        put(
          edge,
          sweep(
            [
              [0.03, y, -0.012],
              [0.12, y * 1.1, -0.02],
              [0.2, y * 1.2, 0.012],
            ],
            [0.0095, 0.0085, 0.001],
            { sides: 5, steps: 4, flat: 0.6 },
          ),
        );
      break;
    case 'wrench':
      put(
        metal,
        sweep(
          [
            [0, -0.12, 0],
            [0, 0.22, 0],
          ],
          [0.016, 0.014],
          { sides: 6, flat: 0.7 },
        ),
      );
      put(
        edge,
        place(
          extrude(
            [
              [-0.02, -0.03],
              [0.02, -0.03],
              [0.05, 0.0],
              [0.052, 0.05],
              [0.026, 0.066],
              [0.024, 0.02],
              [-0.024, 0.02],
              [-0.026, 0.066],
              [-0.052, 0.05],
              [-0.05, 0],
            ],
            0.028,
            0.005,
          ),
          [0, 0.24, 0],
          [0, 0, -0.3],
        ),
      );
      put(brass, place(hoop(0.02, 0.008, 12, 6), [0, -0.13, 0], [Math.PI / 2, 0, 0]));
      break;
    case 'fan':
      for (let i = 0; i < 9; i++) {
        const a = -0.95 + (i / 8) * 1.9;
        put(
          { color: i % 2 ? o.primary : o.second, rough: 0.8, tex: 'cloth' },
          along(
            block([0.05, 0.13, 0.003], 0.001).position.length
              ? place(block([0.046, 0.12, 0.003], 0.001), [0, 0.125, (i % 2) * 0.003])
              : block([0.01, 0.01, 0.01]),
            [0, 0, 0],
            [Math.sin(a), Math.cos(a), 0],
          ),
        );
        put(
          wood,
          along(
            place(block([0.007, 0.19, 0.004], 0.001), [0, 0.09, 0.004]),
            [0, 0, 0],
            [Math.sin(a), Math.cos(a), 0],
          ),
        );
      }
      break;
    case 'banner':
      pole(0.86, reach, 0.0145);
      put(brass, stick(gem(0.02, 0.075, 4, 0.3), 0.87));
      put(wood, rod([-0.03, 0.8, 0], [0.31, 0.8, 0], 0.009));
      put(
        { ...cloth(o.primary) },
        sheet(
          (u, v) => {
            const t = u * 0.28;
            const cut = v > 0.82 ? Math.abs(u - 0.5) * 0.12 : 0;
            return [
              0.01 + t,
              0.79 - v * 0.44 + (v > 0.82 ? 0.06 - cut : 0) * ((v - 0.82) / 0.18),
              Math.sin(u * 7 + v * 3) * 0.012 * v,
            ];
          },
          fine ? 16 : 8,
          fine ? 14 : 7,
          0.006,
        ),
      );
      for (const z of [0.012, -0.012])
        put(
          { ...cloth(o.second) },
          place(
            extrude(
              [
                [0, 0.075],
                [0.052, 0],
                [0, -0.075],
                [-0.052, 0],
              ],
              0.006,
              0.001,
            ),
            [0.15, 0.6, z],
          ),
        );
      break;
  }
  return out;
}

/** A flame that floats over the palm. The flame helper writes along +Y, the palm faces +Z. */
function palmMagic(flames: (at: V3, s: number, color: string) => void, out: Piece[]): Piece[] {
  const start = out.length;
  flames([0, 0, 0], 0.09, '#ff7a1f');
  return out
    .splice(start)
    .map(([l, geo]) => [l, place(geo, [0.01, 0, 0.06], [Math.PI / 2, 0, 0])] as Piece);
}

/** Moves a held piece from its own axes into the fist, in the rest pose. */
export function intoHand(f: Frame, side: 'L' | 'R', geo: RawGeometry, scale = f.T): RawGeometry {
  const at = gripPoint(f);
  const d = f.armDir;
  // Item X points along the knuckles, item Y forward, item Z toward the palm.
  const x: V3 = d;
  const z: V3 = [d[1], -d[0], 0];
  const position: number[] = [];
  const normal: number[] = [];
  for (let i = 0; i < geo.position.length; i += 3) {
    const [a, b, c] = [
      geo.position[i]! * scale,
      geo.position[i + 1]! * scale,
      geo.position[i + 2]! * scale,
    ];
    position.push(at[0] + x[0] * a + z[0] * c, at[1] + x[1] * a + z[1] * c, at[2] + b);
    const [p, q, r] = [geo.normal[i]!, geo.normal[i + 1]!, geo.normal[i + 2]!];
    normal.push(x[0] * p + z[0] * r, x[1] * p + z[1] * r, q);
  }
  // Swapping two axes keeps the handedness here: X, Y and Z of the item map to a right-handed frame.
  const moved: RawGeometry = {
    position,
    normal,
    index: Array.from(geo.index),
    ...(geo.color ? { color: geo.color } : {}),
  };
  return side === 'L' ? moved : flipX(moved);
}

/** Where the lute sits against the body: middle of its body and the direction of its neck. */
export function lutePlace(f: Frame): { at: V3; neck: V3 } {
  const y = f.waistY + 0.03 * f.B;
  return { at: [-0.035 * f.T, y, girth(f, y).front + 0.085 * f.T], neck: [0.86, 0.46, 0.06] };
}

export interface Gear {
  solids: Solid[];
  right: HandPose;
  left: HandPose;
}

export function gear(look: HumanoidLook, f: Frame, fine: boolean): Gear {
  const g = look.gear;
  const solids: Solid[] = [];
  const T = f.T;
  // Long poles end at the ground when the forearm is level.
  const reach = Math.max(0.3, (f.elbow[1] * 0.965) / T);
  // A bow goes in the left hand, so that the right one can draw it.
  const bow = g.main === 'bow';
  for (const [side, kind] of [
    [bow ? 'L' : 'R', g.main],
    [bow ? 'R' : 'L', g.off],
  ] as const) {
    if (kind === 'none') continue;
    const carry = CARRY[kind];
    if (carry === 'lute') {
      const { at, neck } = lutePlace(f);
      const b: V3 = [at[0] + neck[0], at[1] + neck[1], at[2] + neck[2]];
      for (const [l, geo] of item(kind, look, reach, fine))
        solids.push({ ...l, bone: 'chest', geo: along(geo, at, b, 0, T) });
      continue;
    }
    for (const [l, geo] of item(kind, look, reach, fine)) {
      solids.push({ ...l, bone: `hand.${side}`, geo: intoHand(f, side, geo) });
    }
  }
  back(look, f, fine, solids);
  const main = handFor(g.main);
  const off = g.main === 'lute' ? 'grip' : handFor(g.off);
  // The free hand helps with big weapons, so it needs to close.
  const helps = g.off === 'none' && (CARRY[g.main] === 'heavy' || CARRY[g.main] === 'crossbow');
  return { solids, right: bow ? off : main, left: bow ? main : helps ? 'grip' : off };
}

function back(look: HumanoidLook, f: Frame, fine: boolean, solids: Solid[]) {
  const kind: BackItem = look.gear.back;
  if (kind === 'none') return;
  const o = look.outfit;
  const T = f.T;
  const caped =
    o.cape !== 'none' && o.cape !== 'scarf' && look.extras.wings === 'none' && !look.extras.shell;
  const y = f.chestY;
  const z = -(girth(f, y).back + (caped ? 0.1 : 0.04) * T);
  const put = (l: Look, geo: RawGeometry) => solids.push({ ...l, bone: 'chest', geo });
  const lea = hide(o.leather);
  const wood: Look = { color: '#7a5230', rough: 0.62, tex: 'wood' };
  switch (kind) {
    case 'quiver': {
      const a: V3 = [0.06 * T, y - 0.13 * T, z - 0.02 * T];
      const b: V3 = [-0.075 * T, y + 0.15 * T, z - 0.03 * T];
      put(
        lea,
        along(
          lathe(
            [
              [0, 0],
              [0.03, 0],
              [0.042, 0.29],
              [0.036, 0.29],
              [0.028, 0.02],
            ],
            fine ? 14 : 9,
          ),
          a,
          b,
          0,
          T,
        ),
      );
      put(
        hide(shade(o.leather, 1.5)),
        along(place(hoop(0.041, 0.006, 16, 5), [0, 0.28, 0]), a, b, 0, T),
      );
      const rnd = seeded(look.seed + 83);
      for (let i = 0; i < (fine ? 6 : 4); i++) {
        const p: V3 = [(rnd() - 0.5) * 0.045, 0.2, (rnd() - 0.5) * 0.045];
        const h = 0.37 + rnd() * 0.05;
        put(wood, along(sweep([p, [p[0], h, p[2]]], [0.003, 0.003], { sides: 4 }), a, b, 0, T));
        for (let k = 0; k < 3; k++) {
          const t = (k / 3) * Math.PI * 2;
          put(
            { color: i % 2 ? o.second : '#f3efe4', rough: 0.8, tex: 'feathers' },
            along(
              place(
                block([0.017, 0.055, 0.0025], 0.001),
                [p[0] + Math.cos(t) * 0.009, h - 0.03, p[2] + Math.sin(t) * 0.009],
                [0, -t, 0],
              ),
              a,
              b,
              0,
              T,
            ),
          );
        }
      }
      break;
    }
    case 'backpack':
      put(
        lea,
        place(block([0.17, 0.2, 0.095], 0.028), [0, y - 0.01 * T, z - 0.045 * T], [0, 0, 0], T),
      );
      put(
        hide(shade(o.leather, 1.3)),
        place(block([0.18, 0.075, 0.105], 0.026), [0, y + 0.07 * T, z - 0.048 * T], [0, 0, 0], T),
      );
      for (const m of [1, -1])
        put(
          hide(shade(o.leather, 0.7)),
          place(
            block([0.045, 0.075, 0.045], 0.014),
            [m * 0.1 * T, y - 0.045 * T, z - 0.04 * T],
            [0, 0, 0],
            T,
          ),
        );
      put(
        cloth(o.second),
        along(
          lathe(
            [
              [0, 0],
              [0.034, 0],
              [0.036, 0.11],
              [0.034, 0.22],
              [0, 0.22],
            ],
            fine ? 14 : 9,
          ),
          [-0.11 * T, y + 0.13 * T, z - 0.045 * T],
          [0.11 * T, y + 0.13 * T, z - 0.045 * T],
          0,
          T,
        ),
      );
      for (const m of [0.05, -0.05])
        put(
          hide(shade(o.leather, 0.7)),
          place(
            hoop(0.037, 0.005, 14, 5),
            [m * T, y + 0.13 * T, z - 0.045 * T],
            [0, 0, Math.PI / 2],
            T,
          ),
        );
      break;
    case 'bedroll':
      put(
        cloth(o.second),
        along(
          lathe(
            [
              [0, 0],
              [0.042, 0],
              [0.045, 0.15],
              [0.042, 0.3],
              [0, 0.3],
            ],
            fine ? 16 : 10,
          ),
          [-0.15 * T, y - 0.09 * T, z - 0.03 * T],
          [0.15 * T, y - 0.09 * T, z - 0.03 * T],
          0,
          T,
        ),
      );
      for (const m of [0.07, -0.07])
        put(
          lea,
          place(
            hoop(0.046, 0.006, 16, 5),
            [m * T, y - 0.09 * T, z - 0.03 * T],
            [0, 0, Math.PI / 2],
            T,
          ),
        );
      break;
    case 'sword':
    case 'greatsword':
    case 'staff': {
      const long = kind === 'staff' ? 0.52 : kind === 'greatsword' ? 0.4 : 0.26;
      // The hilt sticks out over the right shoulder.
      const from: V3 = [-0.12 * T, y + (kind === 'staff' ? 0.05 : 0.17) * T, z - 0.012 * T];
      const to: V3 = [0.15 * T, y - long * T, z - 0.02 * T];
      const held: HeldItem =
        kind === 'staff'
          ? look.gear.main === 'wizard-staff'
            ? 'wizard-staff'
            : 'quarterstaff'
          : kind;
      for (const [l, geo] of item(held, look, 0.6, fine))
        put(
          l,
          along(
            geo,
            from,
            kind === 'staff'
              ? [from[0] - (to[0] - from[0]), from[1] - (to[1] - from[1]), from[2]]
              : to,
            0,
            T,
          ),
        );
      if (kind !== 'staff') {
        const n = kind === 'greatsword' ? 0.72 : 0.44;
        put(
          lea,
          along(
            place(block([kind === 'greatsword' ? 0.082 : 0.058, n, 0.024], 0.006), [
              0,
              0.07 + n / 2,
              0,
            ]),
            from,
            to,
            0,
            T,
          ),
        );
      }
      break;
    }
    case 'shield':
      for (const [l, geo] of item('round-shield', look, 0.6, fine))
        put(l, place(geo, [0, y - 0.02 * T, z + 0.03 * T], [0, 0, 0], T));
      break;
    case 'lute':
      for (const [l, geo] of item('lute', look, 0.6, fine))
        put(l, place(geo, [0.03 * T, y - 0.04 * T, z - 0.05 * T], [0, Math.PI, 0.6], T));
      break;
  }
}
