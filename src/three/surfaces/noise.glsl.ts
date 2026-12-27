/** Noise that repeats without a seam: every function takes the number of cells across one tile. */
export const NOISE = /* glsl */ `
#define PI 3.14159265359
#define TAU 6.28318530718
#define sat(x) clamp(x, 0.0, 1.0)

uint pcg(uint v) {
  uint s = v * 747796405u + 2891336453u;
  uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}
uint cell(ivec2 c, ivec2 per, uint seed) {
  ivec2 w = ((c % per) + per) % per;
  return pcg(uint(w.x) + pcg(uint(w.y) + pcg(seed + uSeed)));
}
float h1(ivec2 c, ivec2 per, uint seed) { return float(cell(c, per, seed)) / 4294967295.0; }
vec2 h2(ivec2 c, ivec2 per, uint seed) {
  uint a = cell(c, per, seed);
  return vec2(float(a), float(pcg(a))) / 4294967295.0;
}
vec2 fade(vec2 f) { return f * f * f * (f * (f * 6.0 - 15.0) + 10.0); }

float grad(ivec2 c, ivec2 per, uint seed, vec2 f) {
  float a = h1(c, per, seed) * TAU;
  return dot(vec2(cos(a), sin(a)), f);
}
/* Smooth noise, about -1 to 1. */
float gnoise(vec2 uv, ivec2 per, uint seed) {
  vec2 p = uv * vec2(per);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  vec2 u = fade(f);
  float a = grad(i, per, seed, f);
  float b = grad(i + ivec2(1, 0), per, seed, f - vec2(1, 0));
  float c = grad(i + ivec2(0, 1), per, seed, f - vec2(0, 1));
  float d = grad(i + ivec2(1, 1), per, seed, f - vec2(1, 1));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 1.5;
}
float fbm(vec2 uv, ivec2 per, int octaves, float gain, uint seed) {
  float sum = 0.0, amp = 1.0, norm = 0.0;
  for (int i = 0; i < octaves; i++) {
    sum += amp * gnoise(uv, per, seed + uint(i) * 101u);
    norm += amp;
    amp *= gain;
    per *= 2;
  }
  return sum / norm * 1.25;
}
float fbm(vec2 uv, int per, int octaves, float gain, uint seed) { return fbm(uv, ivec2(per), octaves, gain, seed); }
/* Sharp crests, 0 to 1. */
float ridge(vec2 uv, int freq, int octaves, float gain, uint seed) {
  float sum = 0.0, amp = 1.0, norm = 0.0;
  ivec2 per = ivec2(freq);
  for (int i = 0; i < octaves; i++) {
    float n = 1.0 - abs(gnoise(uv, per, seed + uint(i) * 131u));
    sum += amp * n * n;
    norm += amp;
    amp *= gain;
    per *= 2;
  }
  return sum / norm;
}
/* x: distance to the nearest point, y: distance to the cell border, z: random number of the cell, w: second random */
vec4 voronoi(vec2 uv, ivec2 per, float jitter, uint seed) {
  vec2 p = uv * vec2(per);
  ivec2 n = ivec2(floor(p));
  vec2 f = fract(p);
  ivec2 mg = ivec2(0);
  vec2 mr = vec2(0.0);
  float md = 64.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 g = ivec2(i, j);
    vec2 r = vec2(g) + 0.5 + (h2(n + g, per, seed) - 0.5) * jitter - f;
    float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  float border = 64.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    ivec2 g = mg + ivec2(i, j);
    vec2 r = vec2(g) + 0.5 + (h2(n + g, per, seed) - 0.5) * jitter - f;
    if (dot(mr - r, mr - r) > 0.00001) border = min(border, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  vec2 id = h2(n + mg, per, seed + 77u);
  return vec4(sqrt(md), border, id);
}
vec4 voronoi(vec2 uv, int per, float jitter, uint seed) { return voronoi(uv, ivec2(per), jitter, seed); }
vec2 warp(vec2 uv, int per, float amount, uint seed) {
  return uv + amount * vec2(fbm(uv, per, 3, 0.5, seed), fbm(uv, per, 3, 0.5, seed + 900u));
}
/* Rows of blocks. xy: position inside the block 0..1, zw: which block */
vec4 blocks(vec2 uv, ivec2 per, float shift) {
  vec2 p = uv * vec2(per);
  float row = floor(p.y);
  p.x += mod(row, 2.0) * shift;
  return vec4(fract(p), mod(floor(p.x), float(per.x)), row);
}
/* 1 inside a rounded box, falling to 0 over the bevel. q is 0..1, gap and bevel in the same units */
float slab(vec2 q, vec2 aspect, float gap, float bevel, float radius) {
  vec2 d = abs(q - 0.5) * aspect - (0.5 * aspect - gap - radius);
  float dist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - radius;
  return 1.0 - smoothstep(-bevel, 0.0, dist);
}
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;
