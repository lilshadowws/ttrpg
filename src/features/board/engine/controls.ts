/**
 * Mouse, touch and keyboard over the board. It moves the camera by itself and hands everything else to
 * whoever set `handlers`: the table screen or the drawing tools.
 *
 * Left button: works on what is under it, or moves the board when there is nothing. Right button: turns
 * the board, or opens a menu when it doesn't move. Middle button or space: moves the board. Wheel: zooms to
 * the pointer. One finger works like the left button, two fingers move, turn and zoom.
 */

import type { BoardView, Hit } from './view';

export interface Pointed {
  hit: Hit;
  shift: boolean;
  /** Ctrl, or Command on a Mac. */
  ctrl: boolean;
  alt: boolean;
  touch: boolean;
  /** 0 is the left button. */
  button: number;
}

/** A pull that a figure or tool has taken over from the camera. */
export interface Pull {
  /** Starts with the press, not after the first few pixels. For brushes. */
  instant?: boolean;
  move(at: Pointed): void;
  end(at: Pointed): void;
  cancel(): void;
}

export interface BoardHandlers {
  /** The pointer moved with no button down. Null when it left. */
  hover?(at: Pointed | null): void;
  /** The left button went down. Return a pull to take over, or null to let the camera move. */
  press?(at: Pointed): Pull | null;
  click?(at: Pointed, count: number): void;
  /** Right click or a long touch. */
  menu?(at: Pointed): void;
  /** Returns true when the key was used. */
  key?(event: KeyboardEvent): boolean;
}

const STILL = 5;
const LONG_TOUCH = 520;
const TWICE = 380;

type Mode = 'idle' | 'press' | 'pull' | 'pan' | 'turn' | 'pinch';

interface Finger {
  x: number;
  y: number;
}

export class BoardControls {
  handlers: BoardHandlers = {};
  private readonly view: BoardView;
  private readonly canvas: HTMLCanvasElement;
  private readonly fingers = new Map<number, Finger>();
  private mode: Mode = 'idle';
  private button = 0;
  private start: Finger = { x: 0, y: 0 };
  private last: Finger = { x: 0, y: 0 };
  private pull: Pull | null = null;
  private latest: PointerEvent | null = null;
  private hoverDue = false;
  private moveDue = false;
  private inside = false;
  private longTouch: ReturnType<typeof setTimeout> | null = null;
  private lastClick = { at: 0, x: 0, y: 0, count: 0 };
  private pinch: { x: number; y: number; far: number; turn: number } | null = null;
  private space = false;
  private readonly stops: (() => void)[] = [];

  constructor(view: BoardView) {
    this.view = view;
    this.canvas = view.stage.canvas;
    this.canvas.style.touchAction = 'none';
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('role', 'application');
    this.canvas.setAttribute('aria-label', 'Board. Drag to move it, scroll to zoom, drag with the right button to turn it.');
    this.on(this.canvas, 'pointerdown', this.down);
    this.on(this.canvas, 'pointermove', this.move);
    this.on(this.canvas, 'pointerup', this.up);
    this.on(this.canvas, 'pointercancel', this.lost);
    this.on(this.canvas, 'lostpointercapture', (event) => {
      if (this.fingers.has(event.pointerId)) this.lost(event);
    });
    this.on(this.canvas, 'pointerleave', () => {
      this.inside = false;
      this.latest = null;
      if (this.mode === 'idle') this.handlers.hover?.(null);
    });
    this.on(this.canvas, 'contextmenu', (event) => event.preventDefault());
    const wheel = (event: WheelEvent) => this.wheel(event);
    this.canvas.addEventListener('wheel', wheel, { passive: false });
    const down = (event: KeyboardEvent) => this.key(event, true);
    const up = (event: KeyboardEvent) => this.key(event, false);
    const blur = () => {
      this.space = false;
      view.rig.releaseKeys();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    this.stops.push(
      () => this.canvas.removeEventListener('wheel', wheel),
      () => window.removeEventListener('keydown', down),
      () => window.removeEventListener('keyup', up),
      () => window.removeEventListener('blur', blur),
      view.stage.onFrame((delta) => this.frame(delta)),
    );
  }

  private on<K extends keyof HTMLElementEventMap>(target: HTMLElement, type: K, handler: (event: HTMLElementEventMap[K]) => void) {
    target.addEventListener(type, handler);
    this.stops.push(() => target.removeEventListener(type, handler));
  }

  set cursor(value: string) {
    if (this.canvas.style.cursor !== value) this.canvas.style.cursor = value;
  }

  /** True while somebody drags or turns something. */
  get busy() {
    return this.mode !== 'idle';
  }

  private pointed(event: PointerEvent | MouseEvent, button = this.button): Pointed {
    return {
      hit: this.view.hit(event.clientX, event.clientY),
      shift: event.shiftKey,
      ctrl: event.ctrlKey || event.metaKey,
      alt: event.altKey,
      touch: 'pointerType' in event && event.pointerType === 'touch',
      button,
    };
  }

  /* ----------------------------------------------------------------- pointer */

  private readonly down = (event: PointerEvent) => {
    this.canvas.focus({ preventScroll: true });
    this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // The pointer is gone already.
    }
    if (this.fingers.size === 2) {
      this.drop();
      this.mode = 'pinch';
      this.pinch = this.spread();
      return;
    }
    if (this.fingers.size > 2 || this.mode !== 'idle') return;
    this.button = event.button;
    this.start = this.last = { x: event.clientX, y: event.clientY };
    if (event.button === 1 || (event.button === 0 && this.space)) {
      event.preventDefault();
      this.mode = 'pan';
      this.cursor = 'grabbing';
      return;
    }
    if (event.button === 2) {
      this.mode = 'press';
      return;
    }
    const at = this.pointed(event);
    this.pull = this.handlers.press?.(at) ?? null;
    this.mode = 'press';
    if (this.pull?.instant) {
      this.mode = 'pull';
      this.pull.move(at);
    }
    if (event.pointerType === 'touch') {
      this.longTouch = setTimeout(() => {
        if (this.mode !== 'press') return;
        this.drop();
        this.fingers.clear();
        this.handlers.menu?.(at);
      }, LONG_TOUCH);
    }
  };

  private readonly move = (event: PointerEvent) => {
    this.inside = true;
    this.latest = event;
    const finger = this.fingers.get(event.pointerId);
    if (finger) Object.assign(finger, { x: event.clientX, y: event.clientY });
    if (this.mode === 'idle') {
      this.hoverDue = true;
      return;
    }
    if (this.mode === 'pinch') return this.pinching();
    const far = Math.hypot(event.clientX - this.start.x, event.clientY - this.start.y);
    if (this.mode === 'press' && far > (event.pointerType === 'touch' ? STILL * 2 : STILL)) {
      this.stopLongTouch();
      this.mode = this.button === 2 ? 'turn' : this.pull ? 'pull' : 'pan';
      this.cursor = this.mode === 'pull' ? 'grabbing' : this.mode === 'turn' ? 'move' : 'grabbing';
    }
    if (this.mode === 'pull') this.moveDue = true;
    else if (this.mode === 'pan') {
      const step = this.view.between(this.last.x, this.last.y, event.clientX, event.clientY);
      this.view.rig.shift(step.x, step.z);
    } else if (this.mode === 'turn') this.view.rig.turn(event.clientX - this.last.x, event.clientY - this.last.y);
    if (this.mode !== 'press') this.last = { x: event.clientX, y: event.clientY };
  };

  private readonly up = (event: PointerEvent) => {
    this.fingers.delete(event.pointerId);
    this.stopLongTouch();
    if (this.mode === 'pinch') {
      if (this.fingers.size < 2) {
        this.pinch = null;
        // The finger that stays down keeps moving the board.
        const rest = [...this.fingers.values()][0];
        this.mode = rest ? 'pan' : 'idle';
        if (rest) this.last = { ...rest };
      }
      return;
    }
    if (event.button !== this.button && event.pointerType === 'mouse') return;
    const { mode, pull } = this;
    this.mode = 'idle';
    this.pull = null;
    this.hoverDue = true;
    this.latest = event;
    this.cursor = '';
    if (mode === 'pull') pull?.end(this.pointed(event));
    else if (mode === 'press') {
      pull?.cancel();
      if (this.button === 2) this.handlers.menu?.(this.pointed(event));
      else this.clicked(event);
    }
  };

  private clicked(event: PointerEvent) {
    const now = performance.now();
    const { at, x, y, count } = this.lastClick;
    const again = now - at < TWICE && Math.hypot(event.clientX - x, event.clientY - y) < STILL * 2;
    this.lastClick = { at: now, x: event.clientX, y: event.clientY, count: again ? count + 1 : 1 };
    this.handlers.click?.(this.pointed(event), this.lastClick.count);
  }

  private readonly lost = (event: PointerEvent) => {
    this.fingers.delete(event.pointerId);
    if (this.fingers.size) return;
    this.drop();
  };

  /** Lets go of everything without doing it. */
  private drop() {
    this.stopLongTouch();
    this.pull?.cancel();
    this.pull = null;
    this.pinch = null;
    this.mode = 'idle';
    this.cursor = '';
  }

  /** Ends what is being dragged without doing it, for the Escape key. */
  cancel(): boolean {
    if (this.mode !== 'pull') return false;
    this.drop();
    this.fingers.clear();
    return true;
  }

  private stopLongTouch() {
    if (this.longTouch) clearTimeout(this.longTouch);
    this.longTouch = null;
  }

  private spread() {
    const [a, b] = [...this.fingers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), turn: Math.atan2(b.y - a.y, b.x - a.x) };
  }

  private pinching() {
    if (!this.pinch || this.fingers.size < 2) return;
    const { rig } = this.view;
    const now = this.spread();
    const before = this.pinch;
    this.pinch = now;
    const step = this.view.between(before.x, before.y, now.x, now.y);
    rig.shift(step.x, step.z);
    const hit = this.view.hit(now.x, now.y);
    rig.zoom(Math.log(before.far / now.far), hit);
    let turn = now.turn - before.turn;
    if (turn > Math.PI) turn -= Math.PI * 2;
    if (turn < -Math.PI) turn += Math.PI * 2;
    rig.goal.yaw += turn;
  }

  private wheel(event: WheelEvent) {
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? 400 : 1;
    const amount = Math.max(-240, Math.min(240, event.deltaY * unit)) * (event.ctrlKey ? 0.009 : 0.0014);
    this.view.rig.zoom(amount, this.view.hit(event.clientX, event.clientY));
    this.hoverDue = true;
  }

  /* ---------------------------------------------------------------- keyboard */

  private key(event: KeyboardEvent, isDown: boolean) {
    if (!isDown) {
      if (event.code === 'Space') this.space = false;
      this.view.rig.key(event.code, false);
      return;
    }
    if (event.defaultPrevented || isTyping(event.target) || document.querySelector('dialog[open]')) return;
    const own = document.activeElement === document.body || document.activeElement === this.canvas;
    if (event.key === 'Escape' && this.cancel()) return;
    // Arrows, Enter and space belong to whatever has the focus.
    const shared = event.code.startsWith('Arrow') || ['Space', 'Enter', 'PageUp', 'PageDown', 'Home'].includes(event.code);
    if (shared && !own) return;
    if (!event.repeat && this.handlers.key?.(event)) {
      event.preventDefault();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Space') {
      this.space = true;
      event.preventDefault();
      return;
    }
    if (this.view.rig.key(event.code, true)) event.preventDefault();
  }

  /* ------------------------------------------------------------------ frames */

  private frame(delta: number) {
    const event = this.latest;
    if (!event) return;
    if (this.mode === 'pull' && this.pull) {
      if (this.nudge(event, delta) || this.moveDue) this.pull.move(this.pointed(event));
      this.moveDue = false;
      return;
    }
    if (this.mode !== 'idle' || !this.hoverDue || !this.inside) return;
    this.hoverDue = false;
    if (event.pointerType !== 'touch') this.handlers.hover?.(this.pointed(event));
  }

  /** Moves the board along when something is dragged to the edge of the view. */
  private nudge(event: PointerEvent, delta: number): boolean {
    if (this.pull?.instant) return false;
    const rect = this.canvas.getBoundingClientRect();
    const push = (at: number, from: number, to: number) => {
      const edge = 44;
      if (at < from + edge) return -(from + edge - at) / edge;
      return at > to - edge ? (at - to + edge) / edge : 0;
    };
    const x = Math.max(-1, Math.min(1, push(event.clientX, rect.left, rect.right)));
    const y = Math.max(-1, Math.min(1, push(event.clientY, rect.top, rect.bottom)));
    if (!x && !y) return false;
    const { rig } = this.view;
    const speed = rig.now.distance * 0.7 * delta;
    const [s, c] = [Math.sin(rig.now.yaw), Math.cos(rig.now.yaw)];
    rig.shift((x * c + y * s) * speed, (-x * s + y * c) * speed);
    return true;
  }

  /** Looks again at what is under the pointer, for example after a figure moved away. */
  refresh() {
    this.hoverDue = true;
  }

  dispose() {
    this.drop();
    for (const stop of this.stops) stop();
  }
}

const PLAIN = new Set(['checkbox', 'radio', 'button', 'range', 'color', 'submit', 'reset', 'file']);

/** Whether keys belong to a text field at this moment. */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return true;
  return target instanceof HTMLInputElement && !PLAIN.has(target.type);
}
