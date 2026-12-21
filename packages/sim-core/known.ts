import type { ResearchId, WorldView } from '@civilarium/contracts';

/** Whether the island has discovered a project (GDD section 04). */
export const isDiscovered = (world: WorldView, project: ResearchId): boolean => world.discoveries.some((d) => d.project === project);
