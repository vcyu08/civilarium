import type { TileId, World } from '@civilarium/contracts';
import { useEffect, useRef } from 'react';
import { Gestures } from './gestures.ts';
import { MapScene } from './scene.ts';
import type { Preview } from './scene.ts';

interface Props {
  readonly world: World;
  readonly selected: TileId | null;
  readonly preview: Preview | null;
  readonly paused: boolean;
  readonly onSelect: (tile: TileId | null) => void;
  readonly onProblem: (message: string) => void;
}

/** Safari reports a trackpad pinch this way. Other browsers send a wheel event with Ctrl held. */
interface PinchEvent extends UIEvent {
  readonly scale: number;
  readonly clientX: number;
  readonly clientY: number;
}

const WHEEL_ZOOM = 0.0015;
const PINCH_ZOOM = 0.01;
/** Pixels in a line, for wheels that count lines. */
const WHEEL_LINE = 16;

export function IslandMap({ world, selected, preview, paused, onSelect, onProblem }: Props) {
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
    map.reducedMotion = still.matches;
    still.addEventListener('change', () => { map.reducedMotion = still.matches; }, { signal });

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
  useEffect(() => { scene.current?.select(selected); }, [selected]);

  // Previews are small, and the same one often comes again with each new copy of the world.
  const shown = JSON.stringify(preview);
  useEffect(() => { scene.current?.setPreview(JSON.parse(shown) as Preview | null); }, [shown]);
  useEffect(() => { if (scene.current) scene.current.paused = paused; }, [paused]);

  return (
    <div className="map">
      <canvas ref={canvas} role="img" aria-label="Map of the island" />
      <div className="turns">
        <button type="button" aria-label="Turn the map left" onClick={() => scene.current?.turn(-1)}>⟲</button>
        <button type="button" aria-label="Turn the map right" onClick={() => scene.current?.turn(1)}>⟳</button>
      </div>
    </div>
  );
}
