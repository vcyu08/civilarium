/** Where the map camera looks. The style sheet fixes its 45 degree tilt, so a view is only a place, a zoom and a turn. */
export interface View {
  /** The ground point in the middle of the screen. */
  readonly x: number;
  readonly z: number;
  /** Pixels per map unit. A cell is sqrt(3) units wide. */
  readonly scale: number;
  /** Radians. */
  readonly yaw: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Ground {
  readonly x: number;
  readonly z: number;
}

/** The height that panning and zooming hold on to: the top of the grass. */
export const GROUND_LEVEL = 0.2;
/** Sine and cosine of 45 degrees. */
export const TILT = Math.SQRT1_2;

/** The island with room for a dock on any shore, in map units. */
const ISLAND_WIDTH = 20;
const ISLAND_DEPTH = 22;
const PAN_LIMIT = 9;

/** The style sheet's mid zoom: a cell 72 pixels wide, where a worker stands about 12 pixels tall. */
const MID_SCALE = 72 / Math.sqrt(3);
export const MIN_SCALE = 14;
export const MAX_SCALE = 170;

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

/** GDD section 06: 60 degree steps. The first is turned 30 degrees so that buildings show two walls. */
export const turnAngle = (step: number): number => Math.PI / 6 + step * (Math.PI / 3);

/** The whole island, or the village at mid zoom when the screen is too small for that. */
export const startView = (size: Size): View => ({
  x: 0, z: 0, yaw: turnAngle(0),
  scale: clamp(Math.min(size.width / ISLAND_WIDTH, size.height / (ISLAND_DEPTH * TILT)), MID_SCALE, MAX_SCALE),
});

/** Turns an offset on screen into an offset on the ground. */
function groundOffset({ scale, yaw }: View, dx: number, dy: number): Ground {
  const across = dx / scale;
  const toward = dy / (scale * TILT);
  return { x: across * Math.cos(yaw) + toward * Math.sin(yaw), z: toward * Math.cos(yaw) - across * Math.sin(yaw) };
}

export function groundAt(view: View, size: Size, px: number, py: number): Ground {
  const { x, z } = groundOffset(view, px - size.width / 2, py - size.height / 2);
  return { x: view.x + x, z: view.z + z };
}

export function toScreen(view: View, size: Size, point: Ground & { readonly y?: number }): { readonly x: number; readonly y: number } {
  const [dx, dz] = [point.x - view.x, point.z - view.z];
  const across = dx * Math.cos(view.yaw) - dz * Math.sin(view.yaw);
  const toward = dx * Math.sin(view.yaw) + dz * Math.cos(view.yaw);
  const up = (point.y ?? GROUND_LEVEL) - GROUND_LEVEL;
  return { x: size.width / 2 + across * view.scale, y: size.height / 2 + (toward - up) * TILT * view.scale };
}

/** Keeps some of the island on screen. */
function within(view: View): View {
  const far = Math.hypot(view.x, view.z);
  return far <= PAN_LIMIT ? view : { ...view, x: view.x * (PAN_LIMIT / far), z: view.z * (PAN_LIMIT / far) };
}

/** Moves the map with a pointer that moved by this many pixels. */
export function pan(view: View, dx: number, dy: number): View {
  const { x, z } = groundOffset(view, dx, dy);
  return within({ ...view, x: view.x - x, z: view.z - z });
}

/** Room for the row of buttons at the top of the map, in pixels. */
const MAP_BUTTONS = 40;

/** Parts of the screen under a panel, in pixels. */
export interface Covered {
  readonly left: number;
  readonly bottom: number;
}

/** Moves the map just enough to show a point clear of the edges and of any panel. */
export function reveal(view: View, size: Size, point: Ground, { left, bottom }: Covered = { left: 0, bottom: 0 }): View {
  const { x, y } = toScreen(view, size, point);
  const margin = Math.min(60, (size.width - left) / 3, (size.height - bottom) / 3);
  const dx = clamp(x, left + margin, size.width - margin) - x;
  const dy = clamp(y, margin + MAP_BUTTONS, size.height - bottom - margin) - y;
  return dx === 0 && dy === 0 ? view : pan(view, dx, dy);
}

/** Zooms so that the ground under the pointer stays there. */
export function zoom(view: View, size: Size, factor: number, px: number, py: number): View {
  const held = groundAt(view, size, px, py);
  const next = { ...view, scale: clamp(view.scale * factor, MIN_SCALE, MAX_SCALE) };
  const moved = groundAt(next, size, px, py);
  return within({ ...next, x: next.x + held.x - moved.x, z: next.z + held.z - moved.z });
}
