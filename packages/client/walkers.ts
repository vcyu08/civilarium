import type { Point } from './layout.ts';
import type { Route } from './walk.ts';

export interface Figure extends Point {
  /** Picks clothing and skin. It is the citizen's ID, so it stays with them. */
  readonly look: number;
}

type Doing = 'home' | 'out' | 'work' | 'back';

interface Walker {
  readonly look: number;
  route: Route;
  /** A changed route, taken up at the next departure. */
  next: Route;
  /** Distance from the house door to each point. */
  marks: readonly number[];
  doing: Doing;
  walked: number;
  wait: number;
}

/**
 * Display speeds, in map units and seconds. A day passes in a second at 1x, so real walking times could not be seen.
 * These run on display time and say nothing about the simulation clock.
 */
const PACE = 0.9;
const WORK_SECONDS = 7;
const HOME_SECONDS = 3;
const DEPARTURE_GAP = 1.1;

function distances(points: readonly Point[]): number[] {
  let total = 0;
  return points.map((point, i) => {
    const last = points[i - 1];
    if (last) total += Math.hypot(point.x - last.x, point.z - last.z);
    return total;
  });
}

const same = (a: Route, b: Route): boolean =>
  a.points.length === b.points.length && a.points.every((p, i) => {
    const q = b.points[i];
    return q !== undefined && p.x === q.x && p.y === q.y && p.z === q.z;
  });

/** Moves the figures along their routes. It is told how much display time passed and reads no clock. */
export class Walkers {
  readonly #walkers = new Map<string, Walker>();

  setRoutes(routes: readonly Route[]): void {
    const keys = new Set(routes.map((r) => r.key));
    for (const key of this.#walkers.keys()) if (!keys.has(key)) this.#walkers.delete(key);
    let leaving = 0;
    for (const route of routes) {
      const walker = this.#walkers.get(route.key);
      if (walker) {
        if (!same(walker.next, route)) walker.next = route;
        continue;
      }
      this.#walkers.set(route.key, {
        look: route.citizen, route, next: route, marks: distances(route.points), doing: 'home', walked: 0, wait: DEPARTURE_GAP * leaving++,
      });
    }
  }

  step(seconds: number): void {
    for (const walker of this.#walkers.values()) this.#move(walker, seconds);
  }

  #move(walker: Walker, seconds: number): void {
    const length = walker.marks.at(-1) ?? 0;
    switch (walker.doing) {
      case 'home':
        walker.wait -= seconds;
        if (walker.wait > 0) return;
        if (walker.route !== walker.next) {
          walker.route = walker.next;
          walker.marks = distances(walker.route.points);
        }
        walker.walked = 0;
        walker.doing = 'out';
        return;
      case 'out':
        walker.walked = Math.min(length, walker.walked + PACE * seconds);
        if (walker.walked === length) Object.assign(walker, { doing: 'work', wait: WORK_SECONDS });
        return;
      case 'work':
        walker.wait -= seconds;
        if (walker.wait <= 0) walker.doing = 'back';
        return;
      case 'back':
        walker.walked = Math.max(0, walker.walked - PACE * seconds);
        if (walker.walked === 0) Object.assign(walker, { doing: 'home', wait: HOME_SECONDS });
        return;
    }
  }

  /** Everyone who is out of doors, or everyone at work when `still`. */
  figures(still = false): Figure[] {
    return [...this.#walkers.values()].flatMap(({ doing, route, marks, walked, look }) => {
      const post = route.points.at(-1);
      if (still) return post ? [{ look, ...post }] : [];
      if (doing === 'home') return [];
      const i = Math.max(1, marks.findIndex((mark) => mark >= walked));
      const [a, b] = [route.points[i - 1], route.points[i]];
      const [from, to] = [marks[i - 1], marks[i]];
      if (!a || !b || from === undefined || to === undefined) return [];
      const share = to > from ? (walked - from) / (to - from) : 0;
      return [{ look, x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share, z: a.z + (b.z - a.z) * share }];
    });
  }
}
