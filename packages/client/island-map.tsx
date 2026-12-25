import type { TileId, World } from '@civilarium/contracts';
import { useEffect, useRef, useState } from 'react';
import type { MouseEvent, RefObject } from 'react';
import { Button } from './button.tsx';
import { Gestures } from './gestures.ts';
import { MapLegend } from './map-legend.tsx';
import { MapScene } from './scene.ts';
import type { Preview } from './scene.ts';
import type { Overlay } from './overlays.ts';
import { activeProfile } from './profile.ts';
import { motionReduced } from './settings.ts';
import type { Motion } from './settings.ts';

/** A clockwise arrow round three quarters of a circle; turning left draws it mirrored. */
const TURN_ARROW = 'M12 4a8 8 0 1 0 8 8h-2.6A5.4 5.4 0 1 1 12 6.6V10l5-4.7L12 .6z';

interface Props {
  readonly world: World;
  /** Cells to outline. */
  readonly selected: readonly TileId[];
  /** The list's cursor, which the map keeps in view. */
  readonly cursor: TileId | null;
  /** Covers part of the map while it is open. */
  readonly panel: RefObject<HTMLElement | null>;
  readonly listOpen: boolean;
  readonly onList: (event: MouseEvent<HTMLElement>) => void;
  readonly preview: Preview | null;
  readonly paused: boolean;
  readonly onSelect: (tile: TileId | null) => void;
  readonly onProblem: (message: string) => void;
  /** Phase 7 Task 9: the open panel's overlay, or none. */
  readonly overlay: Overlay | null;
  /** Phase 9 Task 5: reduced motion follows the system unless the player chose. */
  readonly motion: Motion;
}

/** Safari reports a trackpad pinch this way. Other browsers send a wheel event with Ctrl held. */
interface PinchEvent extends UIEvent {
  readonly scale: number;
  readonly clientX: number;
  readonly clientY: number;
}

const WHEEL_ZOOM = 0.0015;
const PINCH_ZOOM = 0.01;
const ZOOM_STEP = 1.4;
/** Pixels in a line, for wheels that count lines. */
const WHEEL_LINE = 16;

export function IslandMap({ world, selected, cursor, panel, listOpen, onList, preview, paused, onSelect, onProblem, overlay, motion }: Props) {
  const [legendOpen, setLegendOpen] = useState(false);
  const [systemReduces, setSystemReduces] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const reduced = motionReduced(motion, systemReduces);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<MapScene | null>(null);
  const report = useRef({ onSelect, onProblem });
  useEffect(() => { report.current = { onSelect, onProblem }; });

  useEffect(() => {
    const element = canvas.current;
    if (!element) return undefined;
    let map: MapScene;
    try {
      map = new MapScene(element);
    } catch {
      report.current.onProblem('this browser could not start WebGL, which draws the map');
      return undefined;
    }
    scene.current = map;
    const stop = new AbortController();
    const { signal } = stop;

    const still = matchMedia('(prefers-reduced-motion: reduce)');
    still.addEventListener('change', () => { setSystemReduces(still.matches); }, { signal });

    const fit = new ResizeObserver(() => { map.resize(element.clientWidth, element.clientHeight, devicePixelRatio); });
    fit.observe(element);

    const at = (event: { readonly clientX: number; readonly clientY: number }): [number, number] => {
      const { left, top } = element.getBoundingClientRect();
      return [event.clientX - left, event.clientY - top];
    };
    const hands = new Gestures({
      tap: (x, y) => { report.current.onSelect(map.pick(x, y)); },
      pan: (dx, dy) => { map.pan(dx, dy); },
      zoom: (factor, x, y) => { map.zoom(factor, x, y); },
    });
    let touching = 0;
    element.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      touching += 1;
      element.setPointerCapture(event.pointerId);
      hands.down(event.pointerId, ...at(event));
    }, { signal });
    element.addEventListener('pointermove', (event) => { hands.move(event.pointerId, ...at(event)); }, { signal });
    element.addEventListener('pointerup', (event) => { touching = Math.max(0, touching - 1); hands.up(event.pointerId); }, { signal });
    element.addEventListener('pointercancel', (event) => { touching = Math.max(0, touching - 1); hands.cancel(event.pointerId); }, { signal });

    element.addEventListener('wheel', (event) => {
      event.preventDefault();
      const pixels = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE : 1);
      map.zoom(Math.exp(-pixels * (event.ctrlKey ? PINCH_ZOOM : WHEEL_ZOOM)), ...at(event));
    }, { signal, passive: false });
    let pinched = 1;
    element.addEventListener('gesturestart', (event) => { event.preventDefault(); pinched = 1; }, { signal });
    element.addEventListener('gesturechange', (event) => {
      event.preventDefault();
      const pinch = event as PinchEvent;
      // On a touchscreen the pointers above already carry the same pinch.
      if (touching === 0) map.zoom(pinch.scale / pinched, ...at(pinch));
      pinched = pinch.scale;
    }, { signal });

    let frame = requestAnimationFrame(function draw(now) {
      activeProfile?.frame(now);
      map.render(now);
      frame = requestAnimationFrame(draw);
    });
    return () => {
      cancelAnimationFrame(frame);
      stop.abort();
      fit.disconnect();
      map.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => { scene.current?.setWorld(world); }, [world]);
  // Redrawn only when what it shows changes, not on every tick.
  const shaded = JSON.stringify(overlay);
  useEffect(() => { scene.current?.setOverlay(JSON.parse(shaded) as Overlay | null); }, [shaded]);
  const outlined = JSON.stringify(selected);
  useEffect(() => { scene.current?.select(JSON.parse(outlined) as TileId[]); }, [outlined]);
  useEffect(() => {
    const [map, over] = [canvas.current?.getBoundingClientRect(), panel.current?.getBoundingClientRect()];
    if (cursor === null || !map) return;
    // On a phone the panel is a sheet across the bottom, and otherwise it stands at the left.
    const sheet = over !== undefined && over.width >= map.width;
    scene.current?.reveal(cursor, { left: over && !sheet ? over.right - map.left : 0, bottom: sheet ? Math.max(0, map.bottom - over.top) : 0 });
  }, [cursor, panel]);

  // Previews are small, and the same one often comes again with each new copy of the world.
  const shown = JSON.stringify(preview);
  useEffect(() => { scene.current?.setPreview(JSON.parse(shown) as Preview | null); }, [shown]);
  useEffect(() => { if (scene.current) scene.current.paused = paused; }, [paused]);
  useEffect(() => { if (scene.current) scene.current.reducedMotion = reduced; }, [reduced]);

  return (
    <div className="map" data-motion={reduced ? 'reduced' : 'full'}>
      <canvas ref={canvas} role="img" aria-label="Map of the island. The list of cells offers the same choices." data-overlay={overlay ? `${overlay.kind} ${overlay.cells.length}` : 'none'} />
      <div className="turns">
        {/* 1.2 Task 4: each button says its name in a tooltip on hover and keyboard focus; the turn arrows are drawn. */}
        <Button aria-label="Turn left" onClick={() => scene.current?.turn(-1)}>
          <svg className="turn" viewBox="0 0 24 24" aria-hidden="true"><path d={TURN_ARROW} transform="translate(24 0) scale(-1 1)" /></svg>
          <span className="tip" aria-hidden="true">Turn left</span>
        </Button>
        <Button aria-label="Turn right" onClick={() => scene.current?.turn(1)}>
          <svg className="turn" viewBox="0 0 24 24" aria-hidden="true"><path d={TURN_ARROW} /></svg>
          <span className="tip" aria-hidden="true">Turn right</span>
        </Button>
        <Button aria-label="Zoom out" onClick={() => scene.current?.zoomMiddle(1 / ZOOM_STEP)}>−<span className="tip" aria-hidden="true">Zoom out</span></Button>
        <Button aria-label="Zoom in" onClick={() => scene.current?.zoomMiddle(ZOOM_STEP)}>+<span className="tip" aria-hidden="true">Zoom in</span></Button>
        <Button aria-label="List of cells" aria-expanded={listOpen} onClick={onList}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 3h2v2H1zM5 3h10v2H5zM1 7h2v2H1zM5 7h10v2H5zM1 11h2v2H1zM5 11h10v2H5z" /></svg>
          <span className="tip" aria-hidden="true">List of cells</span>
        </Button>
        <Button aria-label="Map legend" aria-expanded={legendOpen} onClick={() => { setLegendOpen((open) => !open); }}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1l6 3.5v7L8 15l-6-3.5v-7zM8 3.3L4 5.6v4.8l4 2.3 4-2.3V5.6z" /></svg>
          <span className="tip" aria-hidden="true">Map legend</span>
        </Button>
      </div>
      {legendOpen && <MapLegend />}
    </div>
  );
}
