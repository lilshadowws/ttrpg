/** Which PBR surface each kind of ground uses, packed into texture arrays so that one material draws them all. */

import {
  DataArrayTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
  Vector4,
} from 'three';
import type { SurfaceName } from '@/three';
import { recipe, surfaceMaps } from '@/three/surfaces';
import { TERRAINS, type TerrainDef, type TerrainId } from '../model/terrain';

/** Extra drawing that the ground shader adds to a layer. */
export const PATTERNS = {
  none: 0,
  checker: 1,
  mosaic: 2,
  carpet: 3,
  stars: 4,
  furrows: 5,
  plates: 6,
  web: 7,
  leaves: 8,
  cloud: 9,
  strata: 10,
} as const;

export interface LayerSpec {
  surface: SurfaceName;
  colors?: [string, string, string];
  /** Units covered by one tile. */
  tile?: number;
  /** Multiplies the roughness of the surface. */
  rough?: number;
  /** Strength of the relief. */
  relief?: number;
  /** Light of its own. */
  glow?: number;
  pattern?: keyof typeof PATTERNS;
  /** Height of small bumps in the ground. */
  bumps?: number;
}

const GROUND: Record<TerrainId, LayerSpec> = {
  void: { surface: 'obsidian' },
  grass: { surface: 'grass', bumps: 0.8 },
  meadow: { surface: 'grass', colors: ['#8fb04c', '#54762f', '#b0a052'], bumps: 0.8 },
  'dry-grass': { surface: 'grass', colors: ['#b8a955', '#7f6e35', '#93803f'], bumps: 0.8 },
  dirt: { surface: 'dirt', bumps: 0.9 },
  mud: { surface: 'mud', bumps: 0.9 },
  gravel: { surface: 'gravel', bumps: 0.4 },
  sand: { surface: 'sand', bumps: 1.2 },
  snow: { surface: 'snow', bumps: 1.4 },
  ice: { surface: 'ice', bumps: 0.12 },
  rock: { surface: 'stone', bumps: 1.7 },
  moss: { surface: 'moss', bumps: 1.2 },
  cave: { surface: 'stone', colors: ['#6f665f', '#443d39', '#5a5648'], bumps: 1.4 },
  forest: { surface: 'dirt', colors: ['#5f5f38', '#373823', '#7f7048'], bumps: 1.1 },
  leaves: { surface: 'dirt', colors: ['#7f5a34', '#4a3019', '#9b7242'], pattern: 'leaves', bumps: 0.9 },
  jungle: { surface: 'moss', colors: ['#447d38', '#234a24', '#7ea64c'], bumps: 1.2 },
  field: { surface: 'dirt', colors: ['#7a5638', '#4a3220', '#9b7a56'], pattern: 'furrows', bumps: 0.4 },
  flagstone: { surface: 'flagstone' },
  cobble: { surface: 'cobble' },
  brick: { surface: 'brick', tile: 1.4 },
  marble: { surface: 'marble' },
  checker: { surface: 'marble', pattern: 'checker' },
  planks: { surface: 'planks' },
  'dark-planks': { surface: 'planks', colors: ['#64442d', '#382316', '#1a100a'] },
  carpet: { surface: 'velvet', colors: ['#a3283b', '#701525', '#861d30'], tile: 1, pattern: 'carpet' },
  sandstone: { surface: 'sandstone' },
  metal: { surface: 'iron', pattern: 'plates' },
  mosaic: { surface: 'marble', pattern: 'mosaic' },
  shallows: { surface: 'sand', colors: ['#bda97c', '#8d7850', '#d6c598'], bumps: 0.8 },
  'deep-water': { surface: 'sand', colors: ['#7d7a62', '#535541', '#9a967a'], bumps: 1 },
  swamp: { surface: 'mud', colors: ['#5a5236', '#332f1d', '#24220f'], bumps: 1.1 },
  lava: { surface: 'obsidian', bumps: 0.6 },
  acid: { surface: 'stone', colors: ['#7c8453', '#4b5230', '#93a04c'], bumps: 0.8 },
  ash: { surface: 'dirt', colors: ['#6a6467', '#3f3b3e', '#928a8b'], bumps: 1 },
  scorched: { surface: 'dirt', colors: ['#46382e', '#211915', '#5e4a3a'], bumps: 1.1 },
  blight: { surface: 'dirt', colors: ['#5d3a6e', '#2d1b3b', '#80608c'], bumps: 1.2 },
  crystal: { surface: 'crystal', colors: ['#9d84e6', '#5a45a3', '#d8ccff'], glow: 0.22, bumps: 0.9 },
  cloud: { surface: 'snow', colors: ['#f6f7ff', '#cdd3f0', '#ffffff'], pattern: 'cloud', bumps: 2.4 },
  astral: { surface: 'obsidian', colors: ['#1c2166', '#0b0d30', '#4d48b4'], pattern: 'stars' },
  fungus: { surface: 'moss', colors: ['#8f63a8', '#4d3466', '#cb92cf'], bumps: 1.3 },
  seabed: { surface: 'sand', colors: ['#9fb79d', '#678471', '#cdd6b4'], bumps: 1.3 },
  web: { surface: 'stone', colors: ['#85827b', '#514f49', '#a29f95'], pattern: 'web', bumps: 0.8 },
  'old-road': { surface: 'cobble', colors: ['#8f8674', '#5b5344', '#6f6a4a'], bumps: 0.35 },
};

const CLIFFS: Record<TerrainDef['cliff'], LayerSpec> = {
  earth: { surface: 'dirt', colors: ['#7a5a40', '#4b3524', '#9a8468'], pattern: 'strata' },
  rock: { surface: 'stone', tile: 2.4 },
  brick: { surface: 'blocks' },
  sand: { surface: 'sandstone', pattern: 'strata' },
  snow: { surface: 'stone', colors: ['#b4c2d0', '#77889b', '#93a3b0'], tile: 2.4 },
  wood: { surface: 'planks', colors: ['#7a5233', '#48301c', '#24160c'] },
  metal: { surface: 'iron' },
  dark: { surface: 'stone', colors: ['#3b3848', '#1f1d2a', '#33304a'], tile: 2.4 },
};

/** Most layers one board can show. More than anyone paints, and it keeps memory in check. */
export const MAX_LAYERS = 28;

export const groundLayer = (terrain: TerrainDef) => GROUND[terrain.id as TerrainId] ?? GROUND.rock;

function arrayTexture(size: number, layers: number, srgb: boolean): DataArrayTexture {
  const data = new Uint8Array(size * size * layers * 4);
  if (srgb) data.fill(128);
  else for (let i = 0; i < data.length; i += 4) data.set([128, 128, 190, 255], i);
  const texture = new DataArrayTexture(data, size, size, layers);
  texture.format = RGBAFormat;
  texture.type = UnsignedByteType;
  texture.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export class LayerSet {
  /** Colour, with the height of the relief in alpha. */
  readonly albedo = { value: arrayTexture(1, 1, true) };
  /** Normal (x, y), roughness, occlusion. */
  readonly detail = { value: arrayTexture(1, 1, false) };
  /** Tiles per unit, roughness, relief, glow. */
  readonly info = { value: Array.from({ length: MAX_LAYERS }, () => new Vector4(0.5, 1, 1, 0)) };
  /** Metalness, pattern. */
  readonly more = { value: Array.from({ length: MAX_LAYERS }, () => new Vector4()) };
  private readonly names = new Map<string, number>();
  private readonly specs: LayerSpec[] = [];
  private readonly size: number;
  private room = 1;
  private disposed = false;
  onChange: () => void = () => {};

  constructor(size: number) {
    this.size = size;
  }

  ground(terrain: TerrainDef): number {
    return this.add(`g:${terrain.id}`, groundLayer(terrain));
  }

  cliff(terrain: TerrainDef): number {
    return this.add(`c:${terrain.cliff}`, CLIFFS[terrain.cliff]);
  }

  /** Makes sure that all these layers are there before the ground is drawn. */
  prepare(terrains: Iterable<TerrainDef>) {
    for (const terrain of terrains) {
      this.ground(terrain);
      this.cliff(terrain);
    }
    if (this.specs.length > this.room) this.grow();
  }

  private add(name: string, spec: LayerSpec): number {
    const known = this.names.get(name);
    if (known !== undefined) return known;
    if (this.specs.length >= MAX_LAYERS) return 0;
    const index = this.specs.length;
    this.specs.push(spec);
    this.names.set(name, index);
    this.info.value[index].set(1 / (spec.tile ?? recipe(spec.surface).size), spec.rough ?? 1, spec.relief ?? 1, spec.glow ?? 0);
    this.more.value[index].set(0, PATTERNS[spec.pattern ?? 'none'], 0, 0);
    if (index < this.room) this.load(index);
    return index;
  }

  /** Makes room for more layers. Filled ones are copied from the texture cache again. */
  private grow() {
    this.room = Math.min(MAX_LAYERS, Math.max(this.specs.length, this.room + 4));
    this.albedo.value.dispose();
    this.detail.value.dispose();
    this.albedo.value = arrayTexture(this.size, this.room, true);
    this.detail.value = arrayTexture(this.size, this.room, false);
    this.specs.forEach((_, index) => this.load(index));
  }

  private load(index: number) {
    const spec = this.specs[index];
    this.flat(index, spec);
    const maps = surfaceMaps(spec.surface, { colors: spec.colors, size: this.size });
    const { albedo } = this;
    const target = albedo.value;
    void maps.ready.then((ok) => {
      // The array may have grown in the meantime; then this layer is loaded again.
      if (!ok || this.disposed || target !== this.albedo.value) return;
      this.fill(
        index,
        maps.map.image as unknown as Picture,
        maps.normalMap.image as unknown as Picture,
        maps.orm.image as unknown as Picture,
      );
    });
  }

  /** One plain colour, until the real texture has been worked out. */
  private flat(index: number, spec: LayerSpec) {
    const rgb = Number.parseInt((spec.colors ?? recipe(spec.surface).colors)[0].slice(1), 16);
    const cells = this.size * this.size;
    const data = this.albedo.value.image.data as Uint8Array;
    for (let t = index * cells * 4, end = t + cells * 4; t < end; t += 4) {
      data[t] = ((rgb >> 16) & 255) * 0.86;
      data[t + 1] = ((rgb >> 8) & 255) * 0.86;
      data[t + 2] = (rgb & 255) * 0.86;
      data[t + 3] = 128;
    }
    this.albedo.value.needsUpdate = true;
  }

  private fill(index: number, map: Picture, normal: Picture, orm: Picture) {
    const { size } = this;
    if (map.width !== size) return;
    const cells = size * size;
    const start = index * cells * 4;
    const color = this.albedo.value.image.data as Uint8Array;
    const detail = this.detail.value.image.data as Uint8Array;
    let metal = 0;
    let low = 255;
    let high = 0;
    for (let i = 0; i < cells; i += 7) {
      const light = map.data[i * 4 + 1];
      if (light < low) low = light;
      if (light > high) high = light;
    }
    const span = Math.max(24, high - low);
    for (let i = 0; i < cells; i++) {
      const o = i * 4;
      const t = start + o;
      color[t] = map.data[o];
      color[t + 1] = map.data[o + 1];
      color[t + 2] = map.data[o + 2];
      // Crevices are dark and shaded, so brightness and occlusion stand in for the height.
      const height = ((map.data[o + 1] - low) / span) * 0.45 + (orm.data[o] / 255) * 0.55;
      color[t + 3] = Math.max(0, Math.min(255, height * 255));
      detail[t] = normal.data[o];
      detail[t + 1] = normal.data[o + 1];
      detail[t + 2] = orm.data[o + 1];
      detail[t + 3] = orm.data[o];
      metal += orm.data[o + 2];
    }
    this.more.value[index].x = metal / cells / 255;
    this.albedo.value.needsUpdate = true;
    this.detail.value.needsUpdate = true;
    this.onChange();
  }

  dispose() {
    this.disposed = true;
    this.albedo.value.dispose();
    this.detail.value.dispose();
  }
}

interface Picture {
  data: Uint8Array;
  width: number;
}

export const ALL_TERRAINS: readonly TerrainDef[] = TERRAINS;
