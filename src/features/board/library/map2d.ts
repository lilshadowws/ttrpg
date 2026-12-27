/** Draws a board as a flat map: for previews, for printing at the size of real miniatures, and for the small map. */

import { OPENINGS, propDefOr, WALLS, type PropDef } from '../model/catalog';
import { edgeEnds, hexCentre, HEX_RADIUS, parseEdge } from '../model/grid';
import { propLight } from '../model/props';
import { fbm2, hash2, noise2 } from '../model/rng';
import { terrainByCode, VOID, type TerrainDef } from '../model/terrain';
import type { Board, Prop } from '../model/types';

export interface MapOptions {
  /** Pixels for each cell. */
  scale: number;
  grid?: boolean;
  /** Shows the darkness of a night or a dungeon around its lights. */
  mood?: boolean;
  /** Shows what is hidden from players: secret doors, notes, planned creatures. */
  secrets?: boolean;
  props?: boolean;
  /** Little ink: white ground, black lines. */
  plain?: boolean;
  /** The picture that lies over the ground, when the board has one. It has to be loaded already. */
  picture?: CanvasImageSource | null;
}

type Ctx = CanvasRenderingContext2D;
type Rgb = [number, number, number];

const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const css = ([r, g, b]: Rgb, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
const shade = (color: string, by: number): string => {
  const [r, g, b] = rgb(color);
  const f = (v: number) => (by > 0 ? v + (255 - v) * by : v * (1 + by));
  return css([f(r), f(g), f(b)]);
};

/** A canvas with the whole map on it. */
export function mapCanvas(board: Board, options: MapOptions): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(board.width * options.scale);
  canvas.height = Math.round(board.depth * options.scale);
  drawMap(canvas.getContext('2d')!, board, options);
  return canvas;
}

export function drawMap(ctx: Ctx, board: Board, options: MapOptions) {
  const { scale, grid = false, mood = false, secrets = false, props = true, plain = false } = options;
  ctx.save();
  if (plain) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, board.width * scale, board.depth * scale);
    outlineFloor(ctx, board, scale);
  } else {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const fine = Math.min(16, Math.max(6, Math.ceil(scale)));
    ctx.drawImage(groundPicture(board, fine), 0, 0, board.width * scale, board.depth * scale);
    if (scale >= 11) laidLines(ctx, board, scale);
    drops(ctx, board, scale);
  }
  if (options.picture && board.backdrop) {
    const { x, z, width, depth, opacity } = board.backdrop;
    ctx.globalAlpha = opacity;
    ctx.drawImage(options.picture, x * scale, z * scale, width * scale, depth * scale);
    ctx.globalAlpha = 1;
  }
  if (grid) gridLines(ctx, board, scale, plain);
  if (props) {
    const list = Object.values(board.props).filter((prop) => secrets || !prop.hidden);
    list.sort((a, b) => propDefOr(a.kind).height * a.scale - propDefOr(b.kind).height * b.scale);
    for (const prop of list) if (propDefOr(prop.kind).height * prop.scale < 1.5) drawProp(ctx, prop, scale, plain);
    drawWalls(ctx, board, scale, secrets, plain);
    for (const prop of list) if (propDefOr(prop.kind).height * prop.scale >= 1.5) drawProp(ctx, prop, scale, plain);
  } else drawWalls(ctx, board, scale, secrets, plain);
  for (const stroke of Object.values(board.strokes)) {
    if (stroke.hidden && !secrets) continue;
    ctx.beginPath();
    for (let i = 0; i + 1 < stroke.points.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](stroke.points[i] * scale, stroke.points[i + 1] * scale);
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = Math.max(1, stroke.width * scale);
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.stroke();
  }
  if (mood && !plain) darkness(ctx, board, scale);
  if (secrets) {
    for (const entry of Object.values(board.roster)) dot(ctx, entry.x * scale, entry.z * scale, scale * 0.42, entry.side === 'foe' ? '#e2503f' : entry.side === 'party' ? '#4aa3ff' : '#5bc27a');
    for (const pin of Object.values(board.pins)) dot(ctx, pin.x * scale, pin.z * scale, scale * 0.26, pin.color);
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ ground */

const pictures = new WeakMap<number[], HTMLCanvasElement>();

/** The ground, pixel by pixel: natural ground runs into its neighbours, laid floors keep their edges. */
function groundPicture(board: Board, fine: number): HTMLCanvasElement {
  const old = pictures.get(board.ground);
  if (old && old.width === board.width * fine && old.dataset.height === String(board.height.length)) return old;
  const { width, depth, ground, height } = board;
  const canvas = document.createElement('canvas');
  canvas.width = width * fine;
  canvas.height = depth * fine;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(canvas.width, canvas.height);
  const defs = new Map<number, { def: TerrainDef; color: Rgb }>();
  const look = (code: number) => {
    let found = defs.get(code);
    if (!found) {
      const def = terrainByCode(code);
      defs.set(code, (found = { def, color: rgb(def.color) }));
    }
    return found;
  };
  const cell = (x: number, z: number) => Math.min(depth - 1, Math.max(0, z)) * width + Math.min(width - 1, Math.max(0, x));
  for (let pz = 0; pz < canvas.height; pz++)
    for (let px = 0; px < canvas.width; px++) {
      const x = (px + 0.5) / fine;
      const z = (pz + 0.5) / fine;
      const own = ground[cell(Math.floor(x), Math.floor(z))];
      let code = own;
      if (!look(own).def.laid) {
        const other = ground[cell(Math.floor(x + (noise2(x * 1.7, z * 1.7, 3) - 0.5) * 0.95), Math.floor(z + (noise2(x * 1.7 + 50, z * 1.7, 5) - 0.5) * 0.95))];
        if (!look(other).def.laid) code = other;
      }
      const i = (pz * canvas.width + px) * 4;
      if (code === VOID) continue;
      const { def, color } = look(code);
      const cx = Math.floor(x);
      const cz = Math.floor(z);
      const h = height[cell(cx, cz)];
      // Light falls from the north-west, so slopes that face it are brighter.
      const slope = (h - height[cell(cx - 1, cz)]) * 0.5 + (h - height[cell(cx, cz - 1)]) * 0.5;
      let light = 1 + h * 0.035 + Math.max(-0.2, Math.min(0.16, slope * 0.05));
      light *= 0.9 + fbm2(x * 0.9, z * 0.9, def.code, 3) * 0.22;
      if (def.laid) light *= 0.95 + hash2(cx, cz, def.code) * 0.1;
      let [r, g, b] = color;
      if (def.liquid === 'lava') {
        const vein = Math.abs(fbm2(x * 0.8, z * 0.8, 77, 3) - 0.5) * 7;
        const hot = Math.max(0, 1 - vein);
        r = 120 + hot * 135;
        g = 24 + hot * 170;
        b = 10 + hot * 60;
        light = 1;
      } else if (def.liquid) {
        const wave = Math.max(0, 1 - Math.abs(noise2(x * 1.4, z * 3.2, 41) - 0.5) * 9);
        light *= 1 + wave * 0.18;
      }
      image.data[i] = Math.min(255, r * light);
      image.data[i + 1] = Math.min(255, g * light);
      image.data[i + 2] = Math.min(255, b * light);
      image.data[i + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  canvas.dataset.height = String(height.length);
  pictures.set(board.ground, canvas);
  return canvas;
}

function laidLines(ctx: Ctx, board: Board, scale: number) {
  ctx.save();
  ctx.lineWidth = Math.max(0.6, scale * 0.03);
  for (let z = 0; z < board.depth; z++)
    for (let x = 0; x < board.width; x++) {
      const def = terrainByCode(board.ground[z * board.width + x]);
      if (!def.laid || def.code === VOID) continue;
      const [px, pz] = [x * scale, z * scale];
      ctx.strokeStyle = shade(def.color, -0.32);
      ctx.beginPath();
      if (def.id === 'planks' || def.id === 'dark-planks') {
        for (let i = 0; i < 3; i++) {
          const y = pz + (i * scale) / 3;
          ctx.moveTo(px, y);
          ctx.lineTo(px + scale, y);
          const joint = px + hash2(x, z * 3 + i, 9) * scale;
          if (hash2(x, z * 3 + i, 4) > 0.55) {
            ctx.moveTo(joint, y);
            ctx.lineTo(joint, y + scale / 3);
          }
        }
      } else if (def.id === 'cobble' || def.id === 'brick') {
        for (let i = 0; i < 3; i++) {
          const y = pz + (i * scale) / 3;
          ctx.moveTo(px, y);
          ctx.lineTo(px + scale, y);
          for (let k = 0; k < 2; k++) {
            const j = px + ((k + (i % 2) * 0.5 + 0.1) * scale) / 2;
            ctx.moveTo(j, y);
            ctx.lineTo(j, y + scale / 3);
          }
        }
      } else if (def.id === 'carpet') {
        /* one piece of cloth */
      } else {
        ctx.rect(px, pz, scale, scale);
        if (def.id === 'checker' && (x + z) % 2) {
          ctx.fillStyle = 'rgba(20,18,26,0.35)';
          ctx.fillRect(px, pz, scale, scale);
        }
      }
      ctx.globalAlpha = 0.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  ctx.restore();
}

/** Edges where the ground falls away, with a shadow on the lower side. */
function drops(ctx: Ctx, board: Board, scale: number) {
  const { width, depth, height, ground } = board;
  const h = (x: number, z: number) => (ground[z * width + x] === VOID ? null : height[z * width + x]);
  ctx.save();
  const edge = (a: number | null, b: number | null, x0: number, z0: number, dx: number, dz: number) => {
    if (a === null || b === null || a === b) return;
    const fall = Math.abs(a - b);
    const deep = Math.min(1, fall / 4);
    // The shadow lies on the lower of the two cells.
    const side = a > b ? 1 : -1;
    const reach = scale * (0.1 + deep * 0.3) * side;
    const gradient = dx ? ctx.createLinearGradient(0, z0, 0, z0 + reach) : ctx.createLinearGradient(x0, 0, x0 + reach, 0);
    gradient.addColorStop(0, `rgba(12,10,18,${0.14 + deep * 0.36})`);
    gradient.addColorStop(1, 'rgba(12,10,18,0)');
    ctx.fillStyle = gradient;
    if (dx) ctx.fillRect(x0, Math.min(z0, z0 + reach), dx, Math.abs(reach));
    else ctx.fillRect(Math.min(x0, x0 + reach), z0, Math.abs(reach), dz);
    if (fall > 1) {
      ctx.fillStyle = `rgba(12,10,18,${0.25 + deep * 0.35})`;
      const line = Math.max(1, scale * 0.05);
      if (dx) ctx.fillRect(x0, z0 - line / 2, dx, line);
      else ctx.fillRect(x0 - line / 2, z0, line, dz);
    }
  };
  for (let z = 0; z < depth; z++)
    for (let x = 0; x < width; x++) {
      if (z > 0) edge(h(x, z - 1), h(x, z), x * scale, z * scale, scale, 0);
      if (x > 0) edge(h(x - 1, z), h(x, z), x * scale, z * scale, 0, scale);
    }
  ctx.restore();
}

function outlineFloor(ctx: Ctx, board: Board, scale: number) {
  ctx.save();
  for (let z = 0; z < board.depth; z++)
    for (let x = 0; x < board.width; x++) {
      const def = terrainByCode(board.ground[z * board.width + x]);
      if (def.code === VOID) {
        ctx.fillStyle = '#d9d9d9';
        ctx.fillRect(x * scale, z * scale, scale + 0.5, scale + 0.5);
      } else if (def.liquid || def.move === 'difficult') {
        ctx.fillStyle = def.liquid ? '#e9eff4' : '#f3f1ec';
        ctx.fillRect(x * scale, z * scale, scale + 0.5, scale + 0.5);
      }
    }
  ctx.restore();
}

function gridLines(ctx: Ctx, board: Board, scale: number, plain: boolean) {
  if (board.grid.kind === 'none') return;
  ctx.save();
  ctx.strokeStyle = plain ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0.28)';
  ctx.lineWidth = Math.max(0.75, scale * 0.018);
  ctx.beginPath();
  if (board.grid.kind === 'square') {
    for (let x = 0; x <= board.width; x++) {
      ctx.moveTo(x * scale, 0);
      ctx.lineTo(x * scale, board.depth * scale);
    }
    for (let z = 0; z <= board.depth; z++) {
      ctx.moveTo(0, z * scale);
      ctx.lineTo(board.width * scale, z * scale);
    }
  } else {
    for (let row = 0; row < board.depth * 1.2; row++)
      for (let col = 0; col < board.width; col++) {
        const c = hexCentre({ col, row });
        if (c.z > board.depth) continue;
        for (let i = 0; i <= 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          ctx[i ? 'lineTo' : 'moveTo']((c.x + Math.sin(a) * HEX_RADIUS) * scale, (c.z + Math.cos(a) * HEX_RADIUS) * scale);
        }
      }
  }
  ctx.stroke();
  ctx.restore();
}

/* ------------------------------------------------------------------- walls */

function drawWalls(ctx: Ctx, board: Board, scale: number, secrets: boolean, plain: boolean) {
  const walls = Object.entries(board.walls);
  if (!walls.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  const line = (key: string, from = 0, to = 1) => {
    const [a, b] = edgeEnds(parseEdge(key));
    ctx.beginPath();
    ctx.moveTo((a.x + (b.x - a.x) * from) * scale, (a.z + (b.z - a.z) * from) * scale);
    ctx.lineTo((a.x + (b.x - a.x) * to) * scale, (a.z + (b.z - a.z) * to) * scale);
    ctx.stroke();
  };
  if (!plain) {
    ctx.save();
    ctx.translate(scale * 0.1, scale * 0.14);
    ctx.strokeStyle = 'rgba(10,8,16,0.32)';
    for (const [key, wall] of walls) {
      if (WALLS[wall.kind].height < 0.7) continue;
      ctx.lineWidth = Math.max(1.5, WALLS[wall.kind].thick * scale * 1.2);
      line(key);
    }
    ctx.restore();
  }
  for (const pass of [0, 1]) {
    for (const [key, wall] of walls) {
      const def = WALLS[wall.kind];
      const open = wall.opening && (secrets || !wall.secret) ? OPENINGS[wall.opening] : undefined;
      const thick = Math.max(plain ? 2 : 1.6, def.thick * scale);
      if (pass === 0) {
        ctx.lineWidth = thick + Math.max(1, scale * 0.06);
        ctx.strokeStyle = plain ? '#000' : shade(def.color, -0.62);
        if (!open) line(key);
        else {
          line(key, 0, 0.16);
          line(key, 0.84, 1);
        }
        continue;
      }
      if (!plain) {
        ctx.lineWidth = thick * 0.72;
        ctx.strokeStyle = shade(def.color, 0.08);
        if (!open) line(key);
        else {
          line(key, 0, 0.16);
          line(key, 0.84, 1);
        }
      }
      if (!open || open.id === 'arch') continue;
      ctx.lineCap = 'butt';
      ctx.lineWidth = Math.max(1.5, scale * (open.id === 'window' ? 0.08 : 0.14));
      ctx.strokeStyle = plain ? '#000' : open.id === 'window' ? '#a9dcf5' : open.id === 'portcullis' ? '#4a4f59' : open.id === 'curtain' ? '#a33a4b' : wall.secret ? '#b56bff' : '#a8713e';
      if (plain && open.id !== 'window') ctx.setLineDash([scale * 0.12, scale * 0.08]);
      if (wall.state === 'open') line(key, 0.16, 0.34);
      else line(key, 0.16, 0.84);
      ctx.setLineDash([]);
      ctx.lineCap = 'round';
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------- props */

const GROUP_COLOR: Record<PropDef['group'], string> = {
  trees: '#4a7a34',
  plants: '#5f8f3d',
  rocks: '#8b8880',
  dungeon: '#8d8b88',
  furniture: '#8a5c38',
  containers: '#95673c',
  town: '#8f6a45',
  camp: '#a8895a',
  light: '#ffb04a',
  magic: '#8a78d8',
  sacred: '#c9c2b4',
  graves: '#8d8f90',
  traps: '#8e4a42',
  nautical: '#7c5a3a',
  structures: '#9a6a4a',
  remains: '#d8d0bd',
  treasure: '#e6b93f',
};

const CROWNS: Record<string, string> = {
  oak: '#4f7f36',
  birch: '#86a84a',
  pine: '#2f5a3a',
  'snow-pine': '#c9d9e2',
  'autumn-tree': '#c0702c',
  'blossom-tree': '#e3a0bd',
  'dead-tree': '#6b5a4b',
  palm: '#6fa043',
  willow: '#6f9450',
  'great-tree': '#3f7434',
  'crystal-tree': '#a48bff',
  bush: '#4f8038',
  'berry-bush': '#557f3a',
  ferns: '#5b9142',
  'tall-grass': '#8a9c4a',
  thorns: '#5a4a3c',
  'giant-mushroom': '#5fc0ad',
  mushrooms: '#c06a56',
  'giant-flower': '#d2609a',
  cactus: '#5b8a4a',
  crops: '#c9a646',
  flowers: '#d67aa8',
  crystals: '#7fd4ff',
  'floating-crystal': '#7ff0ff',
  icicles: '#c4e8f6',
  obsidian: '#2d2935',
  coral: '#e0705c',
};

function dot(ctx: Ctx, x: number, z: number, r: number, color: string) {
  ctx.beginPath();
  ctx.arc(x, z, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.16);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.stroke();
}

/** A round thing with an uneven rim, seen from above. */
function lump(ctx: Ctx, r: number, seed: number, bumps: number, rough: number) {
  ctx.beginPath();
  const steps = Math.max(8, bumps * 3);
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const k = r * (1 - rough + rough * 2 * noise2(Math.cos(a) * bumps * 0.35 + 9, Math.sin(a) * bumps * 0.35 + 9, seed % 9973));
    ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k);
  }
  ctx.closePath();
}

function drawProp(ctx: Ctx, prop: Prop, scale: number, plain: boolean) {
  const def = propDefOr(prop.kind);
  const s = scale * prop.scale;
  const color = prop.tint ?? CROWNS[prop.kind] ?? GROUP_COLOR[def.group];
  ctx.save();
  ctx.translate(prop.x * scale, prop.z * scale);
  const line = Math.max(0.8, scale * 0.04);
  ctx.lineWidth = line;
  ctx.lineJoin = 'round';
  const ink = plain ? '#000' : shade(color, -0.6);

  const treeLike = def.group === 'trees' && !['stump', 'log'].includes(prop.kind);
  if (treeLike || ['bush', 'berry-bush', 'giant-mushroom', 'giant-flower'].includes(prop.kind)) {
    const r = (prop.kind === 'great-tree' ? 2.6 : treeLike ? def.height * 0.27 : 0.46) * s * (prop.kind === 'giant-mushroom' ? 1.5 : 1);
    if (!plain) {
      ctx.save();
      ctx.translate(scale * 0.12, scale * 0.17);
      lump(ctx, r, prop.seed, 7, 0.16);
      ctx.fillStyle = 'rgba(8,12,10,0.3)';
      ctx.fill();
      ctx.restore();
    }
    if (prop.kind === 'dead-tree') {
      ctx.strokeStyle = plain ? '#000' : shade(color, -0.1);
      ctx.lineWidth = Math.max(1, s * 0.09);
      for (let i = 0; i < 6; i++) {
        const a = prop.rot + (i / 6) * Math.PI * 2 + hash2(i, prop.seed % 997) * 0.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
        ctx.stroke();
      }
    } else {
      lump(ctx, r, prop.seed, 7, 0.16);
      ctx.fillStyle = plain ? '#fff' : shade(color, -0.16);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.stroke();
      if (!plain) {
        ctx.translate(-r * 0.14, -r * 0.18);
        lump(ctx, r * 0.7, prop.seed + 3, 6, 0.18);
        ctx.fillStyle = shade(color, 0.08);
        ctx.fill();
        ctx.translate(-r * 0.1, -r * 0.12);
        lump(ctx, r * 0.36, prop.seed + 7, 5, 0.2);
        ctx.fillStyle = shade(color, 0.25);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  if (prop.kind === 'magic-circle') {
    ctx.strokeStyle = plain ? '#000' : color;
    ctx.lineWidth = Math.max(1, s * 0.05);
    for (const r of [1.3, 1.1, 0.5]) {
      ctx.beginPath();
      ctx.arc(0, 0, r * s, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
      ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 1.1 * s, Math.sin(a) * 1.1 * s);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Seen from above, a turn around the up axis goes the other way on the page.
  ctx.rotate(-prop.rot);
  if (def.box) {
    const [w, d] = [def.box[0] * s, def.box[1] * s];
    if (!plain && def.height > 0.2) {
      ctx.save();
      ctx.rotate(prop.rot);
      ctx.translate(scale * 0.07, scale * 0.1);
      ctx.rotate(-prop.rot);
      ctx.fillStyle = 'rgba(8,8,14,0.3)';
      ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.restore();
    }
    ctx.fillStyle = plain ? '#fff' : color;
    ctx.strokeStyle = ink;
    if (def.group === 'structures' && ['house', 'cottage', 'crypt'].includes(prop.kind)) {
      ctx.fillRect(-w / 2, -d / 2, w, d);
      if (!plain) {
        ctx.fillStyle = shade(color, -0.22);
        ctx.fillRect(-w / 2, 0, w, d / 2);
      }
      ctx.strokeRect(-w / 2, -d / 2, w, d);
      ctx.beginPath();
      ctx.moveTo(-w / 2, 0);
      ctx.lineTo(w / 2, 0);
      ctx.stroke();
    } else if (prop.kind === 'tent' || prop.kind === 'pavilion' || prop.kind === 'crypt' || prop.kind === 'pyramid') {
      ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.strokeRect(-w / 2, -d / 2, w, d);
      ctx.beginPath();
      ctx.moveTo(-w / 2, -d / 2);
      ctx.lineTo(w / 2, d / 2);
      ctx.moveTo(w / 2, -d / 2);
      ctx.lineTo(-w / 2, d / 2);
      ctx.stroke();
    } else if (def.deck !== undefined || prop.kind.startsWith('stairs')) {
      ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.strokeRect(-w / 2, -d / 2, w, d);
      ctx.beginPath();
      const steps = prop.kind.startsWith('stairs') ? 4 : Math.round(def.box[1] * 3);
      for (let i = 1; i < steps; i++) {
        ctx.moveTo(-w / 2, -d / 2 + (d * i) / steps);
        ctx.lineTo(w / 2, -d / 2 + (d * i) / steps);
      }
      ctx.stroke();
    } else {
      ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.strokeRect(-w / 2, -d / 2, w, d);
      if (['bookshelf', 'crate', 'crates', 'chest', 'stall', 'bed', 'cart', 'wagon'].includes(prop.kind) && s > 9) {
        ctx.beginPath();
        if (prop.kind === 'bed') ctx.rect(-w * 0.36, -d * 0.42, w * 0.72, d * 0.2);
        else if (prop.kind === 'bookshelf' || prop.kind === 'stall') for (let i = 1; i < 6; i++) ctx.rect(-w / 2 + (w * i) / 6, -d / 2, 0.1, d);
        else {
          ctx.moveTo(-w / 2, 0);
          ctx.lineTo(w / 2, 0);
          ctx.moveTo(0, -d / 2);
          ctx.lineTo(0, d / 2);
        }
        ctx.stroke();
      }
    }
  } else {
    const r = def.radius * s;
    const rocky = def.group === 'rocks' || def.group === 'plants' || def.group === 'remains' || def.group === 'treasure';
    if (!plain && def.height > 0.3) {
      ctx.save();
      ctx.rotate(prop.rot);
      ctx.beginPath();
      ctx.arc(scale * 0.07, scale * 0.1, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(8,8,14,0.3)';
      ctx.fill();
      ctx.restore();
    }
    if (rocky) lump(ctx, r, prop.seed, 5, 0.24);
    else {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
    }
    ctx.fillStyle = plain ? '#fff' : color;
    ctx.fill();
    ctx.strokeStyle = ink;
    if (def.height > 0.05) ctx.stroke();
    if (!plain && def.height > 0.4) {
      ctx.rotate(prop.rot);
      if (rocky) {
        ctx.translate(-r * 0.14, -r * 0.18);
        lump(ctx, r * 0.6, prop.seed + 5, 4, 0.24);
      } else {
        ctx.beginPath();
        ctx.arc(-r * 0.12, -r * 0.15, r * 0.6, 0, Math.PI * 2);
      }
      ctx.fillStyle = shade(color, 0.2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------- light */

const NIGHTS = {
  night: { color: '#46559c', strength: 0.95, glow: 0.5 },
  underground: { color: '#574c5e', strength: 0.92, glow: 0.5 },
  dusk: { color: '#c79ac0', strength: 0.75, glow: 0.3 },
  dawn: { color: '#ffd9c0', strength: 0.7, glow: 0.2 },
  day: null,
} as const;

/** Lays the dark over the map and cuts the lights out of it. Nothing of it falls beside the board. */
function darkness(ctx: Ctx, board: Board, scale: number) {
  const night = NIGHTS[board.ambience.time];
  if (!night) return;
  const { width, height } = ctx.canvas;
  const layer = () => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width / 4));
    canvas.height = Math.max(1, Math.round(height / 4));
    return canvas.getContext('2d')!;
  };
  const k = scale / 4;
  const lamps: { x: number; z: number; color: string; dim: number }[] = [];
  for (const light of Object.values(board.lights)) if (light.on) lamps.push(light);
  for (const prop of Object.values(board.props)) {
    const light = propLight(prop);
    if (light) lamps.push({ x: prop.x, z: prop.z, color: light.color, dim: light.dim });
  }
  const spot = (pen: Ctx, x: number, z: number, r: number, stops: readonly (readonly [number, string])[]) => {
    const glow = pen.createRadialGradient(x, z, 0, x, z, r);
    for (const [at, color] of stops) glow.addColorStop(at, color);
    pen.fillStyle = glow;
    pen.fillRect(x - r, z - r, r * 2, r * 2);
  };
  const veil = layer();
  veil.fillStyle = css(rgb(night.color), night.strength);
  veil.fillRect(0, 0, veil.canvas.width, veil.canvas.height);
  veil.globalCompositeOperation = 'destination-out';
  for (const lamp of lamps) spot(veil, lamp.x * k, lamp.z * k, lamp.dim * k * 1.05, [[0, 'rgba(0,0,0,0.95)'], [0.5, 'rgba(0,0,0,0.6)'], [1, 'rgba(0,0,0,0)']]);
  const shine = layer();
  shine.globalCompositeOperation = 'lighter';
  for (const lamp of lamps) spot(shine, lamp.x * k, lamp.z * k, lamp.dim * k * 0.75, [[0, css(rgb(lamp.color), night.glow)], [1, css(rgb(lamp.color), 0)]]);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  for (const [pen, how] of [[veil, 'multiply'], [shine, 'lighter']] as const) {
    pen.globalCompositeOperation = 'destination-in';
    pen.drawImage(ctx.canvas, 0, 0, pen.canvas.width, pen.canvas.height);
    ctx.globalCompositeOperation = how;
    ctx.drawImage(pen.canvas, 0, 0, width, height);
  }
  ctx.restore();
}
