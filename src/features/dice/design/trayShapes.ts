/** Outlines and physical properties of trays. Nothing here draws, so the physics can use it on its own. */
import type { Arena, Surface } from '../physics/throw';
import type { FloorId, RimId, TrayDesign, TrayShapeId } from './types';

/** x to the right, z towards the viewer. */
export type P2 = readonly [number, number];

/** Runs counter-clockwise seen from above, starting at the near left. */
type Outline = P2[];

/** Replaces each corner by a curve. All outlines are convex. */
function rounded(corners: Outline, radius: number, steps = 5): Outline {
  const n = corners.length;
  const out: Outline = [];
  corners.forEach((p, i) => {
    const a = corners[(i + n - 1) % n];
    const b = corners[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]);
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const cut = Math.min(radius, la * 0.45, lb * 0.45);
    const start: P2 = [p[0] + ((a[0] - p[0]) / la) * cut, p[1] + ((a[1] - p[1]) / la) * cut];
    const end: P2 = [p[0] + ((b[0] - p[0]) / lb) * cut, p[1] + ((b[1] - p[1]) / lb) * cut];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const [u, v, w] = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t];
      out.push([start[0] * u + p[0] * v + end[0] * w, start[1] * u + p[1] * v + end[1] * w]);
    }
  });
  return out;
}

const ring = (count: number, a: number, b: number, shift = 0): Outline =>
  Array.from({ length: count }, (_, i) => {
    const t = ((i + shift) / count) * Math.PI * 2;
    return [Math.cos(t) * a, -Math.sin(t) * b] as const;
  });

const SHAPES: Record<TrayShapeId, (fine: boolean) => Outline> = {
  rectangle: (fine) => rounded([[-9, 6.4], [9, 6.4], [9, -6.4], [-9, -6.4]], 1.5, fine ? 12 : 5),
  square: (fine) => rounded([[-7.2, 7.2], [7.2, 7.2], [7.2, -7.2], [-7.2, -7.2]], 1.5, fine ? 12 : 5),
  octagon: () => ring(8, 9, 7.6, 0.5),
  hexagon: () => ring(6, 9.6, 8.2),
  round: (fine) => ring(fine ? 132 : 44, 7.9, 7.9),
  oval: (fine) => ring(fine ? 156 : 52, 9.8, 6.7),
  coffin: () => [[-10, 2.7], [-4.6, 6.3], [10, 3.7], [10, -3.7], [-4.6, -6.3], [-10, -2.7]],
  shield: () => [
    [0, 8.2], [2.6, 7], [4.9, 5.2], [6.6, 2.9], [7.5, 0.3], [7.7, -2.8], [7.7, -6.4],
    [-7.7, -6.4], [-7.7, -2.8], [-7.5, 0.3], [-6.6, 2.9], [-4.9, 5.2], [-2.6, 7],
  ],
};

/** `fine` gives round shapes more corners, for drawing. The physics is happy with fewer. */
export function trayOutline(shape: TrayShapeId, size: number, fine = false): Outline {
  return (SHAPES[shape] ?? SHAPES.rectangle)(fine).map(([x, z]) => [x * size, z * size] as const);
}

export const rimHeight = (design: Pick<TrayDesign, 'rimHeight'>): number => 1 + design.rimHeight * 1.6;
export const rimWidth = (design: Pick<TrayDesign, 'rimWidth'>): number => 0.7 + design.rimWidth * 1.5;

/** Friction and bounce. Dice slide on ice and stop dead on velvet. */
const FLOORS: Record<FloorId, Surface> = {
  felt: { friction: 0.75, bounce: 0.22 },
  velvet: { friction: 0.85, bounce: 0.14 },
  leather: { friction: 0.65, bounce: 0.3 },
  wood: { friction: 0.42, bounce: 0.42 },
  parchment: { friction: 0.55, bounce: 0.32 },
  stone: { friction: 0.5, bounce: 0.46 },
  marble: { friction: 0.3, bounce: 0.48 },
  obsidian: { friction: 0.28, bounce: 0.46 },
  metal: { friction: 0.28, bounce: 0.44 },
  grass: { friction: 0.8, bounce: 0.18 },
  sand: { friction: 0.95, bounce: 0.1 },
  ice: { friction: 0.12, bounce: 0.36 },
  water: { friction: 0.7, bounce: 0.16 },
  lava: { friction: 0.8, bounce: 0.2 },
  stars: { friction: 0.4, bounce: 0.4 },
};

const RIMS: Record<RimId, Surface> = {
  wood: { friction: 0.3, bounce: 0.4 },
  metal: { friction: 0.2, bounce: 0.45 },
  leather: { friction: 0.45, bounce: 0.28 },
  stone: { friction: 0.35, bounce: 0.42 },
  marble: { friction: 0.2, bounce: 0.45 },
  bone: { friction: 0.3, bounce: 0.4 },
  crystal: { friction: 0.2, bounce: 0.48 },
};

/** The tray as the physics sees it. */
export function arenaFor(design: TrayDesign): Arena {
  const lively = 0.55 + design.bounce * 0.9;
  const floor = FLOORS[design.floor] ?? FLOORS.felt;
  const wall = RIMS[design.rim] ?? RIMS.wood;
  return {
    outline: trayOutline(design.shape, design.size),
    rim: rimHeight(design),
    floor: { friction: floor.friction, bounce: Math.min(0.75, floor.bounce * lively) },
    wall: { friction: wall.friction, bounce: Math.min(0.7, wall.bounce * lively) },
  };
}
