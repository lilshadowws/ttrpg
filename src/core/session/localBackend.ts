import { collection } from '../storage/collection';
import { applyAction, completeAction, migrateSession, registeredSlices } from './engine';
import type {
  ActionInput,
  DispatchResult,
  EventInput,
  SessionBackend,
  SessionEvent,
  SessionState,
  Verdict,
  Viewer,
} from './types';
import { ALLOWED, refuse } from './types';
import { canSee, gmOf, viewerOf } from './visibility';
import './slices';

const UNDO_LIMIT = 60;
const SAVE_DELAY = 400;

/** Notes and chat are not part of what undo takes back. */
const keptKeys = () => registeredSlices().filter((slice) => slice.keepOnUndo).map((slice) => slice.key);
const isKept = (type: string) => keptKeys().includes(type.slice(0, type.indexOf('/')));

export interface LocalBackendOptions {
  /** Saves changes to this device. Default true. */
  persist?: boolean;
  /** The seat that holds the device. Default the game master. */
  viewerId?: string;
}

/**
 * Runs a session on this device. It is the authority: it checks permissions, applies actions and
 * saves. The online host builds on it and adds the connections.
 */
export class LocalBackend implements SessionBackend {
  readonly kind: 'local' | 'host' = 'local';
  private state: SessionState;
  private viewer: Viewer;
  private readonly persist: boolean;
  private past: SessionState[] = [];
  /** How many `together` calls are running, and whether their starting point is saved. */
  private joined = 0;
  private marked = false;
  private listeners = new Set<() => void>();
  private eventListeners = new Set<(event: SessionEvent) => void>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private saving: Promise<unknown> = Promise.resolve();
  private readonly saveNow = () => void this.flush();

  constructor(state: SessionState, options: LocalBackendOptions = {}) {
    this.state = migrateSession(state);
    this.persist = options.persist ?? true;
    this.viewer = viewerOf(this.state, options.viewerId ?? gmOf(this.state)?.id);
    if (this.persist && typeof window !== 'undefined') window.addEventListener('pagehide', this.saveNow);
  }

  getState() {
    return this.state;
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getViewer() {
    return this.viewer;
  }

  setViewer(id: string): Verdict {
    const viewer = viewerOf(this.state, id);
    if (viewer.role !== 'spectator' && this.state.participants[id]?.via === 'remote') {
      return refuse('This person plays on their own device.');
    }
    if (viewer.id === this.viewer.id && viewer.role === this.viewer.role) return ALLOWED;
    this.viewer = viewer;
    this.notify();
    return ALLOWED;
  }

  async dispatch(input: ActionInput): Promise<DispatchResult> {
    const { state, verdict } = applyAction(this.state, completeAction(input, this.viewer.id));
    if (state !== this.state) {
      if (!isKept(input.type)) {
        if (!this.joined || !this.marked) this.past = [...this.past.slice(1 - UNDO_LIMIT), this.state];
        this.marked = this.joined > 0;
      }
      this.setState(state);
    }
    return verdict;
  }

  /** Everything that changes while `run` works is one step for undo. */
  async together<T>(run: () => Promise<T>): Promise<T> {
    if (this.joined++ === 0) this.marked = false;
    try {
      return await run();
    } finally {
      if (--this.joined === 0) this.marked = false;
    }
  }

  /** Replaces the state and tells everyone. The host uses it for changes that come from outside. */
  protected setState(state: SessionState) {
    this.state = state;
    const participant = state.participants[this.viewer.id];
    if (!participant && this.viewer.role !== 'spectator') this.viewer = viewerOf(state, gmOf(state)?.id);
    this.notify();
    this.scheduleSave();
  }

  protected notify() {
    for (const listener of [...this.listeners]) listener();
  }

  sendEvent(event: EventInput) {
    this.emit({ ...event, from: this.viewer.id });
  }

  protected emit(event: SessionEvent) {
    if (!canSee(event.to, this.viewer) && event.from !== this.viewer.id) return;
    for (const listener of [...this.eventListeners]) listener(event);
  }

  onEvent(listener: (event: SessionEvent) => void) {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  canUndo() {
    return this.past.length > 0;
  }

  undo() {
    const previous = this.past.at(-1);
    if (!previous) return false;
    this.past = this.past.slice(0, -1);
    const kept = Object.fromEntries(keptKeys().flatMap((key) => (key in this.state.slices ? [[key, this.state.slices[key]]] : [])));
    // The revision keeps counting up, so that players on other devices see it as a change.
    this.setState({ ...previous, slices: { ...previous.slices, ...kept }, rev: this.state.rev + 1, updatedAt: Date.now() });
    return true;
  }

  private scheduleSave() {
    if (!this.persist) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.flush(), SAVE_DELAY);
  }

  /** Writes the session to this device now. */
  async flush(): Promise<void> {
    if (!this.persist) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    const state = this.state;
    this.saving = this.saving
      .catch(() => {})
      .then(() => collection<SessionState>('sessions').put(state))
      .catch((error: unknown) => console.error('Could not save the session', error));
    await this.saving;
  }

  close() {
    if (typeof window !== 'undefined') window.removeEventListener('pagehide', this.saveNow);
    if (this.saveTimer) void this.flush();
    this.listeners.clear();
    this.eventListeners.clear();
  }
}
