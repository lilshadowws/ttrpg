import type { Adventure } from '../types';
import { BELL } from './bell';
import { type Binding, tell } from './story';

export type { Binding, Hardness, Lesson, Talent } from './story';

const STORIES = [BELL];

/** All ready adventures in the rules of one game. */
export const adventuresFor = (binding: Binding): Adventure[] => STORIES.map((story) => tell(story, binding));
