/**
 * Every part of a session, in one list. This file must stay free of React, three.js and the DOM.
 *
 * To add a part: write a Slice in your own folder, import it here and register it.
 * Its key is the part of the action type before the slash.
 */
import { registerEncounterIntents } from '@/features/board/encounter/intents';
import { encounterSlice } from '@/features/board/encounter/slice';
import { diceSlice } from '@/features/dice/session';
import { journalSlice } from '@/features/play/journalSlice';
import { tableSlice } from '@/features/play/slice';
import { chatSlice } from '../sync/slices/chat';
import { roomSlice } from '../sync/slices/room';
import { registerSlice } from './engine';
import { charactersSlice } from './slices/characters';
import { countersSlice } from './slices/counters';
import { gmSlice } from './slices/gm';
import { logSlice } from './slices/log';
import { turnsSlice } from './slices/turns';

registerSlice(charactersSlice);
registerSlice(turnsSlice);
registerSlice(countersSlice);
registerSlice(logSlice);
registerSlice(gmSlice);
registerSlice(diceSlice);
registerSlice(tableSlice);
registerSlice(journalSlice);
registerSlice(encounterSlice);
registerEncounterIntents();
registerSlice(chatSlice);
registerSlice(roomSlice);
