import { BackSide, Color, Group, Mesh, MathUtils, ShaderMaterial, SphereGeometry, SpotLight, Vector3 } from 'three';
import { gameMeta } from '@/core/game';
import { buildFigure, type Figure, type FigureSpec } from '@/figures';
import { completeLook, figureSpec, isHumanoid, patchLook } from '@/figures/humanoid';
import { moodForGame, Stage, whenSurfacesReady } from '@/three';

export type Framing = 'face' | 'half' | 'body';

export interface PictureOptions {
  width: number;
  height: number;
  /** 'face' is head and shoulders, 'half' shows what somebody holds, 'body' is the whole figure. */
  framing: Framing;
  /** No background, for cutting out or for laying on another picture. */
  transparent?: boolean;
  gameId?: string;
  /** Light from behind and the colour behind the head. */
  color?: string;
  /** Radians the figure is turned away from the viewer. */
  turn?: number;
  type?: 'image/webp' | 'image/png' | 'image/jpeg';
  /** Stands on a round miniature base. */
  base?: boolean;
}

interface Studio {
  stage: Stage;
  rim: SpotLight;
  wall: Mesh<SphereGeometry, ShaderMaterial>;
  dispose(): void;
}

let studio: Studio | null = null;
let closing: ReturnType<typeof setTimeout> | undefined;
/** Pictures are taken one after the other, all in one small hidden view. */
let queue: Promise<unknown> = Promise.resolve();

function open(gameId: string | undefined): Studio {
  clearTimeout(closing);
  const mood = moodForGame(gameId ?? 'freeform');
  if (studio) {
    studio.stage.setMood(mood);
    return studio;
  }
  const stage = new Stage({ mood, fov: 22, shadowArea: 3, onDemand: true, background: 'transparent', quality: 'high' });
  stage.scene.fog = null;
  const key = new SpotLight('#ffe9cc', 70, 14, 0.5, 0.8, 1.8);
  key.position.set(-2.6, 4.4, 4.4);
  key.target.position.set(0, 1, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.018;
  const rim = new SpotLight('#ffffff', 60, 12, 0.7, 0.8, 1.6);
  rim.position.set(2.6, 3.2, -3);
  rim.target.position.set(0, 1, 0);
  // From the viewer's side, for faces under hats and hoods.
  const fill = new SpotLight('#fff0e0', 26, 14, 0.5, 1, 1.5);
  fill.position.set(1.4, 0.9, 4.6);
  fill.target.position.set(0, 1.1, 0);
  stage.scene.add(key, key.target, rim, rim.target, fill, fill.target);
  const wall = new Mesh(
    new SphereGeometry(9, 32, 20),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: { uColor: { value: new Color('#345') } },
      vertexShader: 'varying vec4 vAt; void main() { vAt = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); gl_Position = vAt; }',
      fragmentShader: `uniform vec3 uColor; varying vec4 vAt;
        void main() {
          vec2 at = vAt.xy / vAt.w;
          float glow = exp( -dot( at - vec2( 0.1, 0.12 ), at - vec2( 0.1, 0.12 ) ) * 1.6 );
          gl_FragColor = vec4( uColor * ( 0.10 + 0.95 * glow ), 1.0 );
        }`,
    }),
  );
  wall.renderOrder = -10;
  wall.frustumCulled = false;
  stage.scene.add(wall);
  studio = {
    stage,
    rim,
    wall,
    dispose() {
      wall.geometry.dispose();
      wall.material.dispose();
      stage.dispose();
    },
  };
  return studio;
}

function closeLater() {
  clearTimeout(closing);
  closing = setTimeout(() => {
    studio?.dispose();
    studio = null;
  }, 20_000);
}

/** Puts the camera where the figure, or its face, fills the picture. */
export function frameFigure(stage: Stage, figure: Figure, holder: Group, framing: Framing, aspect: number) {
  const { camera } = stage;
  const half = Math.tan(MathUtils.degToRad(camera.fov) / 2);
  const aim = new Vector3();
  let tall: number;
  let wide: number;
  let lift: number;
  holder.updateWorldMatrix(true, true);
  if (framing === 'face') {
    if (isHumanoid(figure)) {
      const head = figure.headPoint(aim);
      aim.y -= head * 0.12;
      tall = head * 2.05;
    } else {
      aim.set(0, figure.height * 0.72, 0);
      tall = Math.max(figure.height * 0.72, figure.radius * 1.6);
    }
    wide = tall;
    lift = tall * 0.12;
  } else if (framing === 'half') {
    aim.set(0, figure.height * 0.68, 0);
    tall = figure.height * 0.78;
    wide = figure.height * 0.72;
    lift = figure.height * 0.12;
  } else {
    // With a raised sword or a long staff in view, but never so far away that the face gets lost.
    const scale = figure.group.scale.y;
    const reach = isHumanoid(figure) ? figure.reach() : { top: figure.height / scale, radius: figure.radius / scale };
    const top = Math.min(figure.height * 1.55, Math.max(figure.height, reach.top * scale));
    aim.set(0, top * 0.5, 0);
    tall = top * 1.1;
    wide = Math.max(Math.min(reach.radius * scale, figure.height * 0.85) * 2.1, figure.height * 0.62);
    lift = figure.height * 0.28;
  }
  const distance = Math.max(tall / 2 / half, wide / 2 / half / aspect);
  camera.position.set(aim.x, aim.y + lift, aim.z + distance);
  camera.lookAt(aim);
  camera.updateMatrixWorld();
}

/** For a picture of the face, nobody holds a hammer in front of it. */
function calm(spec: FigureSpec): FigureSpec {
  if (spec.builder !== 'humanoid') return spec;
  const look = completeLook(spec.params);
  const still = ['relaxed', 'thinking', 'crossed', 'wave'].includes(look.pose);
  return figureSpec(patchLook(look, { gear: { main: 'none', off: 'none' }, ...(still ? {} : { pose: 'relaxed' }) }), spec.scale);
}

/** A picture of a figure, taken out of sight. For portraits, tokens, print and sharing. */
export function takePicture(spec: FigureSpec, options: PictureOptions): Promise<Blob> {
  const job = queue.then(async () => {
    const { stage, rim, wall } = open(options.gameId);
    const theme = gameMeta(options.gameId)?.theme;
    const color = options.color ?? theme?.accent ?? '#ffb35c';
    rim.color.set(color);
    wall.visible = !options.transparent;
    wall.material.uniforms.uColor!.value.set(color).lerp(new Color(theme?.primary ?? '#345'), 0.5);
    const figure = await buildFigure(options.framing === 'face' ? calm(spec) : spec, { detail: 'preview', base: options.base, ringColor: options.color });
    const holder = new Group();
    try {
      holder.add(figure.group);
      holder.rotation.y = options.turn ?? 0.32;
      stage.scene.add(holder);
      figure.play('idle', { loop: true });
      if (isHumanoid(figure)) figure.settle();
      figure.update(0, 0);
      stage.resize(options.width, options.height);
      frameFigure(stage, figure, holder, options.framing, options.width / options.height);
      await stage.warmUp();
      // Figures bring their own material, so only a base of stone or wood is worth waiting for, and not forever.
      if (options.base) await Promise.race([whenSurfacesReady(), new Promise((resolve) => setTimeout(resolve, 6000))]);
      return await stage.snapshot({ width: options.width, height: options.height, transparent: options.transparent, type: options.type ?? 'image/webp', quality: 0.92 });
    } finally {
      holder.removeFromParent();
      figure.dispose();
      closeLater();
    }
  });
  queue = job.catch(() => undefined);
  return job;
}

/** The square portrait beside a hero's name. */
export const takePortrait = (spec: FigureSpec, gameId: string, color: string) => takePicture(spec, { width: 512, height: 512, framing: 'face', gameId, color });

/** Makes a photo small enough to save and to send to the others at the table. */
export async function shrinkPicture(file: Blob, most = 768): Promise<Blob> {
  const picture = await createImageBitmap(file);
  const side = Math.min(picture.width, picture.height);
  const size = Math.min(most, side);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d')!;
  pen.imageSmoothingQuality = 'high';
  // The middle of a wide picture, the upper part of a tall one, where the face is.
  pen.drawImage(picture, (picture.width - side) / 2, Math.min((picture.height - side) / 2, (picture.height - side) * 0.2), side, side, 0, 0, size, size);
  picture.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('This picture could not be read'))), 'image/webp', 0.9));
}
