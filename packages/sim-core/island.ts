import { aurelLayout } from '@civilarium/content';
import type { Axial, IslandMap, MapOrigin, StartFacility, StartSite, Terrain, Tile, TileId, TilePair } from '@civilarium/contracts';
import { cells, comparePairs, hexDistance, neighborsOf, pairKey, tileIdAt, tilePair } from './hex.ts';
import { edgeSet, reach } from './reach.ts';
import { isCoastal, isFertile, isOpen, siteRules, touches } from './sites.ts';
import { paintTerrain, riverBetween } from './terrain.ts';

export const MAX_RETRIES = 16;

/** M05: three 10-minute edges each way is an hour, the longest commute that costs no work. */
const MAX_COMMUTE_EDGES = 3;

/** Scarcest sites first, so the houses do not take them. */
const START_ORDER: readonly StartFacility[] = ['lumberCamp', 'farm', 'well', 'house', 'house', 'house', 'house'];

/** Lists every start requirement the map breaks (GDD section 02). Empty means the start is legal. */
export function startProblems(map: IslandMap): string[] {
  const problems: string[] = [];
  const { tiles, sites } = map;
  const river = edgeSet(map.river);
  const paths = edgeSet(map.paths);
  const placed = (facility: StartFacility): TileId[] => sites.filter((s) => s.facility === facility).map((s) => s.tileId);
  const [hall] = placed('hall');
  const expected = ['hall', ...START_ORDER].sort().join();
  if (hall === undefined || sites.map((s) => s.facility).sort().join() !== expected
    || new Set(sites.map((s) => s.tileId)).size !== sites.length) return ['wrong starting facilities'];

  const rules = siteRules(tiles, map.river);
  for (const site of sites) {
    const tile = tiles[site.tileId - 1];
    if (!tile || !rules[site.facility](tile)) problems.push(`illegal ${site.facility} site`);
  }

  if (map.paths.some((pair) => river.has(pairKey(pair)))) problems.push('a start path crosses the river');
  const byPath = reach(tiles, hall, (edge) => paths.has(edge));
  if (sites.some((s) => !byPath.has(s.tileId))) problems.push('start paths are not connected');
  else {
    const work = [...placed('farm'), ...placed('well'), ...placed('lumberCamp')];
    const tooFar = placed('house').some((house) => {
      const walk = reach(tiles, house, (edge) => paths.has(edge));
      return work.some((w) => (walk.get(w)?.distance ?? Infinity) > MAX_COMMUTE_EDGES);
    });
    if (tooFar) problems.push('start commute is over an hour');
  }

  const dry = (edge: string): boolean => !river.has(edge);
  const bank = reach(tiles, hall, dry);
  const across = tiles.find((t) => !bank.has(t.id));
  if (!across || reach(tiles, across.id, dry).size + bank.size !== tiles.length) problems.push('river does not separate two banks');

  const occupied = new Set(sites.map((s) => s.tileId));
  const free = tiles.filter((t) => bank.has(t.id) && !occupied.has(t.id));
  const bankTerrain = tiles.map((t): Tile => (bank.has(t.id) ? t : { ...t, terrain: 'grass' }));
  if (!free.some(isFertile)) problems.push('no empty fertile tile');
  if (!free.some((t) => isOpen(t) && touches(bankTerrain, t, 'rock'))) problems.push('no reachable stone deposit');
  if (!free.some((t) => isOpen(t) && isCoastal(t))) problems.push('no free coast');
  return problems;
}

/** Places the starting village around one hall cell, or returns null if it does not fit. */
function placeVillage(tiles: readonly Tile[], river: readonly TilePair[], hall: Tile): Pick<IslandMap, 'sites' | 'paths'> | null {
  const rules = siteRules(tiles, river);
  const wet = edgeSet(river);
  const routes = reach(tiles, hall.id, (edge) => !wet.has(edge));
  const nearest = tiles
    .map((tile) => ({ tile, distance: routes.get(tile.id)?.distance ?? Infinity }))
    .filter(({ distance }) => distance > 0 && distance <= MAX_COMMUTE_EDGES)
    .sort((a, b) => a.distance - b.distance || a.tile.id - b.tile.id);

  const sites: StartSite[] = [{ facility: 'hall', tileId: hall.id }];
  const paths = new Map<string, TilePair>();
  for (const facility of START_ORDER) {
    const spot = nearest.find(({ tile }) => rules[facility](tile) && !sites.some((s) => s.tileId === tile.id));
    if (!spot) return null;
    sites.push({ facility, tileId: spot.tile.id });
    let at = spot.tile.id;
    for (let from = routes.get(at)?.from ?? null; from !== null; from = routes.get(at)?.from ?? null) {
      const pair = tilePair(at, from);
      paths.set(pairKey(pair), pair);
      at = from;
    }
  }
  return { sites, paths: [...paths.values()].sort(comparePairs) };
}

/** One attempt at a seed: paint it, then try hall cells from the center outward. */
function generate(seed: string): IslandMap | null {
  const { tiles, river } = paintTerrain(seed);
  const center = { q: 0, r: 0 };
  const halls = tiles
    .filter((t) => isOpen(t) && !isCoastal(t))
    .sort((a, b) => hexDistance(a, center) - hexDistance(b, center) || a.id - b.id);
  for (const hall of halls) {
    const village = placeVillage(tiles, river, hall);
    if (!village) continue;
    const map: IslandMap = { seed, origin: { kind: 'generated', attempt: 0 }, tiles, river, ...village };
    if (startProblems(map).length === 0) return map;
  }
  return null;
}

/** Builds the hand-made Aurel map from content. */
export function aurelIsland(seed: string, origin: MapOrigin): IslandMap {
  const letters: Readonly<Record<string, readonly [Terrain, height: number, moisture: number]>> = {
    G: ['grass', 250, 450], H: ['hills', 600, 350], F: ['forest', 300, 750], R: ['rock', 900, 150],
  };
  const read = (rows: readonly string[]): string => {
    const text = rows.join('');
    if (text.length !== cells.length) throw new Error(`Aurel layout has ${text.length} cells`);
    return text;
  };
  const tileAt = ({ q, r }: Axial): TileId => {
    const found = tileIdAt(q, r);
    if (found === null) throw new Error(`Aurel layout uses ocean cell ${q},${r}`);
    return found;
  };
  const terrain = read(aurelLayout.terrain);
  const soil = read(aurelLayout.soil);
  const far = read(aurelLayout.farBank);
  const tiles = cells.map((cell, i): Tile => {
    const kind = letters[terrain.charAt(i)];
    if (!kind) throw new Error(`Aurel layout has unknown terrain ${terrain.charAt(i)}`);
    return { ...cell, terrain: kind[0], height: kind[1], soil: Number(soil.charAt(i)) * 100, moisture: kind[2], neighbors: neighborsOf(cell) };
  });
  return {
    seed,
    origin,
    tiles,
    river: riverBetween([...far].map((mark) => mark === 'x')),
    paths: aurelLayout.paths.map(([a, b]) => tilePair(tileAt(a), tileAt(b))).sort(comparePairs),
    sites: aurelLayout.sites.map((site) => ({ facility: site.facility, tileId: tileAt(site) })),
  };
}

/** Tries the seed, then up to 16 derived seeds, then falls back to Aurel (TDD M05). */
export function selectIsland(seed: string, attemptSeed: (seed: string) => IslandMap | null): IslandMap {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const map = attemptSeed(attempt === 0 ? seed : `${seed}#${attempt}`);
    if (map) return { ...map, seed, origin: { kind: 'generated', attempt } };
  }
  return aurelIsland(seed, { kind: 'fallback' });
}

export const createIsland = (seed: string): IslandMap =>
  seed === 'aurel' ? aurelIsland(seed, { kind: 'aurel' }) : selectIsland(seed, generate);
