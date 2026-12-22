// Worker protocol, checkpoints and the IndexedDB adapter (TDD section 01).
export * from './messages.ts';
export { Session } from './session.ts';
// Phase 7 Task 3: the reference runner, for headless fixtures; the game reaches it through openLab.
export { runForecastJob } from './forecast-job.ts';
export { makeSave, SaveFile } from './saves.ts';
export { MemoryShelf } from './shelf.ts';
export type { Shelf } from './shelf.ts';
