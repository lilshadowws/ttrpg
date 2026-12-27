/** Registers the dice with the app. Light on purpose: everything else loads when it is needed. */
import { registerDice } from '@/core/dice';

registerDice(() => import('./api').then((m) => m.diceApi));
