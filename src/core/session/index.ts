import './slices';

export * from './types';
export {
  SESSION_VERSION,
  applyAction,
  canPerform,
  completeAction,
  createParticipant,
  createSessionState,
  migrateSession,
  reduce,
  redactSession,
  registerIntentResolver,
  registerSlice,
  sliceOf,
  type NewSession,
} from './engine';
export { SPECTATOR, canSee, gmOf, playersOf, viewerOf } from './visibility';
export { LocalBackend } from './localBackend';
export {
  allowed,
  dispatch,
  getBackend,
  getSession,
  getViewer,
  onSessionEvent,
  openLocalSession,
  registerSessionOpener,
  sendEvent,
  setBackend,
  setViewer,
  startLocalSession,
  subscribeSession,
  together,
} from './store';
export type { SessionOpener } from './store';
export {
  useBackendKind,
  useIsGm,
  useSession,
  useSessionEvent,
  useSessionValue,
  useSlice,
  useViewer,
} from './hooks';
export type { CharactersState, SessionCharacter } from './slices/characters';
export type { Clock, CountersState } from './slices/counters';
export type { LogEntry, LogState } from './slices/log';
export type { TurnEntry, TurnMode, TurnsState } from './slices/turns';
export type { GmState } from './slices/gm';
