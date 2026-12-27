import type { Adventure } from '../types';
import { BELL } from './bell';
import { POLITE_KING } from './polite-king';
import { SNOWED_IN } from './snowed-in';
import { type Binding, tell } from './story';

export type { Binding, Hardness, Lesson, Talent } from './story';

const STORIES = [BELL, SNOWED_IN, POLITE_KING];

/** All ready adventures in the rules of one game. */
export const adventuresFor = (binding: Binding): Adventure[] => STORIES.map((story) => tell(story, binding));
