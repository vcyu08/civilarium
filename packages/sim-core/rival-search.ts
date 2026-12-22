import { dailyNeed, EVENT_RULES } from '@civilarium/content';
import { EXTRACT_SHARE, GENE_NAMES, M12, SPENDING_GENES } from '@civilarium/content/rival';
import { DAYS_PER_MONTH, dayOfTick } from '@civilarium/contracts';
import type { Genes, PendingSearch, PublicView, Rival, RivalSearch, RivalState, SearchRun, SeedRun, Tick, WaterChoice, World } from '@civilarium/contracts';
import { nextTrust } from './cooperation.ts';
import { aquiferFloor, regrowth, RULES, shareStock } from './ecology.ts';
import { drawKey, randomFraction, streams } from './random.ts';
import type { SeedKey } from './random.ts';
import { monthOf, publicView, rivalChoice } from './rival.ts';

// Phase 8 Task 5 (decision 6; TDD M12): the village upriver's evolutionary strategy search, run in its own small model
// so a review costs milliseconds and replays exactly. It reads the public view alone (decision 7), and its draws come
// from the world's draw key, so a forecast trial's rival searches on the trial's key (decision 10).

export { GENE_NAMES, M12 };

const clamp = (value: number): number => Math.max(0, Math.min(1000, value));

/** Spending genes are scaled down together when they ask for more than the budget their neutral values fill. */
export function projectGenes(genes: Genes): Genes {
  const spent = SPENDING_GENES.reduce((sum, name) => sum + genes[name], 0);
  if (spent <= M12.budget) return genes;
  const scaled = { ...genes };
  for (const name of SPENDING_GENES) scaled[name] = Math.floor((genes[name] * M12.budget) / spent);
  return scaled;
}

/** The TDD's rule: a mean held-out gain above .02 and no worse mean survival. Ties keep the incumbent. */
export function adopts(winner: readonly SeedRun[], incumbent: readonly SeedRun[]): boolean {
  const mean = (runs: readonly SeedRun[], read: (r: SeedRun) => number) => runs.reduce((s, r) => s + read(r), 0) / Math.max(1, runs.length);
  return mean(winner, (r) => r.score) - mean(incumbent, (r) => r.score) > M12.adoptGain
    && mean(winner, (r) => r.survival) >= mean(incumbent, (r) => r.survival);
}

/** A seed's weather, month by month over the horizon: the island's yearly drought, drawn with its chance and cut. */
function weatherOf(key: SeedKey, at: Tick, subject: number): number[] {
  const { chance, cutFrom, cutTo, days } = EVENT_RULES.drought;
  const months = M12.years * 12;
  const weather = Array.from({ length: months }, () => 1000);
  const firstMonth = Math.floor(EVENT_RULES.droughtDay / DAYS_PER_MONTH);
  for (let year = 0; year < M12.years; year += 1) {
    if (randomFraction(key, streams.rival, at, subject, year * 2) >= chance) continue;
    const cut = cutFrom + Math.floor(randomFraction(key, streams.rival, at, subject, year * 2 + 1) * (cutTo - cutFrom + 1));
    for (let m = 0; m < days / DAYS_PER_MONTH; m += 1) {
      const month = year * 12 + firstMonth + m;
      if (month < months) weather[month] = 1000 - cut * 10;
    }
  }
  return weather;
}

/**
 * Ten years of the rival under one genome on one seed's weather, sharing the aquifer day by day with a player who
 * keeps their last review's choice and their present size, as the public view shows them.
 */
export function simulateRival(start: RivalState, genes: Genes, view: PublicView, aquifer: number, weather: readonly number[]): SearchRun {
  const { capacity, regrowth: rate } = RULES.aquifer;
  const floor = aquiferFloor();
  const yours: WaterChoice = view.reviews.at(-1)?.mine ?? 'conserve';
  const yourAsk = Math.floor((dailyNeed.water * view.yourPopulation * (yours === 'extract' ? EXTRACT_SHARE : 1000)) / 1000);
  let state: RivalState = { ...start, genes, waterGot: 0 };
  let [level, trust, choice] = [aquifer, view.trust.theirs, 'conserve' as WaterChoice];
  let [alive, happiness, ecology, grown] = [0, 0, 0, 0];
  weather.forEach((today, month) => {
    if (month % 12 === 0) {
      choice = rivalChoice(genes, { ...view, aquiferShare: Math.floor((level * 1000) / capacity), trust: { ...view.trust, theirs: trust } });
      if (month > 0) trust = nextTrust(trust, yours === 'conserve');
    }
    const ask = Math.floor((dailyNeed.water * state.people * (choice === 'extract' ? EXTRACT_SHARE : 1000)) / 1000);
    let got = 0;
    for (let day = 0; day < DAYS_PER_MONTH; day += 1) {
      const opening = level;
      // The game's floor holds here too: only what lies above it is shared.
      const shares = shareStock(Math.max(0, level - floor), [{ id: 0, quantity: ask }, { id: 1, quantity: yourAsk }]);
      const drawn = (shares.get(0) ?? 0) + (shares.get(1) ?? 0);
      got += shares.get(0) ?? 0;
      level = Math.min(capacity, level - drawn + regrowth(opening, capacity, rate));
    }
    const share = Math.floor((level * 1000) / capacity);
    const step = monthOf({ ...state, waterGot: got }, { weather: today, aquiferShare: share });
    state = step.next;
    grown += step.grown;
    if (state.people > 0) alive += 1;
    happiness += state.happiness;
    ecology += share;
  });
  return { alive, happiness, ecology, grown };
}

/** Scores every genome on every seed: survival, welfare, ecology and output against the best genome on that seed. */
function score(raws: readonly (readonly SearchRun[])[]): SeedRun[][] {
  const months = M12.years * 12;
  const w = M12.weights;
  const seeds = raws[0]?.length ?? 0;
  const best = Array.from({ length: seeds }, (_, s) => Math.max(1, ...raws.map((runs) => runs[s]?.grown ?? 0)));
  return raws.map((runs) => runs.map((raw, s) => {
    const survival = Math.floor((raw.alive * 1000) / months);
    const parts = {
      survival, welfare: Math.floor(raw.happiness / months), ecology: Math.floor(raw.ecology / months),
      output: Math.floor((raw.grown * 1000) / (best[s] ?? 1)),
    };
    return { score: Math.floor((w.survival * parts.survival + w.welfare * parts.welfare + w.ecology * parts.ecology + w.output * parts.output) / 1000), survival };
  }));
}

const meanScore = (runs: readonly SeedRun[]): number => Math.floor(runs.reduce((s, r) => s + r.score, 0) / Math.max(1, runs.length));

/** A stream of the search's own draws at one review, numbered as they are taken, from `from`. */
function draws(key: SeedKey, at: Tick, from = 0): { readonly next: () => number; readonly taken: () => number } {
  let n = from;
  return { next: () => randomFraction(key, streams.rival, at, 1_000, n++), taken: () => n };
}

function mutate(genes: Genes, rate: number, next: () => number): Genes {
  const changed = { ...genes };
  for (const name of GENE_NAMES) {
    if (next() * 1000 >= rate) continue;
    changed[name] = clamp(genes[name] + (next() < 0.5 ? -M12.mutationStep : M12.mutationStep));
  }
  return projectGenes(changed);
}

/** What one search decides. */
export interface SearchResult { readonly search: RivalSearch; readonly pool: readonly Genes[]; readonly genes: Genes }

const TRAINING_RUNS = M12.variants * M12.trainingSeeds;
const HELD_OUT_RUNS = 2 * M12.heldOutSeeds;
const TRAINING_SEED = 0;
const HELD_OUT_SEED = 100;

/**
 * Starts a search from the rival's own record, the public view, and its own dice (the world's draw key on the rival
 * stream, at this tick). Nothing else of the world reaches it, which RV2 checks (decision 7). The first search spreads
 * its pool from the incumbent.
 */
export function beginSearch(rival: Readonly<Rival>, view: PublicView, key: SeedKey, at: Tick): PendingSearch {
  const { next, taken } = draws(key, at);
  const incumbent = rival.state.genes;
  const pool = rival.pool.length === M12.variants ? rival.pool
    : [incumbent, ...Array.from({ length: M12.variants - 1 }, () => mutate(incumbent, M12.firstSpread, next))];
  return { at, view, start: rival.state, pool, drawn: taken(), training: [], heldOut: [] };
}

const trainedScores = (search: PendingSearch): number[] => {
  const byGenome = search.pool.map((_, g) => search.training.slice(g * M12.trainingSeeds, (g + 1) * M12.trainingSeeds));
  return score(byGenome).map(meanScore);
};
const bestOf = (trained: readonly number[]): number => trained.reduce((top, s, i) => (s > (trained[top] ?? -1) ? i : top), 0);
const runOf = (search: PendingSearch, key: SeedKey, genes: Genes, seed: number): SearchRun =>
  simulateRival(search.start, genes, search.view, search.view.aquifer, weatherOf(key, search.at, seed));

/** Takes up to `budget` more runs: the training runs first, then, once the winner is known, the held-out runs. */
export function stepSearch(search: PendingSearch, key: SeedKey, budget: number): PendingSearch {
  let { training, heldOut } = search;
  for (let n = 0; n < budget && heldOut.length < HELD_OUT_RUNS; n += 1) {
    if (training.length < TRAINING_RUNS) {
      const i = training.length;
      const genes = search.pool[Math.floor(i / M12.trainingSeeds)] ?? search.start.genes;
      training = [...training, runOf(search, key, genes, TRAINING_SEED + (i % M12.trainingSeeds))];
      continue;
    }
    const j = heldOut.length;
    const winner = search.pool[bestOf(trainedScores({ ...search, training }))] ?? search.start.genes;
    const genes = j < M12.heldOutSeeds ? winner : search.start.genes;
    heldOut = [...heldOut, runOf(search, key, genes, HELD_OUT_SEED + (j % M12.heldOutSeeds))];
  }
  return { ...search, training, heldOut };
}

export const searchDone = (search: PendingSearch): boolean => search.heldOut.length === HELD_OUT_RUNS;

/** Scores, applies the TDD's adoption rule, and breeds the next pool, continuing the search's own draws. */
export function finishSearch(search: PendingSearch, key: SeedKey): SearchResult {
  const { next } = draws(key, search.at, search.drawn);
  const { pool } = search;
  const incumbent = search.start.genes;
  const trained = trainedScores(search);
  const best = bestOf(trained);
  const winner = pool[best] ?? incumbent;
  const [winnerRuns, incumbentRuns] = score([search.heldOut.slice(0, M12.heldOutSeeds), search.heldOut.slice(M12.heldOutSeeds)]);
  // A winner with the incumbent's own genes is never "adopted": compared by value, as a save holds no identities.
  const same = GENE_NAMES.every((name) => winner[name] === incumbent[name]);
  const adopted = !same && adopts(winnerRuns ?? [], incumbentRuns ?? []);
  const record: RivalSearch = { year: Math.floor(search.view.day / 360), training: trained, winner, heldOut: { winner: winnerRuns ?? [], incumbent: incumbentRuns ?? [] }, adopted };
  // The next generation: two elites, then children of tournaments of three by uniform crossover and mutation.
  const ranked = pool.map((genes, i) => ({ genes, s: trained[i] ?? 0, i })).sort((a, b) => b.s - a.s || a.i - b.i);
  const pick = (): Genes => {
    const entrants = Array.from({ length: M12.tournament }, () => Math.floor(next() * pool.length));
    const top = entrants.reduce((a, b) => ((trained[b] ?? 0) > (trained[a] ?? 0) || ((trained[b] ?? 0) === (trained[a] ?? 0) && b < a) ? b : a));
    return pool[top] ?? incumbent;
  };
  const children = Array.from({ length: M12.variants - M12.elites }, () => {
    const [a, b] = [pick(), pick()];
    const child = { ...a };
    for (const name of GENE_NAMES) child[name] = next() < 0.5 ? a[name] : b[name];
    return mutate(child, M12.mutationRate, next);
  });
  return { search: record, pool: [...ranked.slice(0, M12.elites).map((r) => r.genes), ...children], genes: adopted ? winner : incumbent };
}

/** The whole search at once: the reference the spread search must match, and what RV2 and A08-rival call. */
export function runSearch(rival: Readonly<Rival>, view: PublicView, key: SeedKey, at: Tick): SearchResult {
  return finishSearch(stepSearch(beginSearch(rival, view, key, at), key, TRAINING_RUNS + HELD_OUT_RUNS), key);
}

/** At the close of every fifth year the search starts; its runs follow, a fixed slice a tick. */
export function searchRival(world: World): void {
  const rival = world.rival;
  if (!rival || rival.pending || dayOfTick(world.tick) % (360 * M12.everyYears) !== 0) return;
  rival.pending = beginSearch(rival, publicView(world), drawKey(world), world.tick);
}

/** Every tick (TDD section 10: "Spread month-close work"): the next runs, and at the last, the decision. */
export function continueSearch(world: World): void {
  const rival = world.rival;
  if (!rival?.pending) return;
  const key = drawKey(world);
  const stepped = stepSearch(rival.pending, key, M12.runsPerTick);
  if (!searchDone(stepped)) {
    rival.pending = stepped;
    return;
  }
  const { search, pool, genes } = finishSearch(stepped, key);
  rival.pending = null;
  rival.pool = [...pool];
  rival.searches = [...rival.searches, search];
  rival.state = { ...rival.state, genes };
}
