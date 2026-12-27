/** Walls, corner posts, doors and windows, all drawn as instances. Doors swing, curtains gather, a portcullis rises. */

import { Group, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type MeshStandardMaterial } from 'three';
import { modelOf, type Model } from '@/figures/props/kit';
import { WALLS } from '../model/catalog';
import { edgeCells, edgeEnds, parseEdge, type Edge } from '../model/grid';
import { hash2 } from '../model/rng';
import type { Board, EdgeKey, Wall, WallKind } from '../model/types';
import type { HeightField } from './field';
import type { BoardLook } from './look';
import { holeTop, isLow, LEAVES, VERSIONS, wallLeaf, wallOpening, wallPost, wallSegment } from './wallModels';

const UP = new Vector3(0, 1, 0);

interface Leaf {
  key: EdgeKey;
  meshes: InstancedMesh[];
  slot: number;
  hinge: Matrix4;
  wall: Wall;
  turn: 1 | -1;
  /** 0 shut, 1 open. */
  now: number;
}

class Heap {
  private readonly items = new Map<string, { model: Model; at: Matrix4[] }>();

  add(key: string, model: Model, at: Matrix4): number {
    let item = this.items.get(key);
    if (!item) this.items.set(key, (item = { model, at: [] }));
    return item.at.push(at) - 1;
  }

  build(material: (part: Model['parts'][number]) => MeshStandardMaterial): Map<string, InstancedMesh[]> {
    const result = new Map<string, InstancedMesh[]>();
    for (const [key, { model, at }] of this.items) {
      result.set(
        key,
        model.parts.map((part) => {
          const mesh = new InstancedMesh(part.geometry as BufferGeometry, material(part), at.length);
          at.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
          mesh.castShadow = part.material !== 'glass' && part.material !== 'glow';
          mesh.receiveShadow = true;
          mesh.computeBoundingSphere();
          return mesh;
        }),
      );
    }
    return result;
  }
}

/** Walls that show a post at every joint, not only at corners. */
const ALWAYS_POSTS = new Set<WallKind>(['fence', 'palisade', 'bars', 'rail', 'cave', 'timber', 'ice']);

export class Walls {
  readonly group = new Group();
  private readonly look: BoardLook;
  private leaves: Leaf[] = [];
  private signature = '';
  private field: HeightField | null = null;

  constructor(look: BoardLook) {
    this.look = look;
    this.group.name = 'walls';
  }

  setBoard(board: Board, field: HeightField) {
    let signature = '';
    for (const key in board.walls) {
      const wall = board.walls[key];
      signature += `${key}${wall.kind}${wall.opening ?? ''}${wall.secret ? '?' : ''};`;
    }
    if (signature === this.signature && field === this.field) {
      for (const leaf of this.leaves) leaf.wall = board.walls[leaf.key];
      return;
    }
    const before = new Map(this.leaves.map((leaf) => [leaf.key, leaf.now]));
    this.signature = signature;
    this.field = field;
    this.build(board, field, before);
  }

  private build(board: Board, field: HeightField, before: Map<string, number>) {
    this.clear();
    const heap = new Heap();
    const corners = new Map<string, { x: number; z: number; walls: { edge: Edge; wall: Wall; base: number }[] }>();
    const leaves: (Omit<Leaf, 'meshes'> & { mesh: string })[] = [];

    for (const key in board.walls) {
      const wall = board.walls[key];
      const edge = parseEdge(key);
      const base = baseOf(edge, board, field);
      const seed = hash2(edge.x, edge.z, edge.dir === 'h' ? 3 : 11);
      const flip = hash2(edge.x, edge.z, 29) < 0.5 && !wall.opening;
      const middle = new Vector3(edge.x + (edge.dir === 'h' ? 0.5 : 0), base, edge.z + (edge.dir === 'v' ? 0.5 : 0));
      const turn = new Quaternion().setFromAxisAngle(UP, (edge.dir === 'v' ? Math.PI / 2 : 0) + (flip ? Math.PI : 0));
      const matrix = new Matrix4().compose(middle, turn, new Vector3(1, 1, 1));
      const { kind, opening } = wall;
      if (opening) {
        const name = `wall|${kind}|${opening}`;
        heap.add(name, modelOf(name, 7, (k) => wallOpening(k, kind, opening), { shadeTo: 0.5 }), matrix);
        LEAVES[opening].forEach((leaf, i) => {
          const version = opening === 'curtain' ? Math.floor(seed * 4) : 0;
          const mesh = `leaf|${kind}|${opening}|${i}|${version}`;
          // Low gates hang from their own posts, which stand wider.
          const hinge = isLow(kind) ? (opening === 'gate' ? leaf.hinge * 0.93 : -0.4) : leaf.hinge;
          const slot = heap.add(mesh, modelOf(mesh, 5 + version, (k) => wallLeaf(k, kind, opening, i)), matrix);
          const at = matrix.clone().multiply(new Matrix4().makeTranslation(hinge, 0, 0));
          leaves.push({ key, mesh, slot, hinge: at, wall, turn: leaf.turn, now: before.get(key) ?? openness(wall) });
        });
        if (wall.secret) heap.add('secret', secretMark(), matrix.clone().multiply(new Matrix4().makeTranslation(0, WALLS[kind].height + 0.24, 0)));
      } else {
        const version = Math.floor(seed * VERSIONS[kind]);
        const name = `wall|${kind}|${version}`;
        heap.add(name, modelOf(name, 100 + version * 17, (k) => wallSegment(k, kind), { shadeTo: 0.5 }), matrix);
      }
      for (const end of edgeEnds(edge)) {
        const id = `${end.x},${end.z}`;
        let corner = corners.get(id);
        if (!corner) corners.set(id, (corner = { x: end.x, z: end.z, walls: [] }));
        corner.walls.push({ edge, wall, base });
      }
    }

    for (const { x, z, walls } of corners.values()) {
      const tallest = walls.reduce((a, b) => (WALLS[b.wall.kind].height > WALLS[a.wall.kind].height ? b : a));
      const { kind } = tallest.wall;
      const straight = walls.length === 2 && walls[0].edge.dir === walls[1].edge.dir && walls[0].wall.kind === walls[1].wall.kind;
      const level = walls.every((w) => Math.abs(w.base - walls[0].base) < 0.05);
      if (straight && level && !ALWAYS_POSTS.has(kind)) continue;
      const version = kind === 'cave' || kind === 'ruin' || kind === 'ice' ? Math.floor(hash2(x, z, 5) * 4) : 0;
      const name = `post|${kind}|${version}`;
      const base = Math.max(...walls.map((w) => w.base));
      const turn = version || kind === 'cave' ? hash2(x, z, 8) * 6.28 : 0;
      heap.add(
        name,
        modelOf(name, 40 + version, (k) => wallPost(k, kind), { shadeTo: 0.5 }),
        new Matrix4().compose(new Vector3(x, base, z), new Quaternion().setFromAxisAngle(UP, turn), new Vector3(1, 1, 1)),
      );
    }

    const meshes = heap.build((part) => this.look.part(part.material, true));
    for (const list of meshes.values()) this.group.add(...list);
    this.leaves = leaves.map(({ mesh, ...leaf }) => ({ ...leaf, meshes: meshes.get(mesh)! }));
    for (const leaf of this.leaves) this.swing(leaf);
  }

  /** Moves doors towards where they should be. Returns true while something moves. */
  update(delta: number): boolean {
    let moving = false;
    for (const leaf of this.leaves) {
      const goal = openness(leaf.wall);
      if (leaf.now === goal) continue;
      const step = delta * (leaf.wall.opening === 'portcullis' ? 1.1 : 2.4);
      leaf.now = goal > leaf.now ? Math.min(goal, leaf.now + step) : Math.max(goal, leaf.now - step);
      this.swing(leaf);
      moving = true;
    }
    return moving;
  }

  private swing(leaf: Leaf) {
    const t = leaf.now * leaf.now * (3 - 2 * leaf.now);
    const { kind, opening, state } = leaf.wall;
    const matrix = leaf.hinge.clone();
    if (opening === 'portcullis' && !isLow(kind)) {
      const top = holeTop(kind, opening);
      matrix.multiply(new Matrix4().makeTranslation(0, top * t, 0)).multiply(new Matrix4().makeScale(1, Math.max(0.0001, 1 - t), 1));
    } else if (opening === 'curtain' && !isLow(kind)) {
      matrix.multiply(new Matrix4().makeScale(1 - 0.78 * t, 1, 1 + t * 0.8));
    } else {
      matrix.multiply(new Matrix4().makeRotationY(-leaf.turn * t * 1.75));
      if (state === 'broken') matrix.multiply(new Matrix4().makeRotationZ(leaf.turn * -0.16));
    }
    for (const mesh of leaf.meshes) {
      mesh.setMatrixAt(leaf.slot, matrix);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private clear() {
    for (const child of this.group.children) (child as InstancedMesh).dispose();
    this.group.clear();
    this.leaves = [];
  }

  dispose() {
    this.clear();
    this.signature = '';
  }
}

const openness = (wall: Wall) => (wall.state === 'open' || wall.state === 'broken' ? 1 : 0);

/** The higher side carries the wall. */
export function baseOf(edge: Edge, board: Board, field: HeightField): number {
  let base = -Infinity;
  for (const cell of edgeCells(edge)) {
    if (field.isVoid(cell.x, cell.z)) continue;
    base = Math.max(base, field.level(cell.z * board.width + cell.x));
  }
  return base === -Infinity ? 0 : base;
}

const secretMark = () =>
  modelOf('secret-mark', 1, (k) => {
    k.gem('glow', 0.07, 0.2, 0, 0, 0, { color: '#b06bff', sides: 4 });
    k.hoop('glow', 0.12, 0.008, 0, 0, 0, { color: '#b06bff' });
  });
