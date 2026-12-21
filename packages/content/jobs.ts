import type { BuildingType } from '@civilarium/contracts';
import { CREW_SIZE, facilities } from './facilities.ts';
import { recipeOf } from './recipes.ts';
import { SCHOOL } from './skill.ts';

/** Every place a building type has (GDD section 03): the hall's crew, the school's teachers, a recipe's or a facility's jobs. */
export function jobsOf(type: BuildingType): number {
  if (type === 'hall') return CREW_SIZE;
  if (type === 'school') return SCHOOL.teachers;
  const recipe = recipeOf(type);
  if (recipe) return recipe.jobs;
  return type === 'house' ? 0 : facilities[type].jobs ?? 0;
}
