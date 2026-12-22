import { dailyNeed, EVENT_RULES } from '@civilarium/content';
import { EXTRACT_SHARE, GENE_NAMES, M12, SPENDING_GENES } from '@civilarium/content/rival';
import { DAYS_PER_MONTH, dayOfTick } from '@civilarium/contracts';
import type { Genes, Rival, RivalSearch, RivalState, SeedRun, Tick, WaterChoice, World } from '@civilarium/contracts';
import { nextTrust } from './cooperation.ts';
import { regrowth, RULES, shareStock } from './ecology.ts';
import { drawKey, randomFraction, streams } from './random.ts';
import type { SeedKey } from './random.ts';
import { monthOf, publicView, rivalChoice } from './rival.ts';
import type { PublicView } from './rival.ts';

// Phase 8 Task 5 (decision 6; TDD M12): the village upriver's evolutionary strategy search, run in its own small model
// so a review costs milliseconds and replays exactly. It reads the public view alone (decision 7), and its draws come
// from the world's draw key, so a forecast trial's rival searches on the trial's key (decision 10).

export { GENE_NAMES };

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

interface Raw { readonly alive: number; readonly happiness: number; readonly ecology: number; readonly grown: number }

/**
 * Ten years of the rival under one genome on one seed's weather, sharing the aquifer day by day with a player who
 * keeps their last review's choice and their present size, as the public view shows them.
 */
function simulate(start: RivalState, genes: Genes, view: PublicView, aquifer: number, weather: readonly number[]): Raw {
  const { capacity, regrowth: rate } = RULES.aquifer;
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
      const shares = shareStock(level, [{ id: 0, quantity: ask }, { id: 1, quantity: yourAsk }]);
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
function score(raws: readonly (readonly Raw[])[]): SeedRun[][] {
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

/** A stream of the search's own draws at one review, numbered as they are taken. */
function draws(key: SeedKey, at: Tick): () => number {
  let n = 0;
  return () => randomFraction(key, streams.rival, at, 1_000, n++);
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

/**
 * One search, from the rival's own record, the public view, and its own dice (the world's draw key on the rival
 * stream, at this tick). Nothing else of the world reaches it, which RV2 checks (decision 7).
 */
export function runSearch(rival: Readonly<Rival>, view: PublicView, key: SeedKey, at: Tick): SearchResult {
  const next = draws(key, at);
  const incumbent = rival.state.genes;
  const pool = rival.pool.length === M12.variants ? rival.pool
    : [incumbent, ...Array.from({ length: M12.variants - 1 }, () => mutate(incumbent, M12.firstSpread, next))];
  const aquifer = view.aquifer;
  const seeds = (from: number, count: number) => Array.from({ length: count }, (_, s) => weatherOf(key, at, from + s));
  const [training, heldOut] = [seeds(0, M12.trainingSeeds), seeds(100, M12.heldOutSeeds)];
  const trained = score(pool.map((genes) => training.map((weather) => simulate(rival.state, genes, view, aquifer, weather)))).map(meanScore);
  const best = trained.reduce((top, s, i) => (s > (trained[top] ?? -1) ? i : top), 0);
  const winner = pool[best] ?? incumbent;
  const [winnerRuns, incumbentRuns] = score([winner, incumbent].map((genes) => heldOut.map((weather) => simulate(rival.state, genes, view, aquifer, weather))));
  const adopted = winner !== incumbent && adopts(winnerRuns ?? [], incumbentRuns ?? []);
  const search: RivalSearch = { year: Math.floor(view.day / 360), training: trained, winner, heldOut: { winner: winnerRuns ?? [], incumbent: incumbentRuns ?? [] }, adopted };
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
  return { search, pool: [...ranked.slice(0, M12.elites).map((r) => r.genes), ...children], genes: adopted ? winner : incumbent };
}

/** At the close of every fifth year: score, test, adopt by the rule, and breed the next pool. */
export function searchRival(world: World): void {
  const rival = world.rival;
  if (!rival || dayOfTick(world.tick) % (360 * M12.everyYears) !== 0) return;
  const { search, pool, genes } = runSearch(rival, publicView(world), drawKey(world), world.tick);
  rival.pool = [...pool];
  rival.searches = [...rival.searches, search];
  rival.state = { ...rival.state, genes };
}
