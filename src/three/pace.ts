/** How often a view draws, and how hard the graphics card works for it. */

interface TimerQuery {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

/** Asks the graphics card how long a picture took. Some browsers do not tell; then `ms` stays null. */
export class GpuClock {
  /** Average of the last pictures in milliseconds. */
  ms: number | null = null;
  private readonly gl: WebGL2RenderingContext;
  private readonly ext: TimerQuery | null;
  private readonly waiting: WebGLQuery[] = [];
  private open = false;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerQuery | null;
  }

  begin() {
    const { gl, ext } = this;
    this.collect();
    if (!ext || this.waiting.length > 3) return;
    const query = gl.createQuery();
    if (!query) return;
    gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
    this.waiting.push(query);
    this.open = true;
  }

  end() {
    if (this.open) this.gl.endQuery(this.ext!.TIME_ELAPSED_EXT);
    this.open = false;
  }

  private collect() {
    const { gl, ext, waiting } = this;
    if (!ext) return;
    while (waiting.length && gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
      const query = waiting.shift()!;
      const time = Number(gl.getQueryParameter(query, gl.QUERY_RESULT)) / 1e6;
      gl.deleteQuery(query);
      if (gl.getParameter(ext.GPU_DISJOINT_EXT) || !(time > 0)) continue;
      this.ms = this.ms === null ? time : this.ms + (time - this.ms) * 0.06;
    }
  }

  /** Forgets the average, after the picture changed its size or level. */
  reset() {
    this.ms = null;
  }

  dispose() {
    this.end();
    for (const query of this.waiting) this.gl.deleteQuery(query);
    this.waiting.length = 0;
  }
}

/** Pictures per second that are enough while something happens, and while nobody touches anything. */
const LIVELY = 60;
const CALM = 30;
/** Seconds without input until a view counts as calm. */
const REST = 15;

/**
 * Leaves out pictures nobody would miss. A screen with 144 or 240 pictures a second does not need all of them for a
 * board game, and a board that nobody touches needs fewer still. It always draws every first, second, third …
 * picture of the screen, so that movement stays even.
 */
export class Pacer {
  private gap = 1 / 60;
  private last = 0;
  private count = 0;
  private touched = 0;

  /** Something happened: draw at full pace again. */
  wake(now = performance.now()) {
    this.touched = now;
  }

  isCalm(now = performance.now()) {
    return now - this.touched > REST * 1000;
  }

  /** Whether this picture of the screen should be drawn. `now` in milliseconds. */
  due(now: number): boolean {
    const gap = (now - this.last) / 1000;
    this.last = now;
    if (gap > 0.002 && gap < 0.1) this.gap += (gap - this.gap) * 0.05;
    this.count++;
    if (this.count < everyNth(1 / this.gap, this.isCalm(now) ? CALM : LIVELY)) return false;
    this.count = 0;
    return true;
  }
}

/** Every how many-th picture of a screen to draw to come close to a rate, and never far below it. */
export function everyNth(screen: number, wanted: number): number {
  return Math.max(1, Math.floor(screen / (wanted * 0.88)));
}

/** What to do about the size of the picture, from how long the last ones took. */
export type Verdict = 'smaller' | 'larger' | 'fine';

/** `gpu` and `frame` in milliseconds. The card should keep at least a third of its time free. */
export function judge(gpu: number | null, frame: number, calm: boolean): Verdict {
  if (gpu !== null && gpu > 11) return 'smaller';
  if (!calm && frame > 26) return 'smaller';
  if (gpu !== null && gpu < 5.5 && (calm || frame < 19)) return 'larger';
  return 'fine';
}
