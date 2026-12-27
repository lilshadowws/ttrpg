/**
 * SURFACE RECIPES
 * Each recipe is a small GLSL function that draws one seamless tile: colour, height, roughness,
 * metalness, occlusion and glow. The baker turns it into PBR textures the first time it is used.
 *
 * uA, uB and uC are the three colours of the recipe in linear space. Tintable recipes are drawn in
 * near white, so material.color sets the final colour.
 */
export interface Recipe {
  label: string;
  group: 'stone' | 'ground' | 'wood' | 'metal' | 'cloth' | 'body' | 'magic' | 'other';
  colors: [string, string, string];
  /** Near-white, coloured by material.color. */
  tint?: boolean;
  /** Units one tile covers. 1 unit is a 5-foot square. */
  size: number;
  /** Depth of the relief compared to the width of a tile. */
  relief: number;
  /** Strength of the darkening in gaps. */
  cavity?: number;
  roughness?: number;
  metalness?: number;
  glow?: boolean;
  /** Extra settings for MeshPhysicalMaterial. */
  physical?: {
    clearcoat?: number;
    clearcoatRoughness?: number;
    sheen?: number;
    sheenRoughness?: number;
    sheenColor?: string;
    iridescence?: number;
    transmission?: number;
    thickness?: number;
    ior?: number;
    anisotropy?: number;
    specularIntensity?: number;
  };
  glsl: string;
}

/* Shared shapes, added to every recipe that names them. */
const WOOD = /* glsl */ `
vec4 wood(vec2 uv, uint seed) { /* x along the grain. x: rings, y: fibres, z: pores, w: broad tone */
  float bend = fbm(uv, ivec2(2, 5), 3, 0.5, seed);
  float rings = 0.5 + 0.5 * sin(TAU * (uv.y * 7.0 + bend * 1.7));
  rings = mix(rings, 0.5 + 0.5 * sin(TAU * (uv.y * 19.0 + bend * 3.4)), 0.35);
  float fibres = fbm(uv + vec2(0.0, bend * 0.02), ivec2(5, 150), 3, 0.6, seed + 5u);
  float pores = smoothstep(0.35, 0.95, gnoise(uv + vec2(0.0, bend * 0.02), ivec2(14, 230), seed + 9u));
  return vec4(rings, fibres, pores, bend);
}
`;
const SCALES = /* glsl */ `
vec4 scaleRows(vec2 uv, ivec2 per, float radius) { /* x: height, y: distance to the rim, z: id, w: along */
  vec2 p = uv * vec2(per);
  float base = floor(p.y);
  for (int k = 1; k >= -1; k--) {
    float row = base + float(k);
    float shift = mod(row, 2.0) * 0.5;
    float col = floor(p.x - shift);
    vec2 d = vec2(p.x - shift - col - 0.5, p.y - row);
    float r = length(d * vec2(1.25, 1.0));
    if (r < radius) {
      float id = h1(ivec2(int(col), int(row)), per, 51u);
      float dome = 1.0 - pow(r / radius, 3.0);
      return vec4(0.35 + 0.35 * (1.0 - d.y / radius) * 0.5 + 0.35 * dome, 1.0 - r / radius, id, d.x);
    }
  }
  return vec4(0.0, 0.0, 0.5, 0.0);
}
`;

export const RECIPES = {
  /* ---------------------------------------------------------------- stone */
  stone: {
    label: 'Weathered rock', group: 'stone', colors: ['#8d8a84', '#5b5853', '#7d7f63'], size: 2, relief: 0.05,
    glsl: `S surf(vec2 uv) {
      vec2 w = warp(uv, 3, 0.05, 1u);
      float big = fbm(w, 3, 6, 0.55, 3u);
      float cracks = smoothstep(0.86, 0.99, ridge(w, 4, 3, 0.45, 9u));
      float grain = fbm(uv, 56, 3, 0.6, 21u);
      float h = 0.5 + big * 0.34 + grain * 0.06 - cracks * 0.2;
      vec3 c = mix(uB, uA, sat(0.5 + big * 0.75 + grain * 0.3));
      c = mix(c, uC, smoothstep(0.2, 0.75, fbm(uv, 5, 4, 0.55, 40u)) * 0.45);
      c *= 0.86 + 0.3 * grain * 0.5 - cracks * 0.45;
      return S(c, h, 0.84 + grain * 0.1 - big * 0.06, 0.0, 1.0, vec3(0.0));
    }`,
  },
  flagstone: {
    label: 'Dungeon flagstones', group: 'stone', colors: ['#87817a', '#57524d', '#4c5a36'], size: 2, relief: 0.035, cavity: 1.4,
    glsl: `S surf(vec2 uv) {
      vec2 w = uv + 0.004 * vec2(fbm(uv, 9, 3, 0.5, 2u), fbm(uv, 9, 3, 0.5, 8u));
      vec4 b = blocks(w, ivec2(2, 3), 0.5);
      ivec2 id = ivec2(b.zw);
      vec2 r = h2(id, ivec2(2, 3), 31u);
      float s = slab(b.xy, vec2(1.0, 0.667), 0.018, 0.035, 0.03);
      float big = fbm(uv, 5, 5, 0.55, 3u);
      float grain = fbm(uv, 60, 3, 0.6, 21u);
      float chips = smoothstep(0.45, 0.8, fbm(uv, 16, 3, 0.55, 61u)) * (1.0 - smoothstep(0.5, 1.0, s) * 0.8);
      float cracks = smoothstep(0.93, 1.0, ridge(warp(uv, 4, 0.04, 5u), 3, 3, 0.5, 19u + uint(id.x))) * step(0.55, r.x);
      float tilt = dot(b.xy - 0.5, r - 0.5) * 0.12;
      float h = s * (0.72 + big * 0.08 + grain * 0.025 + tilt + (r.y - 0.5) * 0.12 - chips * 0.14 - cracks * 0.12);
      vec3 c = mix(uB, uA, sat(0.5 + big * 0.6 + grain * 0.35 + (r.x - 0.5) * 0.7));
      float moss = (1.0 - s) * smoothstep(-0.2, 0.5, fbm(uv, 6, 4, 0.5, 80u));
      c = mix(c * mix(0.35, 1.0, s), uC, moss * 0.8);
      c *= 1.0 - cracks * 0.55;
      float worn = smoothstep(0.1, 0.6, big) * s;
      return S(c, h, 0.82 - worn * 0.28 + grain * 0.08 + moss * 0.1, 0.0, 1.0, vec3(0.0));
    }`,
  },
  cobble: {
    label: 'Cobblestones', group: 'stone', colors: ['#8b8580', '#4f4b48', '#5c4c3a'], size: 1.6, relief: 0.06, cavity: 1.5,
    glsl: `S surf(vec2 uv) {
      vec4 v = voronoi(warp(uv, 6, 0.01, 4u), 8, 0.72, 11u);
      float stone = smoothstep(0.03, 0.2, v.y);
      float dome = sqrt(sat(1.0 - v.x * v.x * 1.5));
      float grain = fbm(uv, 50, 3, 0.6, 21u);
      float h = stone * (0.45 + 0.45 * dome + (v.z - 0.5) * 0.12) + grain * 0.03;
      vec3 c = mix(uB, uA, sat(v.z * 0.9 + grain * 0.35 + 0.15));
      c = mix(uC * (0.7 + 0.4 * grain), c, stone);
      return S(c, h, mix(0.95, 0.6 + v.w * 0.2 + grain * 0.1, stone), 0.0, 1.0, vec3(0.0));
    }`,
  },
  brick: {
    label: 'Brick wall', group: 'stone', colors: ['#9a5a43', '#6d3a2b', '#a39a8c'], size: 1.2, relief: 0.03, cavity: 1.4,
    glsl: `S surf(vec2 uv) {
      vec2 w = uv + 0.003 * vec2(fbm(uv, 12, 3, 0.5, 2u), fbm(uv, 12, 3, 0.5, 8u));
      vec4 b = blocks(w, ivec2(4, 10), 0.5);
      vec2 r = h2(ivec2(b.zw), ivec2(4, 10), 31u);
      float s = slab(b.xy, vec2(2.5, 1.0), 0.07, 0.09, 0.08);
      float grain = fbm(uv, 48, 4, 0.6, 21u);
      float pits = smoothstep(0.35, 0.8, fbm(uv, 28, 2, 0.5, 71u));
      float h = mix(0.28 + grain * 0.05, 0.75 + (r.x - 0.5) * 0.14 + grain * 0.06 - pits * 0.12, s);
      vec3 c = mix(uB, uA, sat(r.y + grain * 0.4));
      c = mix(uC * (0.75 + grain * 0.25), c * (1.0 - pits * 0.25), s);
      return S(c, h, 0.9 - s * 0.06 + grain * 0.05, 0.0, 1.0, vec3(0.0));
    }`,
  },
  blocks: {
    label: 'Castle blocks', group: 'stone', colors: ['#97928a', '#65605a', '#47433f'], size: 2, relief: 0.04, cavity: 1.5,
    glsl: `S surf(vec2 uv) {
      vec2 w = uv + 0.004 * vec2(fbm(uv, 10, 3, 0.5, 2u), fbm(uv, 10, 3, 0.5, 8u));
      vec4 b = blocks(w, ivec2(3, 6), 0.5);
      vec2 r = h2(ivec2(b.zw), ivec2(3, 6), 31u);
      float s = slab(b.xy, vec2(2.0, 1.0), 0.05, 0.12, 0.07);
      float big = fbm(uv, 7, 5, 0.55, 3u);
      float grain = fbm(uv, 60, 3, 0.6, 21u);
      float h = mix(0.15, 0.72 + big * 0.13 + (r.x - 0.5) * 0.16, s) + grain * 0.03;
      vec3 c = mix(uB, uA, sat(0.45 + big * 0.5 + (r.y - 0.5) * 0.6 + grain * 0.3));
      c = mix(uC, c, s);
      return S(c, h, 0.88 + grain * 0.08, 0.0, 1.0, vec3(0.0));
    }`,
  },
  marble: {
    label: 'Polished marble', group: 'stone', colors: ['#e9e4dc', '#b9b0a6', '#5a5550'], size: 3, relief: 0.002, cavity: 0.2,
    physical: { clearcoat: 0.6, clearcoatRoughness: 0.08 },
    glsl: `S surf(vec2 uv) {
      vec2 w = warp(warp(uv, 2, 0.16, 1u), 5, 0.035, 7u);
      float veins = pow(ridge(w, 2, 5, 0.52, 9u), 9.0);
      float thin = smoothstep(0.965, 1.0, ridge(w, 3, 2, 0.4, 45u));
      float cloud = fbm(w, 3, 5, 0.5, 21u);
      vec3 c = mix(uA, uB, sat(0.4 + cloud * 0.7));
      c = mix(c, uC, sat(veins * 0.55 + thin * 0.75));
      return S(c, 0.5 - thin * 0.25, 0.16 + cloud * 0.03 + thin * 0.12, 0.0, 1.0, vec3(0.0));
    }`,
  },
  obsidian: {
    label: 'Obsidian', group: 'stone', colors: ['#16131c', '#0a090d', '#3a2d55'], size: 2, relief: 0.01, cavity: 0.3,
    physical: { clearcoat: 1, clearcoatRoughness: 0.04 },
    glsl: `S surf(vec2 uv) {
      vec2 w = warp(uv, 2, 0.12, 3u);
      float flow = 0.5 + 0.5 * sin(TAU * (fbm(w, 2, 4, 0.5, 5u) * 2.0));
      float facets = voronoi(w, 5, 0.9, 12u).z;
      vec3 c = mix(uB, uA, flow);
      c = mix(c, uC, smoothstep(0.82, 1.0, flow) * 0.5);
      return S(c, 0.5 + facets * 0.12, 0.08 + flow * 0.07, 0.0, 1.0, vec3(0.0));
    }`,
  },
  sandstone: {
    label: 'Sandstone', group: 'stone', colors: ['#d9b27c', '#b5854f', '#8f5f3a'], size: 2.4, relief: 0.04,
    glsl: `S surf(vec2 uv) {
      float bend = fbm(uv, 2, 4, 0.5, 3u);
      float layers = fbm(vec2(uv.x * 0.0 + 0.3, uv.y + bend * 0.05), ivec2(1, 24), 3, 0.6, 9u);
      float grain = fbm(uv, 80, 2, 0.6, 21u);
      float big = fbm(uv, 4, 4, 0.5, 33u);
      float h = 0.5 + layers * 0.25 + big * 0.18 + grain * 0.05;
      vec3 c = mix(uB, uA, sat(0.5 + layers * 0.8 + grain * 0.25));
      c = mix(c, uC, smoothstep(0.35, 0.9, -layers) * 0.6);
      return S(c, h, 0.92 + grain * 0.06, 0.0, 1.0, vec3(0.0));
    }`,
  },

  /* --------------------------------------------------------------- ground */
  grass: {
    label: 'Meadow', group: 'ground', colors: ['#6f9440', '#3d5a25', '#8a7a45'], size: 2.5, relief: 0.05,
    glsl: `S surf(vec2 uv) {
      float big = fbm(uv, 4, 4, 0.55, 3u);
      float blades = 0.0;
      for (int i = 0; i < 4; i++) {
        float a = float(i) * 0.785 + 0.3;
        ivec2 per = i == 0 ? ivec2(130, 18) : i == 1 ? ivec2(18, 130) : i == 2 ? ivec2(110, 24) : ivec2(24, 110);
        vec2 q = uv + 0.03 * vec2(fbm(uv, 7, 2, 0.5, 60u + uint(i)), fbm(uv, 7, 2, 0.5, 70u + uint(i)));
        blades = max(blades, gnoise(q, per, 90u + uint(i)) + 0.15 * sin(a));
      }
      float h = 0.4 + blades * 0.4 + big * 0.15;
      vec3 c = mix(uB, uA, sat(0.35 + blades * 0.6 + big * 0.45));
      c = mix(c, uC, smoothstep(0.35, 0.85, fbm(uv, 6, 4, 0.55, 40u)) * 0.5);
      return S(c, h, 0.93, 0.0, 1.0, vec3(0.0));
    }`,
  },
  dirt: {
    label: 'Packed earth', group: 'ground', colors: ['#7d6148', '#4f3a2a', '#9b8a74'], size: 2, relief: 0.05,
    glsl: `S surf(vec2 uv) {
      float big = fbm(uv, 4, 5, 0.55, 3u);
      float grain = fbm(uv, 44, 4, 0.6, 21u);
      vec4 v = voronoi(uv, 22, 1.0, 12u);
      float pebble = smoothstep(0.34, 0.2, v.x) * step(0.72, v.z);
      float h = 0.45 + big * 0.22 + grain * 0.1 + pebble * 0.25;
      vec3 c = mix(uB, uA, sat(0.5 + big * 0.6 + grain * 0.5));
      c = mix(c, uC * (0.7 + v.w * 0.5), pebble);
      return S(c, h, 0.95 - pebble * 0.2, 0.0, 1.0, vec3(0.0));
    }`,
  },
  mud: {
    label: 'Wet mud', group: 'ground', colors: ['#5a4433', '#33251b', '#241a13'], size: 2.2, relief: 0.05,
    glsl: `S surf(vec2 uv) {
      vec2 w = warp(uv, 4, 0.05, 3u);
      float big = fbm(w, 4, 5, 0.5, 3u);
      float grain = fbm(uv, 40, 3, 0.55, 21u);
      float h = 0.5 + big * 0.35 + grain * 0.05;
      float wet = 1.0 - smoothstep(0.38, 0.5, h);
      h = max(h, 0.4);
      vec3 c = mix(uB, uA, sat(0.5 + big * 0.7 + grain * 0.4));
      c = mix(c, uC, wet * 0.8);
      return S(c, h, mix(0.78 + grain * 0.1, 0.06, wet), 0.0, 1.0, vec3(0.0));
    }`,
  },
  sand: {
    label: 'Sand', group: 'ground', colors: ['#e0c08c', '#c09a62', '#f1dcb0'], size: 2.5, relief: 0.03,
    glsl: `S surf(vec2 uv) {
      float bend = fbm(uv, 3, 4, 0.5, 3u);
      float ripple = 0.5 + 0.5 * sin(TAU * (uv.y * 14.0 + bend * 2.2 + 0.25 * fbm(uv, 9, 2, 0.5, 8u)));
      float grain = fbm(uv, 120, 2, 0.7, 21u);
      float h = 0.4 + ripple * 0.28 * (0.6 + 0.4 * bend) + bend * 0.12 + grain * 0.05;
      vec3 c = mix(uB, uA, sat(0.35 + ripple * 0.5 + grain * 0.4));
      c = mix(c, uC, smoothstep(0.55, 0.95, grain + 0.4 * ripple) * 0.5);
      return S(c, h, 0.95, 0.0, 1.0, vec3(0.0));
    }`,
  },
  snow: {
    label: 'Snow', group: 'ground', colors: ['#f3f7fb', '#c9d8e8', '#ffffff'], size: 3, relief: 0.03, cavity: 0.5,
    glsl: `S surf(vec2 uv) {
      float big = fbm(uv, 3, 5, 0.45, 3u);
      float grain = fbm(uv, 110, 2, 0.7, 21u);
      float spark = smoothstep(0.985, 1.0, h1(ivec2(uv * 700.0), ivec2(700), 5u));
      float h = 0.5 + big * 0.35 + grain * 0.03;
      vec3 c = mix(uB, uA, sat(0.65 + big * 0.5 + grain * 0.1));
      return S(mix(c, uC, spark), h, mix(0.62 + grain * 0.12, 0.1, spark), 0.0, 1.0, vec3(0.0));
    }`,
  },
  gravel: {
    label: 'Gravel', group: 'ground', colors: ['#9a938a', '#5e5852', '#b8a68c'], size: 1.4, relief: 0.05, cavity: 1.4,
    glsl: `S surf(vec2 uv) {
      vec4 a = voronoi(uv, 14, 1.0, 11u);
      vec4 b = voronoi(uv + 0.37, 30, 1.0, 17u);
      float ha = sqrt(sat(1.0 - a.x * a.x * 2.2)) * smoothstep(0.02, 0.12, a.y);
      float hb = sqrt(sat(1.0 - b.x * b.x * 2.2)) * smoothstep(0.02, 0.12, b.y) * 0.55;
      float useA = step(hb, ha * step(0.35, a.z));
      float id = mix(b.z, a.w, useA);
      float grain = fbm(uv, 70, 2, 0.6, 21u);
      vec3 c = mix(uB, uA, id);
      c = mix(c, uC, step(0.8, fract(id * 7.3)) * 0.8) * (0.85 + grain * 0.3);
      float h = max(ha * step(0.35, a.z), hb);
      return S(c * (0.45 + 0.6 * h), h, 0.82 + grain * 0.1, 0.0, 1.0, vec3(0.0));
    }`,
  },
  moss: {
    label: 'Moss', group: 'ground', colors: ['#7c9a3c', '#3f5a22', '#a9b85a'], size: 1.5, relief: 0.05,
    glsl: `S surf(vec2 uv) {
      vec4 v = voronoi(warp(uv, 8, 0.02, 3u), 18, 1.0, 11u);
      float tuft = 1.0 - v.x;
      float fine = fbm(uv, 90, 3, 0.65, 21u);
      float big = fbm(uv, 4, 4, 0.5, 5u);
      float h = tuft * 0.6 + fine * 0.18 + big * 0.15;
      vec3 c = mix(uB, uA, sat(h * 1.05 + fine * 0.2));
      c = mix(c, uC, smoothstep(0.7, 1.0, h + v.z * 0.25) * 0.6);
      return S(c, h, 0.96, 0.0, 1.0, vec3(0.0));
    }`,
  },
  ice: {
    label: 'Ice', group: 'ground', colors: ['#cfe8f4', '#7fb4d1', '#ffffff'], size: 3, relief: 0.012, cavity: 0.3,
    physical: { clearcoat: 1, clearcoatRoughness: 0.06 },
    glsl: `S surf(vec2 uv) {
      vec2 w = warp(uv, 3, 0.06, 2u);
      float cracks = 1.0 - smoothstep(0.0, 0.03, voronoi(w, 3, 1.0, 11u).y);
      cracks = max(cracks, 0.5 * (1.0 - smoothstep(0.0, 0.03, voronoi(w + 0.2, 7, 1.0, 19u).y)));
      float cloud = fbm(w, 4, 5, 0.55, 3u);
      float frost = smoothstep(0.2, 0.8, fbm(uv, 12, 4, 0.6, 31u));
      vec3 c = mix(uB, uA, sat(0.5 + cloud * 0.6));
      c = mix(c, uC, sat(cracks * 0.65 + frost * 0.35));
      return S(c, 0.5 + cloud * 0.12 - cracks * 0.1, 0.08 + frost * 0.35 + cracks * 0.2, 0.0, 1.0, vec3(0.0));
    }`,
  },
  lava: {
    label: 'Lava', group: 'ground', colors: ['#2b1c18', '#0f0a09', '#ff5a14'], size: 3, relief: 0.05, glow: true,
    glsl: `S surf(vec2 uv) {
      vec2 w = warp(uv, 4, 0.05, 2u);
      vec4 v = voronoi(w, 5, 0.95, 11u);
      vec4 v2 = voronoi(w + 0.11, 11, 0.95, 15u);
      float crack = 1.0 - smoothstep(0.0, 0.16 + 0.08 * fbm(uv, 5, 3, 0.5, 9u), v.y);
      float small = (1.0 - smoothstep(0.0, 0.06, v2.y)) * smoothstep(-0.1, 0.5, fbm(uv, 4, 3, 0.5, 19u));
      float hot = sat(crack + small * 0.55);
      float grain = fbm(uv, 40, 4, 0.6, 21u);
      float h = (1.0 - hot) * (0.6 + grain * 0.18 + (v.z - 0.5) * 0.2);
      vec3 c = mix(uB, uA, sat(0.5 + grain * 0.8));
      vec3 glow = uC * hot * hot * 1.0 + vec3(1.0, 0.55, 0.16) * pow(hot, 6.0) * 0.6;
      return S(mix(c, uC * 0.25, hot), h, mix(0.9, 0.45, hot), 0.0, 1.0, glow);
    }`,
  },
  water: {
    label: 'Water', group: 'ground', colors: ['#1d5a66', '#0d2f3b', '#9fd6d2'], size: 4, relief: 0.03, cavity: 0,
    physical: { clearcoat: 1, clearcoatRoughness: 0.02 },
    glsl: `S surf(vec2 uv) {
      vec2 w = warp(uv, 3, 0.05, 2u);
      float waves = fbm(w, 5, 5, 0.52, 3u);
      float crest = ridge(w, 6, 3, 0.5, 9u);
      vec3 c = mix(uB, uA, sat(0.5 + waves * 0.6));
      c = mix(c, uC, smoothstep(0.86, 1.0, crest) * 0.22);
      return S(c, 0.5 + waves * 0.3 + crest * 0.2, 0.04, 0.0, 1.0, vec3(0.0));
    }`,
  },

  /* ----------------------------------------------------------------- wood */
  planks: {
    label: 'Old floorboards', group: 'wood', colors: ['#96673f', '#5c3a22', '#2c1a10'], size: 2, relief: 0.02, cavity: 1.4,
    glsl: `${WOOD} S surf(vec2 uv) {
      vec2 p = uv * vec2(2.0, 6.0);
      float row = floor(p.y);
      float shift = h1(ivec2(0, int(row)), ivec2(1, 6), 5u);
      vec2 q = vec2(fract(p.x + shift), fract(p.y));
      ivec2 id = ivec2(int(floor(p.x + shift)), int(row));
      vec2 r = h2(id, ivec2(2, 6), 31u);
      vec4 g = wood(uv + r * 3.0, 4u);
      float s = slab(q, vec2(3.0, 1.0), 0.02, 0.05, 0.02);
      float nail = 0.0;
      for (int i = 0; i < 2; i++) nail = max(nail, 1.0 - smoothstep(0.035, 0.05, length((q - vec2(0.03, i == 0 ? 0.25 : 0.75)) * vec2(3.0, 1.0))));
      float h = s * (0.7 + g.x * 0.09 + g.y * 0.07 - g.z * 0.12 + (r.x - 0.5) * 0.14) - nail * 0.08;
      vec3 c = mix(uB, uA, sat(0.25 + g.x * 0.5 + g.y * 0.3 + (r.y - 0.5) * 0.6));
      c = mix(c, uC, sat(g.z * 0.5 + (1.0 - s) * 0.95));
      c = mix(c, vec3(0.12, 0.11, 0.1), nail);
      float wear = smoothstep(0.0, 0.7, fbm(uv, 3, 4, 0.5, 90u));
      return S(c, h, mix(0.72 - wear * 0.25 + g.y * 0.1, 0.4, nail), nail * 0.8, 1.0, vec3(0.0));
    }`,
  },
  wood: {
    label: 'Polished wood', group: 'wood', colors: ['#7a4526', '#43230f', '#241107'], size: 2.4, relief: 0.004, cavity: 0.4,
    physical: { clearcoat: 0.55, clearcoatRoughness: 0.18 },
    glsl: `${WOOD} S surf(vec2 uv) {
      vec4 g = wood(uv, 4u);
      vec3 c = mix(uB, uA, sat(0.18 + g.x * 0.62 + g.y * 0.35 + g.w * 0.25));
      c = mix(c, uC, g.z * 0.55);
      return S(c, 0.6 + g.y * 0.12 - g.z * 0.3 + g.x * 0.06, 0.34 + g.z * 0.25 + g.y * 0.07, 0.0, 1.0, vec3(0.0));
    }`,
  },
  bark: {
    label: 'Bark', group: 'wood', colors: ['#7a5c42', '#3a291d', '#6f7a4a'], size: 1, relief: 0.09, cavity: 1.5,
    glsl: `S surf(vec2 uv) {
      vec2 w = uv + vec2(fbm(uv, ivec2(6, 2), 3, 0.5, 3u) * 0.04, 0.0);
      vec4 v = voronoi(w, ivec2(9, 3), 0.95, 11u);
      float plate = smoothstep(0.02, 0.3, v.y);
      float fib = fbm(uv, ivec2(60, 8), 3, 0.6, 21u);
      float h = plate * (0.6 + v.z * 0.15) + fib * 0.12;
      vec3 c = mix(uB, uA, sat(plate * 0.8 + fib * 0.45));
      c = mix(c, uC, smoothstep(0.3, 0.8, fbm(uv, 5, 4, 0.5, 44u)) * 0.4 * plate);
      return S(c, h, 0.95, 0.0, 1.0, vec3(0.0));
    }`,
  },

  /* ---------------------------------------------------------------- metal */
  iron: {
    label: 'Hammered iron', group: 'metal', colors: ['#8b8d92', '#55575c', '#6b4a35'], size: 1, relief: 0.025, metalness: 1,
    glsl: `S surf(vec2 uv) {
      vec4 v = voronoi(warp(uv, 5, 0.02, 4u), 9, 0.95, 11u);
      float dent = v.x * v.x;
      float grain = fbm(uv, 60, 3, 0.6, 21u);
      float rust = smoothstep(0.45, 0.85, fbm(uv, 5, 5, 0.6, 33u) + grain * 0.15);
      vec3 c = mix(uB, uA, sat(0.55 + grain * 0.4 + dent * 0.3));
      c = mix(c, uC, rust * 0.7);
      return S(c, 0.35 + dent * 0.55 + grain * 0.04 + rust * 0.05, 0.42 + grain * 0.12 + rust * 0.4, 1.0 - rust * 0.75, 1.0, vec3(0.0));
    }`,
  },
  steel: {
    label: 'Brushed steel', group: 'metal', colors: ['#d4d8de', '#a9afb8', '#7e858f'], size: 1, relief: 0.003, metalness: 1, cavity: 0.3,
    glsl: `S surf(vec2 uv) {
      float brush = fbm(uv, ivec2(6, 260), 3, 0.65, 3u);
      float smudge = fbm(uv, 4, 4, 0.5, 21u);
      float scratch = smoothstep(0.985, 1.0, ridge(warp(uv, 3, 0.03, 5u), 7, 1, 0.5, 45u));
      vec3 c = mix(uB, uA, sat(0.6 + brush * 0.4 + smudge * 0.3));
      c = mix(c, uC, scratch * 0.5);
      return S(c, 0.5 + brush * 0.3 - scratch * 0.3, 0.26 + brush * 0.08 + smudge * 0.08 + scratch * 0.15, 1.0, 1.0, vec3(0.0));
    }`,
  },
  gold: {
    label: 'Gold', group: 'metal', colors: ['#f6cf72', '#d79a35', '#7d4e14'], size: 1, relief: 0.004, metalness: 1, cavity: 0.4,
    glsl: `S surf(vec2 uv) {
      float smudge = fbm(uv, 5, 4, 0.55, 3u);
      float grain = fbm(uv, 90, 2, 0.6, 21u);
      float scratch = smoothstep(0.98, 1.0, ridge(warp(uv, 3, 0.04, 5u), 6, 1, 0.5, 45u));
      vec3 c = mix(uB, uA, sat(0.62 + smudge * 0.5));
      c = mix(c, uC, scratch * 0.35);
      return S(c, 0.5 + grain * 0.06 - scratch * 0.25, 0.2 + smudge * 0.09 + grain * 0.05 + scratch * 0.1, 1.0, 1.0, vec3(0.0));
    }`,
  },
  bronze: {
    label: 'Aged bronze', group: 'metal', colors: ['#b98149', '#6e4423', '#4f9a84'], size: 1, relief: 0.012, metalness: 1,
    glsl: `S surf(vec2 uv) {
      float big = fbm(uv, 5, 5, 0.58, 3u);
      float grain = fbm(uv, 60, 3, 0.6, 21u);
      float patina = smoothstep(0.15, 0.75, fbm(warp(uv, 4, 0.05, 6u), 6, 5, 0.6, 33u) + grain * 0.2);
      vec3 c = mix(uB, uA, sat(0.6 + big * 0.5));
      c = mix(c, uC, patina * 0.85);
      return S(c, 0.5 + big * 0.12 + patina * 0.1 + grain * 0.04, 0.32 + big * 0.08 + patina * 0.45, 1.0 - patina * 0.85, 1.0, vec3(0.0));
    }`,
  },

  /* ---------------------------------------------------------------- cloth */
  felt: {
    label: 'Felt', group: 'cloth', colors: ['#ffffff', '#cfcfcf', '#e8e8e8'], tint: true, size: 1, relief: 0.012,
    physical: { sheen: 0.7, sheenRoughness: 0.75 },
    glsl: `S surf(vec2 uv) {
      float a = fbm(warp(uv, 24, 0.012, 2u), 70, 3, 0.7, 3u);
      float b = ridge(warp(uv, 30, 0.02, 12u), 46, 2, 0.6, 9u);
      float soft = fbm(uv, 5, 3, 0.5, 21u);
      float h = 0.45 + a * 0.25 + b * 0.25;
      vec3 c = mix(uB, uA, sat(0.45 + a * 0.4 + b * 0.35 + soft * 0.15));
      return S(c, h, 0.96, 0.0, 1.0, vec3(0.0));
    }`,
  },
  linen: {
    label: 'Woven cloth', group: 'cloth', colors: ['#ffffff', '#b9b9b9', '#dddddd'], tint: true, size: 0.35, relief: 0.03,
    physical: { sheen: 0.35, sheenRoughness: 0.6 },
    glsl: `S surf(vec2 uv) {
      vec2 w = uv + 0.0025 * vec2(fbm(uv, 14, 2, 0.5, 2u), fbm(uv, 14, 2, 0.5, 8u));
      vec2 p = w * 36.0;
      ivec2 i = ivec2(floor(p));
      vec2 f = fract(p) - 0.5;
      bool over = ((i.x + i.y) & 1) == 0;
      float across = over ? f.y : f.x;
      float along = over ? f.x : f.y;
      float thread = sqrt(sat(1.0 - across * across * 4.4)) * (0.72 + 0.28 * cos(along * PI));
      float tone = h1(over ? ivec2(0, i.y) : ivec2(i.x, 1), ivec2(36), 31u);
      float fibre = gnoise(w, over ? ivec2(72, 330) : ivec2(330, 72), 9u);
      vec3 c = mix(uB, uA, sat(thread * 0.75 + tone * 0.25 + fibre * 0.12));
      return S(c, thread * 0.85 + fibre * 0.06, 0.9, 0.0, 1.0, vec3(0.0));
    }`,
  },
  velvet: {
    label: 'Velvet', group: 'cloth', colors: ['#ffffff', '#a8a8a8', '#cccccc'], tint: true, size: 1.4, relief: 0.01,
    physical: { sheen: 1, sheenRoughness: 0.32 },
    glsl: `S surf(vec2 uv) {
      float crush = fbm(warp(uv, 3, 0.09, 3u), 4, 4, 0.5, 5u);
      float pile = fbm(uv, 150, 2, 0.7, 21u);
      vec3 c = mix(uB, uA, sat(0.45 + crush * 0.6 + pile * 0.12));
      return S(c, 0.5 + crush * 0.35 + pile * 0.12, 0.88, 0.0, 1.0, vec3(0.0));
    }`,
  },
  leather: {
    label: 'Leather', group: 'cloth', colors: ['#ffffff', '#9a9a9a', '#6a6a6a'], tint: true, size: 0.7, relief: 0.018,
    physical: { clearcoat: 0.18, clearcoatRoughness: 0.5 },
    glsl: `S surf(vec2 uv) {
      vec4 v = voronoi(warp(uv, 9, 0.014, 4u), 26, 0.95, 11u);
      vec4 v2 = voronoi(uv, 58, 1.0, 14u);
      float grain = smoothstep(0.0, 0.22, v.y) * (0.85 + 0.15 * smoothstep(0.0, 0.2, v2.y));
      float wear = fbm(uv, 4, 5, 0.55, 21u);
      float creases = smoothstep(0.9, 1.0, ridge(warp(uv, 3, 0.07, 7u), 3, 2, 0.5, 33u));
      float h = grain * 0.6 + wear * 0.08 - creases * 0.25;
      vec3 c = mix(uC, mix(uB, uA, sat(0.55 + wear * 0.55)), 0.35 + 0.65 * grain);
      c *= 1.0 - creases * 0.35;
      return S(c, h, 0.55 + (1.0 - grain) * 0.25 - wear * 0.1, 0.0, 1.0, vec3(0.0));
    }`,
  },
  parchment: {
    label: 'Parchment', group: 'cloth', colors: ['#ead9b5', '#c9ab78', '#8a6238'], size: 2, relief: 0.006,
    glsl: `S surf(vec2 uv) {
      float stain = fbm(warp(uv, 3, 0.08, 3u), 3, 5, 0.55, 5u);
      float fibre = fbm(uv, ivec2(40, 90), 3, 0.6, 21u);
      float spot = smoothstep(0.62, 0.95, fbm(uv, 9, 4, 0.6, 33u));
      vec3 c = mix(uB, uA, sat(0.62 + stain * 0.55 + fibre * 0.12));
      c = mix(c, uC, spot * 0.28);
      return S(c, 0.5 + fibre * 0.2 + stain * 0.1, 0.92, 0.0, 1.0, vec3(0.0));
    }`,
  },

  /* ----------------------------------------------------------------- body */
  skin: {
    label: 'Skin', group: 'body', colors: ['#ffffff', '#dcc7bd', '#e6a596'], tint: true, size: 0.6, relief: 0.006, cavity: 0.6,
    physical: { sheen: 0.25, sheenRoughness: 0.55, sheenColor: '#ffb9a0' },
    glsl: `S surf(vec2 uv) {
      vec4 v = voronoi(uv, 60, 1.0, 11u);
      float pores = smoothstep(0.0, 0.18, v.y);
      float tone = fbm(uv, 5, 5, 0.55, 3u);
      float flush = smoothstep(0.15, 0.8, fbm(uv, 3, 4, 0.5, 33u));
      vec3 c = mix(uB, uA, sat(0.72 + tone * 0.35));
      c = mix(c, uC, flush * 0.18);
      return S(c, 0.5 + pores * 0.25 + tone * 0.08, 0.55 + tone * 0.06 + (1.0 - pores) * 0.1, 0.0, 1.0, vec3(0.0));
    }`,
  },
  scales: {
    label: 'Scales', group: 'body', colors: ['#ffffff', '#8f8f8f', '#555555'], tint: true, size: 0.5, relief: 0.07, cavity: 1.5,
    physical: { clearcoat: 0.35, clearcoatRoughness: 0.35 },
    glsl: `${SCALES} S surf(vec2 uv) {
      vec4 s = scaleRows(uv + 0.003 * vec2(fbm(uv, 8, 2, 0.5, 3u), fbm(uv, 8, 2, 0.5, 7u)), ivec2(9, 14), 1.02);
      float ridgeLine = exp(-s.w * s.w * 60.0);
      float grain = fbm(uv, 70, 2, 0.6, 21u);
      float h = s.x * 0.8 + ridgeLine * 0.08 + grain * 0.03;
      vec3 c = mix(uB, uA, sat(0.35 + s.y * 0.8 + (s.z - 0.5) * 0.35));
      c = mix(uC, c, smoothstep(0.0, 0.16, s.y));
      return S(c, h, 0.42 + (1.0 - s.y) * 0.25 + grain * 0.06, 0.0, 1.0, vec3(0.0));
    }`,
  },
  fur: {
    label: 'Fur', group: 'body', colors: ['#ffffff', '#8e8e8e', '#5e5e5e'], tint: true, size: 0.6, relief: 0.05,
    physical: { sheen: 0.4, sheenRoughness: 0.5 },
    glsl: `S surf(vec2 uv) {
      vec2 w = uv + vec2(0.035 * fbm(uv, 4, 3, 0.5, 3u), 0.0);
      float locks = fbm(w, ivec2(16, 4), 3, 0.55, 5u);
      float hair = fbm(w + vec2(locks * 0.012, 0.0), ivec2(120, 10), 3, 0.65, 9u);
      float tips = smoothstep(0.1, 0.8, hair + locks * 0.5);
      vec3 c = mix(uB, uA, sat(0.45 + hair * 0.5 + locks * 0.35));
      c = mix(uC, c, sat(0.65 + locks * 0.6));
      return S(c, 0.45 + hair * 0.28 + locks * 0.28, 0.82 - tips * 0.12, 0.0, 1.0, vec3(0.0));
    }`,
  },
  feathers: {
    label: 'Feathers', group: 'body', colors: ['#ffffff', '#9a9a9a', '#6a6a6a'], tint: true, size: 0.7, relief: 0.05, cavity: 1.3,
    glsl: `${SCALES} S surf(vec2 uv) {
      vec4 s = scaleRows(uv, ivec2(7, 10), 1.08);
      float shaft = exp(-s.w * s.w * 900.0);
      float barbs = 0.5 + 0.5 * sin((s.y * 26.0 + abs(s.w) * 46.0));
      barbs = mix(0.5, barbs, 0.6);
      vec3 c = mix(uB, uA, sat(0.3 + s.y * 0.8 + barbs * 0.2 + (s.z - 0.5) * 0.3));
      c = mix(c, uA, shaft * 0.7);
      c = mix(uC, c, smoothstep(0.0, 0.1, s.y));
      return S(c, s.x * 0.75 + shaft * 0.12 + barbs * 0.05, 0.7, 0.0, 1.0, vec3(0.0));
    }`,
  },
  bone: {
    label: 'Bone', group: 'body', colors: ['#efe6cf', '#c4b38e', '#7a6646'], size: 0.8, relief: 0.02,
    glsl: `S surf(vec2 uv) {
      float big = fbm(uv, 4, 5, 0.55, 3u);
      float line = fbm(uv, ivec2(50, 5), 3, 0.6, 9u);
      float pits = smoothstep(0.5, 0.9, fbm(uv, 34, 2, 0.5, 21u));
      vec3 c = mix(uB, uA, sat(0.62 + big * 0.5 + line * 0.25));
      c = mix(c, uC, sat(pits * 0.5 + smoothstep(0.35, 0.9, -big) * 0.4));
      return S(c, 0.55 + big * 0.15 + line * 0.1 - pits * 0.25, 0.62 + pits * 0.2, 0.0, 1.0, vec3(0.0));
    }`,
  },
  chitin: {
    label: 'Shell plates', group: 'body', colors: ['#ffffff', '#6f6f6f', '#3a3a3a'], tint: true, size: 0.9, relief: 0.04, cavity: 1.4,
    physical: { clearcoat: 0.8, clearcoatRoughness: 0.2, iridescence: 0.35 },
    glsl: `S surf(vec2 uv) {
      vec4 v = voronoi(warp(uv, 5, 0.02, 4u), 6, 0.8, 11u);
      float plate = smoothstep(0.0, 0.13, v.y);
      float rings = 0.5 + 0.5 * sin(v.x * 34.0 + fbm(uv, 8, 2, 0.5, 8u) * 2.0);
      float grain = fbm(uv, 60, 2, 0.6, 21u);
      vec3 c = mix(uC, mix(uB, uA, sat(0.5 + rings * 0.22 + (1.0 - v.x) * 0.3 + grain * 0.15)), plate);
      return S(c, plate * (0.6 + (1.0 - v.x) * 0.25) + rings * 0.03, 0.3 + (1.0 - plate) * 0.4 + grain * 0.06, 0.0, 1.0, vec3(0.0));
    }`,
  },
  slime: {
    label: 'Slime', group: 'body', colors: ['#ffffff', '#b7b7b7', '#e9e9e9'], tint: true, size: 1, relief: 0.03, cavity: 0.4,
    physical: { clearcoat: 1, clearcoatRoughness: 0.05 },
    glsl: `S surf(vec2 uv) {
      vec4 v = voronoi(warp(uv, 4, 0.05, 4u), 7, 1.0, 11u);
      float bubble = smoothstep(0.34, 0.3, v.x) * step(0.62, v.z);
      float flow = fbm(warp(uv, 3, 0.08, 6u), 4, 4, 0.5, 3u);
      vec3 c = mix(uB, uA, sat(0.5 + flow * 0.6));
      c = mix(c, uC, bubble * 0.6);
      return S(c, 0.5 + flow * 0.25 + bubble * sqrt(sat(1.0 - v.x * 3.0)) * 0.35, 0.1 + flow * 0.04, 0.0, 1.0, vec3(0.0));
    }`,
  },

  /* ---------------------------------------------------------------- magic */
  crystal: {
    label: 'Crystal', group: 'magic', colors: ['#ffffff', '#a9a9c4', '#ffffff'], tint: true, size: 1, relief: 0.05, cavity: 0.4,
    physical: { clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0.5 },
    glsl: `S surf(vec2 uv) {
      vec4 v = voronoi(uv, ivec2(5, 3), 0.95, 11u);
      float facet = dot(vec2(v.z, v.w) - 0.5, fract(uv * vec2(5.0, 3.0)) - 0.5);
      float inner = fbm(warp(uv, 3, 0.1, 5u), 4, 4, 0.55, 3u);
      float edge = 1.0 - smoothstep(0.0, 0.03, v.y);
      vec3 c = mix(uB, uA, sat(0.5 + facet * 1.4 + inner * 0.4));
      return S(mix(c, uC, edge * 0.6), 0.5 + facet * 0.7, 0.07 + inner * 0.04 + edge * 0.1, 0.0, 1.0, vec3(0.0));
    }`,
  },
  runes: {
    label: 'Glowing runes', group: 'magic', colors: ['#4a4a55', '#2a2a33', '#58d8ff'], size: 2, relief: 0.03, glow: true,
    glsl: `
    float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * sat(dot(pa, ba) / dot(ba, ba))); }
    float glyph(vec2 q, ivec2 id, ivec2 per) {
      float d = 9.0;
      for (int i = 0; i < 4; i++) {
        vec2 a = floor(h2(id * 7 + ivec2(i, 3), per * 7, 40u) * 3.0) * 0.5 - 0.5;
        vec2 b = floor(h2(id * 7 + ivec2(i, 5), per * 7, 41u) * 3.0) * 0.5 - 0.5;
        if (a != b) d = min(d, seg(q, a, b));
      }
      return min(d, seg(q, vec2(0.0, -0.5), vec2(0.0, 0.5)));
    }
    S surf(vec2 uv) {
      float big = fbm(uv, 4, 5, 0.55, 3u);
      float grain = fbm(uv, 56, 3, 0.6, 21u);
      ivec2 per = ivec2(6, 4);
      vec2 p = uv * vec2(per);
      ivec2 id = ivec2(floor(p));
      vec2 q = (fract(p) - 0.5) * vec2(2.3, 1.75);
      float on = step(0.3, h1(id, per, 61u));
      float d = glyph(q, id, per);
      float line = (1.0 - smoothstep(0.045, 0.075, d)) * on;
      float halo = exp(-d * 9.0) * on;
      vec3 c = mix(uB, uA, sat(0.5 + big * 0.7 + grain * 0.4));
      float h = 0.6 + big * 0.16 + grain * 0.05 - line * 0.35;
      return S(c * (1.0 - line * 0.6), h, 0.8 + grain * 0.1, 0.0, 1.0, uC * (line * 0.95 + halo * 0.12));
    }`,
  },

  /* ---------------------------------------------------------------- other */
  plain: {
    label: 'Painted resin', group: 'other', colors: ['#ffffff', '#ececec', '#f6f6f6'], tint: true, size: 0.8, relief: 0.003, cavity: 0.3,
    glsl: `S surf(vec2 uv) {
      float brush = fbm(warp(uv, 6, 0.02, 4u), ivec2(12, 50), 3, 0.6, 3u);
      float soft = fbm(uv, 5, 4, 0.5, 21u);
      return S(mix(uB, uA, sat(0.6 + soft * 0.4 + brush * 0.2)), 0.5 + brush * 0.25, 0.5 + soft * 0.08 + brush * 0.05, 0.0, 1.0, vec3(0.0));
    }`,
  },
} as const satisfies Record<string, Recipe>;

export type SurfaceName = keyof typeof RECIPES;

export const recipe = (name: SurfaceName): Recipe => RECIPES[name];
