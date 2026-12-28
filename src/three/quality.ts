import { getPref, setPref } from '@/core/storage/prefs';

/**
 * How much the 3D views draw. The person can choose a level in the settings. 'auto' starts from the
 * graphics card and steps down when frames take too long.
 */
export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';
export type QualityChoice = QualityLevel | 'auto';

export interface QualitySettings {
  level: QualityLevel;
  /** Highest device pixel ratio to draw at. */
  pixelRatio: number;
  /** Most pixels in one picture, in millions. Keeps a 4K screen from asking four times the work. */
  megapixels: number;
  /** Multisampling of the main picture. */
  samples: number;
  shadowMapSize: number;
  /** Size of the baked surface textures. */
  textureSize: number;
  anisotropy: number;
  bloom: boolean;
  bloomLevels: number;
  /** Ray steps through each beam of light. 0 switches volumetric light off. */
  volumetricSteps: number;
  /** Size of the volumetric picture compared to the screen. */
  volumetricScale: number;
  /** Size of the mirrored picture compared to the screen. 0 switches planar reflections off. */
  reflectionScale: number;
  /** Contact shading in corners. */
  occlusion: boolean;
  /** Looks around each point for it. Views with `rich` use it on medium as well. */
  occlusionSamples: number;
  /** Shadows that get softer with distance, in views with `rich`. */
  softShadows: boolean;
  /** Multiplies how many blades of grass, pebbles and sparks are scattered. */
  density: number;
}

export const QUALITY: Record<QualityLevel, QualitySettings> = {
  low: {
    level: 'low',
    pixelRatio: 1,
    megapixels: 1.6,
    samples: 0,
    shadowMapSize: 1024,
    textureSize: 256,
    anisotropy: 2,
    bloom: true,
    bloomLevels: 4,
    volumetricSteps: 0,
    volumetricScale: 0.25,
    reflectionScale: 0,
    occlusion: false,
    occlusionSamples: 0,
    softShadows: false,
    density: 0.35,
  },
  medium: {
    level: 'medium',
    pixelRatio: 1.5,
    megapixels: 2.6,
    samples: 2,
    shadowMapSize: 2048,
    textureSize: 512,
    anisotropy: 4,
    bloom: true,
    bloomLevels: 5,
    volumetricSteps: 18,
    volumetricScale: 0.35,
    reflectionScale: 0.35,
    occlusion: false,
    occlusionSamples: 8,
    softShadows: false,
    density: 0.65,
  },
  high: {
    level: 'high',
    pixelRatio: 2,
    megapixels: 4.2,
    samples: 4,
    shadowMapSize: 2048,
    textureSize: 1024,
    anisotropy: 8,
    bloom: true,
    bloomLevels: 6,
    volumetricSteps: 32,
    volumetricScale: 0.5,
    reflectionScale: 0.6,
    occlusion: true,
    occlusionSamples: 14,
    softShadows: true,
    density: 1,
  },
  ultra: {
    level: 'ultra',
    pixelRatio: 2,
    megapixels: 8.4,
    samples: 4,
    shadowMapSize: 4096,
    textureSize: 1024,
    anisotropy: 16,
    bloom: true,
    bloomLevels: 7,
    volumetricSteps: 56,
    volumetricScale: 0.5,
    reflectionScale: 1,
    occlusion: true,
    occlusionSamples: 20,
    softShadows: true,
    density: 1.4,
  },
};

const LEVELS: QualityLevel[] = ['low', 'medium', 'high', 'ultra'];
const PREF = 'graphics.quality';

export function getQualityChoice(): QualityChoice {
  const choice = getPref<QualityChoice>(PREF, 'auto');
  return choice === 'auto' || LEVELS.includes(choice) ? choice : 'auto';
}

export function setQualityChoice(choice: QualityChoice) {
  setPref(PREF, choice);
}

export const QUALITY_PREF = PREF;

/** A first guess from the graphics card and the kind of device. */
export function guessQuality(gl: WebGL2RenderingContext): QualityLevel {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(name)) return 'low';
  const touchOnly = typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;
  if (touchOnly) return 'medium';
  if (/intel.*(hd|uhd) graphics|mali|adreno|powervr/.test(name)) return 'medium';
  return 'high';
}

export function lowerQuality(level: QualityLevel): QualityLevel {
  return LEVELS[Math.max(0, LEVELS.indexOf(level) - 1)];
}
