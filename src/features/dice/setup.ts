/** Registers the dice with the app. Light on purpose: everything else loads when it is needed. */
import { lazy } from 'react';
import { registerDice } from '@/core/dice';
import { registerShellSlot } from '@/core/shell';

registerDice(() => import('./api').then((m) => m.diceApi));
// The tray that pops up when somebody rolls, and the round die in the corner of the table.
registerShellSlot('root', { id: 'dice', component: lazy(() => import('./ui/RollOverlay')), order: 10 });
