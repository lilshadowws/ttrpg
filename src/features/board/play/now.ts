/** The board as it is at this moment, for the person who holds the device. */

import { useMemo } from 'react';
import { getSession, getViewer, useSession, useViewer, type SessionState, type Viewer } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { shownScene } from '../encounter/people';
import type { EncounterState, Id, Scene } from '../model/types';
import { boardUi, useBoardUi } from './ui';

export interface Now {
  session: SessionState;
  viewer: Viewer;
  isGm: boolean;
  encounter: EncounterState;
  scene: Scene;
  /** The players see this scene. */
  shown: boolean;
}

export function sceneFor(encounter: EncounterState, viewer: Viewer, sceneId: Id | null): Scene | undefined {
  if (viewer.role === 'gm' && sceneId && encounter.scenes[sceneId]) return encounter.scenes[sceneId];
  return shownScene(encounter);
}

function read(session: SessionState | null, viewer: Viewer | null, sceneId: Id | null): Now | null {
  if (!session || !viewer || session.slices.encounter === undefined) return null;
  const encounter = sliceOf(session, 'encounter');
  const scene = sceneFor(encounter, viewer, sceneId);
  return scene ? { session, viewer, isGm: viewer.role === 'gm', encounter, scene, shown: scene.id === encounter.activeId } : null;
}

export function now(): Now | null {
  return read(getSession(), getViewer(), boardUi().sceneId);
}

export function useBoard(): Now | null {
  const session = useSession();
  const viewer = useViewer();
  const sceneId = useBoardUi((ui) => ui.sceneId);
  return useMemo(() => read(session, viewer, sceneId), [session, viewer, sceneId]);
}
