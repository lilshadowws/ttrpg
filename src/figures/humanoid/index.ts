export type * from './types';
export {
  BASE_LOOK,
  completeLook,
  findPeople,
  type LookPatch,
  patchLook,
  type People,
  type PeopleChoices,
  PEOPLES,
  randomLook,
  speciesLook,
} from './species';
export { humanoidRecipe, type Detail, type Recipe } from './recipe';
export {
  buildHumanoid,
  figureSpec,
  type HumanoidFigure,
  humanoidBuilder,
  isHumanoid,
} from './builder';
export {
  dressAs,
  heldFor,
  isShield,
  needsTwoHands,
  roleColors,
  roleFor,
  type RoleId,
  ROLES,
  wornFor,
} from './roles';
export { NPC_IDS, npcLook, type NpcOptions, npcSpec } from './npcs';
