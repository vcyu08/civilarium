import { readFileSync } from 'node:fs';
import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { MemoryShelf, Session, SimLink } from '@civilarium/runtime';
import type { Response } from '@civilarium/runtime';
import { createVillage, runUntil, stateHash, tileIdAt } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';

// Phase 9 Task 8 (decision 8), TDD section 12: "Restore prior-version saves." Real saves, made by tools/a12/make-save.ts
// at the last commit of each earlier phase (85e900e, fc9221c and 8f5e315) and checked in under saves/:
// - phase6-island.json: the island game. Phases 6, 7 and 8 gave byte-identical files (SHA-256 2eab3fcb…), because the
//   island's rules did not change from Phase 6 to 1.2, so one file stands for all of them. Since 1.3 (the crew stands
//   down in a shortage) it is under earlier rules, so it opens read-only (Civilarium 1.3 decision 4).
// - 1.3-island.json: the same game made at 1.3, under today's rules. It differs from phase6-island.json only in its
//   rules hash, its version and the checksum over them (Civilarium 1.3 Task 1, approved 2026-12-26).
// - phase8-rival.json: the rival game, made before the aquifer floor and the rival's food spoilage, so under earlier
//   rules (SHA-256 8ba5ea1b…).
// Each is imported into the game's own session, looked at and compared with a game of today. The island save plays
// on, to the state a headless run of its log reaches. The rival save opens read-only and says so; it refuses a
// command, and "Continue under these rules" forks a branch that plays (Phase 6 decision 4).

/** The Phase 8 rival save's rules, as the game labels them: its version and the start of its rules hash. */
const RIVAL_RULES = 'phase-6.1 · 18f12767';
/** The Phase 6 island save's rules, likewise. */
const ISLAND_RULES = 'phase-6.1 · fe445000';
const SAVED = firstTickOfDay(gameDay(201));
const LATER = firstTickOfDay(gameDay(211));

function open() {
  let now = 0;
  const heard: Response[] = [];
  const session = new Session((response) => { heard.push(response); link.receive(structuredClone(response)); }, new MemoryShelf());
  const link = new SimLink((request) => { session.receive(structuredClone(request), now); }, 'a12');
  const world = (): World => {
    if (link.fault !== null || !link.world) throw new Error(link.fault ?? 'no world');
    return link.world;
  };
  const runTo = async (tick: number) => {
    link.setSpeed(20);
    for (let steps = 0; world().tick < tick; steps += 1) {
      if (steps > 200_000) throw new Error(`play stopped at tick ${world().tick}`);
      now += 1;
      session.pump(now);
    }
    link.pause();
    await session.settled();
  };
  return { session, link, heard, world, runTo };
}

/** The state hash with the branch named main, as the save was made. */
const hashOnMain = (world: World): string => stateHash({ ...world, branchId: 'main' });

const read = (name: string): string => readFileSync(new URL(`./saves/${name}`, import.meta.url), 'utf8');

/** Plays today's game of the same kind to the save's day, bookmarks it, then imports the old save beside it. */
async function importBeside(text: string, rival: boolean) {
  const game = open();
  if (rival) game.link.init('aurel', 'rival'); else game.link.init('aurel');
  await game.runTo(SAVED);
  game.link.bookmark('Today');
  await game.session.settled();
  game.link.importSave(text);
  await game.session.settled();
  game.link.listSaves();
  await game.session.settled();
  const saves = game.link.saves ?? [];
  const today = saves.find((s) => s.branchId === 'main' && s.name === 'Today');
  const old = saves.find((s) => s.branchId !== 'main' && s.tick === SAVED);
  if (!today || !old) throw new Error('the bookmark or the imported save is not listed');
  if (old.problem !== null) throw new Error(`the imported save is listed with a problem: ${old.problem}`);
  return { ...game, today, old };
}

/** Looked at: the save opened as it was stored. Compared: aligned with today's game at day 200. */
async function lookAndCompare(game: Awaited<ReturnType<typeof importBeside>>, label: string, stored: World): Promise<void> {
  // Imported beside today's game, it is a branch of its own (Phase 6 Task 9); otherwise it is exactly as stored.
  if (game.world().tick !== SAVED || hashOnMain(game.world()) !== stateHash(stored)) throw new Error(`${label}: the save did not open as it was stored`);
  if (game.old.card.households <= 0 || game.old.card.seed !== 'aurel') throw new Error(`${label}: the save's card is empty`);
  const job = game.link.compare({ branchId: game.today.branchId, slot: game.today.slot }, { branchId: game.old.branchId, slot: game.old.slot });
  for (let i = 0; game.link.comparison?.jobId !== job; i += 1) {
    if (i > 10_000) throw new Error(`${label}: the comparison never answered`);
    await new Promise((resolve) => { setTimeout(resolve, 0); });
  }
  const { comparison } = game.link;
  if (!comparison || comparison.day !== 200 || comparison.b.series.length === 0) throw new Error(`${label}: the comparison is empty`);
}

export async function a12Saves(): Promise<void> {
  // The island save, under today's rules: it opens to play, and plays on as a headless run of its log does.
  const islandText = read('1.3-island.json');
  const islandFile = JSON.parse(islandText) as { readonly save: { readonly snapshot: World }; readonly commands: [] };
  const island = await importBeside(islandText, false);
  if (island.link.readOnly !== null || island.old.otherRules !== null) throw new Error('the island save opened as made under other rules');
  await lookAndCompare(island, 'island', islandFile.save.snapshot);
  await island.runTo(LATER);
  const headless = createVillage('aurel');
  runUntil(headless, islandFile.commands, LATER, citizenRules);
  if (hashOnMain(island.world()) !== stateHash(headless)) throw new Error('the island save played on to a different state than its log gives');

  // The Phase 6 island save, under earlier rules since 1.3: read-only, and it says so.
  const oldIslandText = read('phase6-island.json');
  const oldIslandFile = JSON.parse(oldIslandText) as { readonly save: { readonly snapshot: World } };
  const oldIsland = await importBeside(oldIslandText, false);
  if (oldIsland.link.readOnly?.rulesVersion !== ISLAND_RULES || oldIsland.old.otherRules !== ISLAND_RULES) throw new Error(`the Phase 6 island save did not open read-only, naming its rules: ${oldIsland.link.readOnly?.rulesVersion} / ${oldIsland.old.otherRules}`);
  await lookAndCompare(oldIsland, 'Phase 6 island', oldIslandFile.save.snapshot);

  // The rival save, under earlier rules: read-only, and it says so.
  const rivalText = read('phase8-rival.json');
  const rivalFile = JSON.parse(rivalText) as { readonly save: { readonly snapshot: World } };
  const rival = await importBeside(rivalText, true);
  if (rival.link.readOnly?.rulesVersion !== RIVAL_RULES || rival.old.otherRules !== RIVAL_RULES) throw new Error('the rival save did not open read-only, naming its rules');
  await lookAndCompare(rival, 'rival', rivalFile.save.snapshot);
  const [from, to] = [tileIdAt(0, 1), tileIdAt(0, 2)];
  if (from === null || to === null) throw new Error('Aurel has no cells at 0,1 and 0,2');
  const seq = rival.link.queue({ type: 'PlacePath', edge: [from, to], edgeRevision: 0 });
  await rival.session.settled();
  const refused = rival.heard.find((r) => r.type === 'Reject' && r.seq === seq);
  if (refused?.type !== 'Reject' || refused.reason !== 'read-only') throw new Error('the read-only rival save took a command');
  rival.link.continueUnderRules({ branchId: rival.old.branchId, slot: rival.old.slot });
  await rival.session.settled();
  if (rival.link.readOnly !== null) throw new Error('continuing under these rules left the game read-only');
  await rival.runTo(LATER);
  rival.link.listSaves();
  await rival.session.settled();
  const branch = rival.link.branches?.branches.find((b) => b.id === rival.world().branchId);
  if (!rival.world().rival || branch?.scenario.includes(`rules-from:${RIVAL_RULES}`) !== true) throw new Error('the continued rival game lost its rival or its label');
}
