import type { IslandMap, Tile } from '@civilarium/contracts';
import { createIsland, stateHash } from '@civilarium/sim-core';

function check(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const pairKey = (a: number, b: number) => `${Math.min(a, b)}-${Math.max(a, b)}`;

/**
 * Checks one island from coordinates alone. It deliberately shares no code with the generator's own validation,
 * so a mistake there cannot hide itself.
 */
function checkIsland(map: IslandMap): void {
  const tiles = new Map(map.tiles.map((t) => [t.id as number, t]));
  check(new Set(map.tiles.map((t) => `${t.q},${t.r}`)).size === 91 && tiles.size === 91, 'needs 91 unique cells');
  check(map.tiles.every((t) => Math.max(Math.abs(t.q), Math.abs(t.r), Math.abs(t.q + t.r)) <= 5), 'cell off the grid');

  const steps = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]] as const;
  const around = (t: Tile): Tile[] =>
    map.tiles.filter((o) => steps.some(([q, r]) => o.q === t.q + q && o.r === t.r + r));
  const coastal = (t: Tile) => Math.max(Math.abs(t.q), Math.abs(t.r), Math.abs(t.q + t.r)) === 5;
  const open = (t: Tile) => t.terrain === 'grass' || t.terrain === 'hills';
  const river = new Set(map.river.map(([a, b]) => pairKey(a, b)));
  const paths = new Set(map.paths.map(([a, b]) => pairKey(a, b)));
  const frontage = new Set(map.river.flat().map(Number));

  const walk = (from: Tile, passable: (a: Tile, b: Tile) => boolean): Map<number, number> => {
    const distance = new Map<number, number>([[from.id, 0]]);
    const queue = [from];
    for (const t of queue) {
      for (const next of around(t)) {
        if (distance.has(next.id) || !passable(t, next)) continue;
        distance.set(next.id, (distance.get(t.id) ?? 0) + 1);
        queue.push(next);
      }
    }
    return distance;
  };

  const sites = (type: string): Tile[] => map.sites.filter((s) => s.facility === type).map((s) => {
    const t = tiles.get(s.tileId);
    check(t !== undefined, 'site off the map');
    return t;
  });
  const [hall] = sites('hall');
  check(hall !== undefined && open(hall), 'illegal hall');
  const houses = sites('house');
  const [farm, well, camp] = [...sites('farm'), ...sites('well'), ...sites('lumberCamp')];
  check(map.sites.length === 8 && new Set(map.sites.map((s) => s.tileId)).size === 8, 'needs 8 sites on 8 cells');
  check(houses.length === 4 && houses.every((t) => t.terrain === 'hills' || (t.terrain === 'grass' && !frontage.has(t.id))), 'illegal house');
  check(farm !== undefined && farm.terrain === 'grass' && !frontage.has(farm.id), 'illegal or non-neutral farm');
  check(well !== undefined && open(well) && !coastal(well), 'illegal well');
  check(camp !== undefined && open(camp) && around(camp).some((t) => t.terrain === 'forest'), 'illegal lumber camp');

  check([...paths].every((p) => !river.has(p)), 'a start path crosses the river');
  for (const house of houses) {
    const byPath = walk(house, (a, b) => paths.has(pairKey(a.id, b.id)));
    check(byPath.has(hall.id), 'house cut off from the hall');
    // M05: 3 edges is a 60-minute round trip, the longest with no lost work, so the founding farm keeps L = 4.
    for (const work of [farm, well, camp]) check((byPath.get(work.id) ?? 99) <= 3, 'start commute is over an hour');
  }

  const bank = walk(hall, (a, b) => !river.has(pairKey(a.id, b.id)));
  const far = map.tiles.find((t) => !bank.has(t.id));
  check(far !== undefined, 'the river does not divide the island');
  check(walk(far, (a, b) => !river.has(pairKey(a.id, b.id))).size === 91 - bank.size, 'more than two banks');

  const occupied = new Set(map.sites.map((s) => s.tileId as number));
  const free = map.tiles.filter((t) => bank.has(t.id) && !occupied.has(t.id));
  check(free.some((t) => t.terrain === 'grass' && t.soil >= 500), 'no empty fertile tile');
  check(free.some((t) => open(t) && around(t).some((o) => o.terrain === 'rock' && bank.has(o.id))), 'no reachable quarry site');
  check(free.some((t) => open(t) && coastal(t)), 'no reachable free coast');
}

/** A01: generate 1,000 seeds twice (TDD section 11). */
export function a01Island(): void {
  let fallbacks = 0;
  for (let i = 0; i < 1000; i += 1) {
    const seed = `a01-${i}`;
    const map = createIsland(seed);
    try {
      checkIsland(map);
      check(stateHash(map) === stateHash(createIsland(seed)), 'hashes differ between runs');
    } catch (error) {
      throw new Error(`seed ${seed}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
    if (map.origin.kind === 'fallback') fallbacks += 1;
  }
  // Otherwise a broken generator would pass by always returning Aurel.
  check(fallbacks <= 10, `${fallbacks} of 1,000 seeds fell back to Aurel`);
}
