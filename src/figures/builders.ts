/**
 * The list of figure builders. Each owner adds one line for each builder, for example:
 *   registerFigureBuilder('humanoid', () => import('./humanoid').then((m) => m.humanoidBuilder));
 *
 * src/figures/humanoid/**  character creator
 * src/figures/creatures/** game master board
 * src/figures/props/**     game master board
 */
import { registerFigureBuilder } from './registry';

registerFigureBuilder('humanoid', () => import('./humanoid').then((m) => m.humanoidBuilder));
registerFigureBuilder('creature', () => import('./creatures').then((m) => m.creatureBuilder));
