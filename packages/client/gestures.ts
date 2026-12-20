export interface GestureActions {
  tap(x: number, y: number): void;
  pan(dx: number, dy: number): void;
  zoom(factor: number, x: number, y: number): void;
}

interface Finger {
  x: number;
  y: number;
}

/** How far a press may wander, in pixels, and still count as a tap. Fingers are not steady. */
const TAP_SLOP = 6;

/** Turns pointers, whether mouse, pen or fingers, into map gestures (GDD section 06). */
export class Gestures {
  readonly #actions: GestureActions;
  readonly #fingers = new Map<number, Finger>();
  /** Where a lone press began, for as long as it could still be a tap. */
  #tap: Finger | null = null;

  constructor(actions: GestureActions) {
    this.#actions = actions;
  }

  down(id: number, x: number, y: number): void {
    this.#fingers.set(id, { x, y });
    this.#tap = this.#fingers.size === 1 ? { x, y } : null;
  }

  move(id: number, x: number, y: number): void {
    const finger = this.#fingers.get(id);
    if (!finger) return;
    if (this.#tap) {
      if (Math.hypot(x - this.#tap.x, y - this.#tap.y) <= TAP_SLOP) return;
      this.#tap = null;
    }
    const before = this.#grip();
    const from = { ...finger };
    finger.x = x;
    finger.y = y;
    if (this.#fingers.size === 1) {
      this.#actions.pan(x - from.x, y - from.y);
      return;
    }
    const after = this.#grip();
    if (!before || !after) return;
    this.#actions.pan(after.x - before.x, after.y - before.y);
    if (before.spread > 0 && after.spread > 0) this.#actions.zoom(after.spread / before.spread, after.x, after.y);
  }

  up(id: number): void {
    const tap = this.#tap;
    if (this.#fingers.delete(id) && tap) this.#actions.tap(tap.x, tap.y);
    this.#tap = null;
  }

  /** The browser took the pointer away, so whatever it was doing does not count. */
  cancel(id: number): void {
    this.#fingers.delete(id);
    this.#tap = null;
  }

  /** The middle of the first two fingers and how far apart they are. */
  #grip(): { readonly x: number; readonly y: number; readonly spread: number } | null {
    const [a, b] = [...this.#fingers.values()];
    if (!a || !b) return null;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: Math.hypot(a.x - b.x, a.y - b.y) };
  }
}
