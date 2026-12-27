import {
  Color,
  DepthTexture,
  DirectionalLight,
  Fog,
  HalfFloatType,
  HemisphereLight,
  LinearFilter,
  NoToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Timer,
  UnsignedIntType,
  WebGLRenderer,
  WebGLRenderTarget,
  type ColorRepresentation,
  type Material,
  type Mesh,
  type Object3D,
  type PointLight,
  type SpotLight,
} from 'three';
import { subscribePref } from '@/core/storage/prefs';
import { environmentFor, mood, type MoodName } from './moods';
import { Bloom } from './pipeline/bloom';
import { FinalPass } from './pipeline/final';
import { GRADES, type Grade, type GradeName } from './pipeline/grade';
import { Occlusion } from './pipeline/occlusion';
import { Volumetrics, type BeamOptions } from './pipeline/volumetrics';
import {
  getQualityChoice,
  guessQuality,
  lowerQuality,
  QUALITY,
  QUALITY_PREF,
  type QualityChoice,
  type QualitySettings,
} from './quality';
import { PlanarReflection, type ReflectionOptions } from './reflections';
import { onSurfaceReady } from './surfaces/bake';

export interface StageOptions {
  canvas?: HTMLCanvasElement;
  mood?: MoodName;
  /** 'mood' shows the mood's sky, 'transparent' lets the page show through. Default 'mood'. */
  background?: 'mood' | 'transparent' | ColorRepresentation;
  /** Adds the mood's key light and fill light. Default true. */
  lights?: boolean;
  /** Half the width of the area where the key light throws shadows. Default 12 units. */
  shadowArea?: number;
  /** Fixes the quality. Default: what the person chose in the settings. */
  quality?: QualityChoice;
  fov?: number;
  near?: number;
  far?: number;
  /** Draws only after invalidate(), for still pictures. Default false. */
  onDemand?: boolean;
}

type FrameHandler = (delta: number, time: number) => void;

/**
 * A 3D VIEW
 * Renderer, camera, light and the whole picture pipeline in one object. Every 3D screen in the app
 * uses one, so that they all look and perform alike:
 *
 *   const stage = new Stage({ mood: 'tavern' });
 *   parent.append(stage.canvas);
 *   stage.scene.add(new Mesh(geometry, surface('planks', { mapping: 'world' })));
 *   stage.addReflection(floor);
 *   stage.addBeam(lamp);
 *   stage.onFrame((delta) => figure.update(delta));
 *
 * In React use <StageView onStage={…} />, which also handles size and clean-up.
 */
export class Stage {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  /** The mood's main light. It throws the shadows. */
  readonly key = new DirectionalLight();
  readonly fill = new HemisphereLight();
  readonly bloom = new Bloom();
  readonly volumetrics = new Volumetrics();
  readonly occlusion = new Occlusion();
  /** Strength of the glow around bright things. */
  bloomStrength = 0.9;
  quality: QualitySettings;
  grade: Grade = GRADES.neutral;
  /** Seconds since the stage started. */
  time = 0;
  width = 1;
  height = 1;

  private readonly options: StageOptions;
  private readonly final = new FinalPass();
  private readonly reflections = new Set<PlanarReflection>();
  private readonly environments = new Map<MoodName, ReturnType<typeof environmentFor>>();
  private readonly handlers = new Set<FrameHandler>();
  private readonly cleanups: (() => void)[] = [];
  private readonly timer = new Timer();
  private main: WebGLRenderTarget | null = null;
  private frame = 0;
  private running = false;
  private dirty = true;
  private visible = true;
  private slow = 0;
  private counted = 0;
  private pixelRatio = 1;
  private disposed = false;

  constructor(options: StageOptions = {}) {
    this.options = options;
    this.canvas = options.canvas ?? document.createElement('canvas');
    this.renderer = new WebGLRenderer({
      canvas: this.canvas,
      alpha: options.background === 'transparent',
      antialias: false,
      depth: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.camera = new PerspectiveCamera(options.fov ?? 38, 1, options.near ?? 0.1, options.far ?? 200);
    this.camera.position.set(6, 6, 9);
    this.camera.lookAt(0, 0, 0);
    this.quality = this.chooseQuality();
    this.canvas.addEventListener('webglcontextlost', this.onLost);
    this.cleanups.push(
      () => this.canvas.removeEventListener('webglcontextlost', this.onLost),
      onSurfaceReady(() => this.invalidate()),
      subscribePref(QUALITY_PREF, () => this.setQuality(getQualityChoice())),
    );
    if (options.lights !== false) this.addLights();
    this.setMood(options.mood ?? 'studio');
  }

  private readonly onLost = (event: Event) => event.preventDefault();

  private chooseQuality(choice: QualityChoice = this.options.quality ?? getQualityChoice()): QualitySettings {
    return QUALITY[choice === 'auto' ? guessQuality(this.renderer.getContext() as WebGL2RenderingContext) : choice];
  }

  setQuality(choice: QualityChoice) {
    this.quality = this.chooseQuality(this.options.quality ?? choice);
    this.slow = this.counted = 0;
    this.applyQuality();
  }

  private applyQuality() {
    const size = this.quality.shadowMapSize;
    this.scene.traverse((object) => {
      const light = object as DirectionalLight;
      if (!light.isLight || !light.shadow || light.shadow.mapSize.x === size) return;
      if (light === this.key) {
        light.shadow.mapSize.set(size, size);
        light.shadow.map?.depthTexture?.dispose();
        light.shadow.map?.dispose();
        light.shadow.map = null;
      }
    });
    this.resize(this.width, this.height);
  }

  private addLights() {
    const area = this.options.shadowArea ?? 12;
    const { shadow } = this.key;
    this.key.castShadow = true;
    shadow.mapSize.set(this.quality.shadowMapSize, this.quality.shadowMapSize);
    Object.assign(shadow.camera, { left: -area, right: area, top: area, bottom: -area, near: 0.5, far: area * 5 });
    shadow.bias = -0.0003;
    shadow.normalBias = 0.025;
    this.scene.add(this.key, this.key.target, this.fill);
  }

  /** Changes light, fog, surroundings and colour grade together. */
  setMood(name: MoodName) {
    const m = mood(name);
    let environment = this.environments.get(name);
    if (!environment) this.environments.set(name, (environment = environmentFor(this.renderer, name)));
    this.scene.environment = environment;
    this.scene.environmentIntensity = m.ambient;
    this.key.color.set(m.key.color);
    this.key.intensity = m.key.intensity;
    this.key.position.set(...m.key.from).normalize().multiplyScalar((this.options.shadowArea ?? 12) * 2.2).add(this.key.target.position);
    this.key.shadow.radius = m.key.softness;
    this.fill.color.set(m.fill.sky);
    this.fill.groundColor.set(m.fill.ground);
    this.fill.intensity = m.fill.intensity;
    this.volumetrics.strength = m.beams || 0.5;
    this.scene.fog = m.fog && this.options.background !== 'transparent' ? new Fog(m.fog.color, m.fog.near, m.fog.far) : null;
    const { background } = this.options;
    if (background === undefined || background === 'mood') this.scene.background = new Color(m.fog?.color ?? m.sky[1]);
    else if (background !== 'transparent') this.scene.background = new Color(background);
    this.setGrade(m.grade);
  }

  /** Moves the area that the key light shades, for example to where the camera looks. */
  aimLight(x: number, y: number, z: number) {
    const offset = this.key.position.clone().sub(this.key.target.position);
    this.key.target.position.set(x, y, z);
    this.key.position.copy(this.key.target.position).add(offset);
  }

  setGrade(grade: GradeName | Grade, change: Partial<Grade> = {}) {
    this.grade = { ...(typeof grade === 'string' ? GRADES[grade] : grade), ...change };
    this.final.setGrade(this.grade);
    this.invalidate();
  }

  /** Makes a flat, upward-facing mesh mirror the scene. Its material is patched right away. */
  addReflection(mesh: Mesh, options?: ReflectionOptions): PlanarReflection {
    const reflection = new PlanarReflection(mesh, options);
    this.reflections.add(reflection);
    reflection.setSize(this.width * this.pixelRatio, this.height * this.pixelRatio, this.quality.reflectionScale);
    for (const material of [mesh.material].flat() as Material[]) reflection.apply(material as never);
    this.invalidate();
    return reflection;
  }

  removeReflection(reflection: PlanarReflection) {
    this.reflections.delete(reflection);
    reflection.dispose();
  }

  /** Gives a spot or directional light a visible beam with real shadows in it. */
  addBeam(light: SpotLight | DirectionalLight, options?: BeamOptions) {
    this.volumetrics.addBeam(light, options);
  }

  /** Gives a torch or candle a glow in the air. */
  addGlow(light: PointLight, strength?: number) {
    this.volumetrics.addGlow(light, strength);
  }

  /** Runs before every frame. Returns a way to stop it. */
  onFrame(handler: FrameHandler): () => void {
    this.handlers.add(handler);
    this.invalidate();
    return () => {
      this.handlers.delete(handler);
    };
  }

  /** Draws again on the next frame. Only needed with `onDemand`. */
  invalidate() {
    this.dirty = true;
  }

  resize(width: number, height: number) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.pixelRatio = Math.min(globalThis.devicePixelRatio || 1, this.quality.pixelRatio);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.makeTargets();
    this.invalidate();
  }

  private makeTargets() {
    const w = Math.max(1, Math.floor(this.width * this.pixelRatio));
    const h = Math.max(1, Math.floor(this.height * this.pixelRatio));
    this.main?.depthTexture?.dispose();
    this.main?.dispose();
    this.main = new WebGLRenderTarget(w, h, {
      type: HalfFloatType,
      samples: this.quality.samples,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      generateMipmaps: false,
      depthTexture: new DepthTexture(w, h, UnsignedIntType),
    });
    this.bloom.setSize(w, h, this.quality.bloom ? this.quality.bloomLevels : 0);
    this.volumetrics.setSize(w, h, this.quality.volumetricSteps > 0 ? this.quality.volumetricScale : 0);
    this.occlusion.setSize(w, h, this.quality.occlusion);
    for (const reflection of this.reflections) reflection.setSize(w, h, this.quality.reflectionScale);
  }

  /** Draws one picture now. */
  render() {
    if (this.disposed) return;
    if (!this.main) this.makeTargets();
    const main = this.main!;
    const { renderer, scene, camera } = this;
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    // Shadows are worked out once per frame and shared by the mirror and the main picture.
    renderer.shadowMap.needsUpdate = true;
    for (const reflection of this.reflections) reflection.render(renderer, scene, camera);
    renderer.setRenderTarget(main);
    renderer.clear();
    renderer.render(scene, camera);
    const depth = main.depthTexture!;
    const occlusion = this.occlusion.render(renderer, camera, depth);
    const volume = this.volumetrics.render(renderer, camera, depth, this.time, this.quality.volumetricSteps);
    const glow = this.bloomStrength > 0 ? this.bloom.render(renderer, main.texture, main.width, main.height) : null;
    this.final.render(renderer, {
      scene: main.texture,
      bloom: glow,
      bloomStrength: this.bloomStrength * this.bloom.gain * 1.6,
      volume,
      occlusion,
      occlusionStrength: this.occlusion.strength,
      time: this.time,
      width: main.width,
      height: main.height,
      smooth: this.quality.samples === 0,
      target: null,
    });
  }

  start() {
    if (this.running || this.disposed) return;
    this.running = true;
    this.timer.update();
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      this.timer.update(now);
      if (!this.visible) return;
      const real = this.timer.getDelta();
      // The first picture can carry a time from before the start, so the step may never run backwards.
      const delta = Math.min(Math.max(real, 0), 0.1);
      this.time += delta;
      if (this.options.onDemand && !this.dirty) return;
      this.dirty = false;
      for (const handler of [...this.handlers]) handler(delta, this.time);
      this.render();
      this.watchSpeed(real);
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  /** Stops drawing while the view is off screen. */
  setVisible(visible: boolean) {
    this.visible = visible;
    if (visible) this.invalidate();
  }

  /** With automatic quality: steps down when frames take too long for a while. */
  private watchSpeed(seconds: number) {
    if ((this.options.quality ?? getQualityChoice()) !== 'auto' || this.options.onDemand) return;
    // The first second is spent on compiling shaders and says nothing about the speed.
    if (this.time < 2.5 || seconds > 0.5) return;
    this.counted++;
    this.slow += seconds;
    if (this.counted < 90) return;
    const average = this.slow / this.counted;
    this.counted = this.slow = 0;
    if (average > 0.03 && this.quality.level !== 'low') {
      this.quality = QUALITY[lowerQuality(this.quality.level)];
      this.applyQuality();
    }
  }

  /** A picture of the view, for portraits, tokens and thumbnails. */
  async snapshot(options: { width: number; height: number; transparent?: boolean; type?: string; quality?: number }): Promise<Blob> {
    const { width, height } = this;
    const { background, fog } = this.scene;
    const ratio = globalThis.devicePixelRatio;
    const wasRunning = this.running;
    this.stop();
    try {
      if (options.transparent) {
        this.scene.background = null;
        this.scene.fog = null;
      }
      this.resize(options.width / this.pixelRatio, options.height / this.pixelRatio);
      this.render();
      return await new Promise<Blob>((resolve, reject) =>
        this.canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be made'))),
          options.type ?? 'image/webp',
          options.quality ?? 0.92,
        ),
      );
    } finally {
      this.scene.background = background;
      this.scene.fog = fog;
      if (ratio) this.resize(width, height);
      if (wasRunning) this.start();
    }
  }

  /** Compiles every shader in the scene without blocking, so the first frames do not stutter. */
  async warmUp(extra?: Object3D) {
    if (extra) this.scene.add(extra);
    await this.renderer.compileAsync(this.scene, this.camera);
    if (extra) this.scene.remove(extra);
  }

  dispose() {
    if (this.disposed) return;
    this.stop();
    this.disposed = true;
    for (const cleanup of this.cleanups) cleanup();
    for (const reflection of this.reflections) reflection.dispose();
    this.reflections.clear();
    this.handlers.clear();
    for (const environment of this.environments.values()) environment.dispose();
    this.main?.depthTexture?.dispose();
    this.main?.dispose();
    this.key.shadow.map?.depthTexture?.dispose();
    this.key.shadow.map?.dispose();
    this.bloom.dispose();
    this.volumetrics.dispose();
    this.occlusion.dispose();
    this.final.dispose();
    this.timer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
