import type { BuildableType, BuildingType, Tile, TileId, TilePair, World } from '@civilarium/contracts';
import { isDrySeason, sickHomes } from '@civilarium/runtime/messages';
import { InstancedBufferAttribute, Mesh, OrthographicCamera, Raycaster, Scene, Vector2, WebGLRenderer } from 'three';
import type { BufferGeometry, Intersection, Material, Object3D } from 'three';
import { Batch } from './batch.ts';
import { GROUND_LEVEL, pan, reveal, startView, TILT, toScreen, turnAngle, zoom } from './camera.ts';
import type { Covered, Size, View } from './camera.ts';
import { landFaces, pathFaces } from './land.ts';
import { centerOf, groundOf, tileOf } from './layout.ts';
import type { Point } from './layout.ts';
import { ghost, ghostDepth, haze, shadow, solid, turnSun } from './materials.ts';
import { boat, boulders, bridge, cloth, crate, CROP_ROWS, cropRow, cropRowAt, farmBed, figures, fishShadow, gull, models, posts, ripple, ruin, sack, smoke, tools, tree } from './models.ts';
import { MOST_RIPPLES, rippleSites, ripplesAt, smokeAt } from './ambient.ts';
import { SACKS, stateCues } from './cues.ts';
import { mix, palette } from './palette.ts';
import type { Overlay } from './overlays.ts';
import { askew, boulderSites, bridgeAt, crossesRiver, fishCues, plannedBuildings, plannedEdges, seaward, standing, trees } from './scenery.ts';
import type { Placement } from './scenery.ts';
import { ground, hexagon, tilesOfTriangles, toGeometry } from './shapes.ts';
import type { Face, Vec } from './shapes.ts';
import { routesIn } from './walk.ts';
import { Walkers } from './walkers.ts';

/** Drawing order after the solid pieces. */
const SHADOWS = 1;
const GHOST_DEPTH = 2;
const GHOSTS = 3;

const CELLS = 91;
const TREES_PER_CELL = 6;
/** GDD section 05: the prototype stops growing at 300 people. */
const MOST_PEOPLE = 300;
/** Covers the sea around the island at the widest zoom. */
const SEA_HALF = 200;
const CAMERA_DISTANCE = 400;

/** A turn closes most of its gap in this many seconds. */
const TURN_SECONDS = 0.09;
/** After a stall or a hidden tab, figures carry on from where they were. */
const LONGEST_STEP = 0.1;

/** What the build tray would put on the map. `allowed` is the engine's answer for this spot. */
export interface Preview {
  readonly site: { readonly type: BuildableType; readonly tile: TileId } | { readonly edge: TilePair };
  readonly allowed: boolean;
}

/** A mesh whose shape is replaced when the ground changes. */
class Sheet {
  readonly mesh: Mesh<BufferGeometry, Material>;
  #tiles: (TileId | null)[] = [];

  constructor(scene: Object3D, material: Material, order = 0) {
    this.mesh = new Mesh(toGeometry([]), material);
    this.mesh.renderOrder = order;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  set(faces: readonly Face[]): void {
    this.mesh.geometry.dispose();
    this.mesh.geometry = toGeometry(faces);
    this.mesh.visible = faces.length > 0;
    this.#tiles = tilesOfTriangles(faces);
  }

  tileAt(triangle: number): TileId | null { return this.#tiles[triangle] ?? null; }
}

/** The style sheet's mark for a spot that can't be used. The stripes say it without relying on the red. */
function hatching(tile: Tile): Face[] {
  const { x, z } = centerOf(tile);
  const y = groundOf(tile) + 0.02;
  const [inner, outer] = [hexagon(x, y, z, 0.88), hexagon(x, y, z, 0.96)];
  const rim = outer.map((p, i) => ground([p, outer[(i + 1) % 6] ?? p, inner[(i + 1) % 6] ?? p, inner[i] ?? p], palette.refuse));
  const stripes = [-0.6, -0.36, -0.12, 0.12, 0.36, 0.6].map((at) => {
    const end = (offset: number): number => 0.9 - Math.abs(offset) / Math.sqrt(3);
    const [left, right] = [at - 0.03, at + 0.03];
    const points: Vec[] = [[x + left, y, z - end(left)], [x + right, y, z - end(right)], [x + right, y, z + end(right)], [x + left, y, z + end(left)]];
    return ground(points, palette.refuse);
  });
  return [...rim, ...stripes];
}

/**
 * Draws a world it is handed (TDD section 10). It moves figures and the camera on display time, and never reads or
 * drives the simulation clock.
 */
/** Gives a geometry a fade for each of its copies, read by the haze material. */
function withFade(geometry: BufferGeometry, capacity: number): BufferGeometry {
  geometry.setAttribute('fade', new InstancedBufferAttribute(new Float32Array(capacity).fill(1), 1));
  return geometry;
}

export class MapScene {
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #camera = new OrthographicCamera();
  readonly #raycaster = new Raycaster();
  readonly #walkers = new Walkers();
  readonly #materials = { solid: solid(), shadow: shadow(), ghost: ghost(), ghostDepth: ghostDepth(), haze: haze() };

  readonly #land = new Sheet(this.#scene, this.#materials.solid);
  readonly #paths = new Sheet(this.#scene, this.#materials.solid);
  readonly #plannedPaths = new Sheet(this.#scene, this.#materials.ghost, GHOSTS);
  readonly #outline = new Sheet(this.#scene, this.#materials.solid);
  /** Phase 7 Task 9: the open panel's overlay. */
  readonly #overlay = new Sheet(this.#scene, this.#materials.solid);
  readonly #previewGround = new Sheet(this.#scene, this.#materials.solid);
  readonly #previewPath = new Sheet(this.#scene, this.#materials.ghost, GHOSTS);
  readonly #previewPieces = new Map<BuildingType | 'bridge', Batch>();
  #preview: Preview | null = null;
  readonly #buildings = new Map<string, Batch>();
  readonly #planned = new Map<BuildingType | 'bridge', Batch>();
  readonly #trees = this.#piece(tree(), CELLS * TREES_PER_CELL);
  readonly #boulders = this.#piece(boulders(), CELLS);
  readonly #fishShadows = this.#piece(fishShadow(), CELLS * 4);
  readonly #gulls = this.#piece(gull(), CELLS * 2);
  readonly #posts = this.#piece(posts(), CELLS);
  /** 1.2 Task 7: the cues of "State you can see". */
  readonly #tools = this.#piece(tools(), CELLS);
  readonly #sacks = this.#piece(sack(), CELLS * SACKS);
  readonly #crates = this.#piece(crate(), CELLS * 2);
  /** Item 4 of the Three.js review: see-through, faded per puff, and with no shadow pass. */
  readonly #smoke = new Batch(this.#scene, withFade(toGeometry(smoke()), CELLS), [{ material: this.#materials.haze, order: 0 }], CELLS);
  /** 1.2 Task 8: ripples on the sea, and where the smoke rests before it rises. */
  readonly #ripples = new Batch(this.#scene, toGeometry(ripple()), [{ material: this.#materials.solid, order: 0 }], MOST_RIPPLES);
  #smokeRest: Placement[] = [];
  #rippleSites: Placement[] = [];
  #ambient: Placement[] = [];
  readonly #figures = figures.map((make) => this.#piece(make(), MOST_PEOPLE));

  #size: Size = { width: 1, height: 1 };
  #view: View = startView(this.#size);
  /** Counts turns without wrapping, so that the map never spins the long way round. */
  #turns = 0;
  #moved = false;
  #world: World | null = null;
  #drawn = { land: '', pieces: '', routes: '', cues: '' };
  #last: number | null = null;
  /** Turns jump and workers stand at their work when the player asks for less motion (GDD section 06). */
  reducedMotion = false;
  /** Figures stand still while the player has paused the island. */
  paused = false;

  constructor(canvas: HTMLCanvasElement) {
    this.#renderer = new WebGLRenderer({ canvas, antialias: true, stencil: true });
    this.#renderer.setClearColor(palette.sea);
  }

  get drawCalls(): number { return this.#renderer.info.render.calls; }

  /** 1.2 Task 8: where the smoke and ripples were last drawn, for tests. */
  get ambient(): readonly Placement[] { return this.#ambient; }

  #piece(faces: readonly Face[], capacity: number): Batch {
    const { solid: material, shadow: dark } = this.#materials;
    return new Batch(this.#scene, toGeometry(faces), [{ material, order: 0 }, { material: dark, order: SHADOWS }], capacity);
  }

  #ghostOf(faces: readonly Face[], capacity: number): Batch {
    const { ghost: cream, ghostDepth: depth } = this.#materials;
    return new Batch(this.#scene, toGeometry(faces), [{ material: depth, order: GHOST_DEPTH }, { material: cream, order: GHOSTS }], capacity);
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.#size = { width: Math.max(1, width), height: Math.max(1, height) };
    // Beyond 2 the eye gains little and a phone pays for every pixel.
    this.#renderer.setPixelRatio(Math.min(2, pixelRatio));
    this.#renderer.setSize(this.#size.width, this.#size.height, false);
    if (!this.#moved) this.#view = { ...startView(this.#size), yaw: this.#view.yaw };
  }

  pan(dx: number, dy: number): void {
    this.#moved = true;
    this.#view = pan(this.#view, dx, dy);
  }

  zoom(factor: number, x: number, y: number): void {
    this.#moved = true;
    this.#view = zoom(this.#view, this.#size, factor, x, y);
  }

  /** Zooms about the middle of the screen, for buttons. */
  zoomMiddle(factor: number): void { this.zoom(factor, this.#size.width / 2, this.#size.height / 2); }

  /** Keeps the keyboard's cell on screen. */
  reveal(id: TileId, covered: Covered): void {
    if (!this.#world) return;
    this.#moved = true;
    this.#view = reveal(this.#view, this.#size, centerOf(tileOf(this.#world, id)), covered);
  }

  /** Turns the map by steps of 60 degrees. */
  turn(steps: number): void { this.#turns += steps; }

  screenOf(point: Point): { readonly x: number; readonly y: number } { return toScreen(this.#view, this.#size, point); }

  /** The cell under a point on screen, or null for open sea. A building or tree counts as its cell. */
  pick(x: number, y: number): TileId | null {
    this.#placeCamera();
    this.#raycaster.setFromCamera(new Vector2((x / this.#size.width) * 2 - 1, 1 - (y / this.#size.height) * 2), this.#camera);
    const tileAt = new Map<Object3D, (hit: Intersection) => TileId | null>();
    tileAt.set(this.#land.mesh, (hit) => this.#land.tileAt(hit.faceIndex ?? -1));
    for (const batch of [...this.#buildings.values(), ...this.#planned.values(), this.#trees, this.#boulders]) {
      if (batch.solid?.visible) tileAt.set(batch.solid, (hit) => batch.tileAt(hit.instanceId ?? -1));
    }
    const [hit] = this.#raycaster.intersectObjects([...tileAt.keys()], false);
    return hit ? tileAt.get(hit.object)?.(hit) ?? null : null;
  }

  /** Outlines some cells. */
  select(tiles: readonly TileId[]): void {
    const world = this.#world;
    this.#outline.set(world ? tiles.flatMap((id) => this.#outlineOf(tileOf(world, id))) : []);
  }

  /**
   * Phase 7 Task 9 (GDD "Overlays follow panels"): a disc on each cell shaded from cream to ink by its level, so the
   * terrain still shows round it and lightness, not hue, carries the reading; or an inner ring, which the selection's
   * outer ring cannot be mistaken for. The panel beside it says the same in words.
   */
  setOverlay(overlay: Overlay | null): void {
    const world = this.#world;
    if (!world || !overlay) { this.#overlay.set([]); return; }
    this.#overlay.set(overlay.cells.flatMap(({ tileId, level }) => {
      const at = tileOf(world, tileId);
      const { x, z } = centerOf(at);
      const y = groundOf(at);
      if (overlay.kind === 'ring') {
        const band = (inner: number, outer: number, lift: number, color: string): Face[] => {
          const [from, to] = [hexagon(x, y + lift, z, inner), hexagon(x, y + lift, z, outer)];
          return to.map((p, i) => ground([p, to[(i + 1) % 6] ?? p, from[(i + 1) % 6] ?? p, from[i] ?? p], color));
        };
        return [...band(0.56, 0.72, 0.016, palette.ink), ...band(0.6, 0.68, 0.02, palette.cream)];
      }
      return [ground(hexagon(x, y + 0.016, z, 0.55), mix(palette.cream, palette.ink, 0.1 + (0.8 * Math.min(1000, Math.max(0, level))) / 1000))];
    }));
  }

  #outlineOf(at: Tile): Face[] {
    const { x, z } = centerOf(at);
    const band = (inner: number, outer: number, lift: number, color: string): Face[] => {
      const [from, to] = [hexagon(x, groundOf(at) + lift, z, inner), hexagon(x, groundOf(at) + lift, z, outer)];
      return to.map((p, i) => ground([p, to[(i + 1) % 6] ?? p, from[(i + 1) % 6] ?? p, from[i] ?? p], color));
    };
    return [...band(0.86, 0.99, 0.014, palette.ink), ...band(0.89, 0.96, 0.018, palette.cream)];
  }

  /** Takes a new copy of the world and rebuilds only what looks different. This can run 80 times a second at 20x. */
  setWorld(world: World): void {
    const island = world.map !== this.#world?.map;
    this.#world = world;
    const dry = isDrySeason(world);
    const land = `${dry}`;
    if (island || land !== this.#drawn.land) {
      const sea = ground([[-SEA_HALF, 0, -SEA_HALF], [SEA_HALF, 0, -SEA_HALF], [SEA_HALF, 0, SEA_HALF], [-SEA_HALF, 0, SEA_HALF]], palette.sea);
      this.#land.set([...landFaces(world.map, dry), sea]);
    }
    const pieces = JSON.stringify([
      dry, world.topologyVersion, world.buildings.map((b) => [b.type, b.tileId, b.assignedIds.length]), world.queue.map((p) => [p.id, p.state]),
      sickHomes(world), world.campaign?.ruins.map((r) => r.tileId) ?? [],
    ]);
    if (island || pieces !== this.#drawn.pieces) this.#placePieces(world, dry);
    const cues = stateCues(world);
    const shown = JSON.stringify([cues.tools.map((p) => p.tile), cues.sacks.length, cues.crates.length, cues.smoke.map((p) => p.tile)]);
    if (island || pieces !== this.#drawn.pieces || shown !== this.#drawn.cues) {
      this.#tools.set(cues.tools);
      this.#sacks.set(cues.sacks);
      this.#crates.set(cues.crates);
      this.#smokeRest = cues.smoke;
    }
    if (island) this.#rippleSites = rippleSites(world);
    // Who is out changes with jobs, courses, illness, births and the crew's work, so the walks are compared whole.
    const walks = routesIn(world);
    const routes = JSON.stringify([world.topologyVersion, walks.map((w) => w.key)]);
    if (island || routes !== this.#drawn.routes) this.#walkers.setRoutes(walks);
    this.#drawn = { land, pieces, routes, cues: shown };
  }

  #placePieces(world: World, dry: boolean): void {
    const sites = new Map<string, Placement[]>();
    const add = (piece: string, at: Placement): void => { sites.set(piece, [...(sites.get(piece) ?? []), at]); };
    const ill = new Set(sickHomes(world));
    for (const { type, tileId, assignedIds: { length: workers } } of world.buildings) {
      const tile = tileOf(world, tileId);
      if (ill.has(tileId)) add('cloth', standing(tile, askew(tile)));
      if (type === 'farm') {
        const at = standing(tile);
        add(dry ? 'farmDry' : 'farm', at);
        // One row for each worker, so a short-handed farm shows bare soil (GDD section 06).
        for (let row = 0; row < Math.min(workers, CROP_ROWS); row += 1) add(dry ? 'cropDry' : 'crop', { ...at, z: at.z + cropRowAt(row) });
      } else if (type === 'dock') {
        const at = standing(tile, seaward(tile));
        add('dock', at);
        add('boat', { ...at, y: 0 });
      } else add(type, standing(tile, type === 'hall' ? 0 : askew(tile)));
    }
    // Phase 9 Task 3: an earlier settlement's ruins, all alike.
    for (const { tileId } of world.campaign?.ruins ?? []) { const tile = tileOf(world, tileId); add('ruin', standing(tile, askew(tile))); }
    for (const { endpoints } of world.edges) if (crossesRiver(world, endpoints)) add('bridge', bridgeAt(world, endpoints));
    for (const [piece, batch] of this.#buildings) if (!sites.has(piece)) batch.set([]);
    for (const [piece, at] of sites) this.#batchOf(piece).set(at);

    const plans = new Map<BuildingType | 'bridge', Placement[]>();
    const started: Placement[] = [];
    for (const { type, tileId, state } of plannedBuildings(world.queue)) {
      const tile = tileOf(world, tileId);
      const at = standing(tile, type === 'dock' ? seaward(tile) : type === 'farm' ? 0 : askew(tile));
      plans.set(type, [...(plans.get(type) ?? []), at]);
      if (state === 'active') started.push(at);
    }
    const edges = plannedEdges(world.queue);
    for (const { type, edge } of edges) if (type === 'bridge') plans.set('bridge', [...(plans.get('bridge') ?? []), bridgeAt(world, edge)]);
    for (const [type, batch] of this.#planned) if (!plans.has(type)) batch.set([]);
    for (const [type, at] of plans) this.#ghostBatchOf(type).set(at);

    this.#posts.set(started);
    this.#paths.set(pathFaces(world, world.edges.map((e) => e.endpoints), palette.path));
    this.#plannedPaths.set(pathFaces(world, edges.map((p) => p.edge), palette.cream));
    this.#placeTrees(world);
    this.#boulders.set(boulderSites(world));
    const cues = fishCues(world);
    this.#fishShadows.set(cues.shadows);
    this.#gulls.set(cues.gulls);
  }

  /** Trees make way for what is being previewed, as they would if it were built. */
  #placeTrees(world: World): void {
    const site = this.#preview?.allowed ? this.#preview.site : null;
    this.#trees.set(trees(world).filter((t) => !site || !('tile' in site) || t.tile !== site.tile));
  }

  /** Shows planned work in cream, or a red hatched cell where it cannot go. */
  setPreview(preview: Preview | null): void {
    const world = this.#world;
    if (!world) return;
    this.#preview = preview;
    for (const batch of this.#previewPieces.values()) batch.set([]);
    this.#previewPath.set([]);
    this.#previewGround.set([]);
    this.#placeTrees(world);
    if (!preview) return;
    const { site, allowed } = preview;
    if (!allowed) {
      this.#previewGround.set(hatching(tileOf(world, 'tile' in site ? site.tile : site.edge[1])));
      return;
    }
    const show = (type: BuildingType | 'bridge', at: Placement): void => {
      let batch = this.#previewPieces.get(type);
      if (!batch) {
        batch = this.#ghostOf(type === 'bridge' ? bridge() : models[type](), 1);
        this.#previewPieces.set(type, batch);
      }
      batch.set([at]);
    };
    if ('tile' in site) {
      const tile = tileOf(world, site.tile);
      show(site.type, standing(tile, site.type === 'dock' ? seaward(tile) : site.type === 'farm' ? 0 : askew(tile)));
      return;
    }
    this.#previewPath.set(pathFaces(world, [site.edge], palette.cream));
    if (crossesRiver(world, site.edge)) show('bridge', bridgeAt(world, site.edge));
  }

  #batchOf(piece: string): Batch {
    const known = this.#buildings.get(piece);
    if (known) return known;
    const special: Readonly<Record<string, () => Face[]>> = {
      farmDry: () => farmBed(true), crop: () => cropRow(false), cropDry: () => cropRow(true), boat, bridge, cloth, ruin,
    };
    const make = special[piece] ?? models[piece as BuildingType];
    const most = piece.startsWith('crop') ? CELLS * CROP_ROWS : piece === 'bridge' ? CELLS * 3 : CELLS;
    const batch = this.#piece(make(), most);
    this.#buildings.set(piece, batch);
    return batch;
  }

  #ghostBatchOf(type: BuildingType | 'bridge'): Batch {
    const known = this.#planned.get(type);
    if (known) return known;
    const batch = this.#ghostOf(type === 'bridge' ? bridge() : models[type](), type === 'bridge' ? CELLS * 3 : CELLS);
    this.#planned.set(type, batch);
    return batch;
  }

  #placeCamera(): void {
    const { x, z, scale, yaw } = this.#view;
    const { width, height } = this.#size;
    this.#camera.left = -width / 2 / scale;
    this.#camera.right = width / 2 / scale;
    this.#camera.top = height / 2 / scale;
    this.#camera.bottom = -height / 2 / scale;
    this.#camera.near = 1;
    this.#camera.far = CAMERA_DISTANCE * 2;
    this.#camera.position.set(
      x + Math.sin(yaw) * TILT * CAMERA_DISTANCE, GROUND_LEVEL + TILT * CAMERA_DISTANCE, z + Math.cos(yaw) * TILT * CAMERA_DISTANCE,
    );
    this.#camera.lookAt(x, GROUND_LEVEL, z);
    this.#camera.updateProjectionMatrix();
    this.#camera.updateMatrixWorld();
  }

  /** Draws one frame. `now` is display time in milliseconds. */
  render(now: number): void {
    const seconds = Math.min(LONGEST_STEP, Math.max(0, (now - (this.#last ?? now)) / 1000));
    this.#last = now;
    const gap = turnAngle(this.#turns) - this.#view.yaw;
    const settled = this.reducedMotion || Math.abs(gap) < 0.001;
    this.#view = { ...this.#view, yaw: settled ? turnAngle(this.#turns) : this.#view.yaw + gap * (1 - Math.exp(-seconds / TURN_SECONDS)) };
    turnSun(this.#view.yaw);
    this.#placeCamera();

    // 1.2 Task 8: smoke and ripples move in display time, as the figures do, and rest under reduced motion.
    const smoking = smokeAt(this.#smokeRest, now / 1000, this.reducedMotion);
    const rippling = ripplesAt(this.#rippleSites, now / 1000, this.reducedMotion);
    this.#smoke.set(smoking);
    this.#ripples.set(rippling);
    this.#ambient = [...smoking, ...rippling];
    if (!this.paused) this.#walkers.step(seconds);
    const out = this.#walkers.figures(this.reducedMotion);
    this.#figures.forEach((batch, look) => {
      batch.set(out.filter((f) => f.look % this.#figures.length === look).map((f) => ({ x: f.x, y: f.y, z: f.z, turn: 0 })));
    });
    this.#renderer.render(this.#scene, this.#camera);
  }

  dispose(): void {
    for (const batch of [...this.#buildings.values(), ...this.#planned.values(), ...this.#previewPieces.values(), this.#trees, this.#boulders, this.#posts, this.#tools, this.#sacks, this.#crates, this.#smoke, this.#ripples, ...this.#figures]) batch.dispose();
    for (const sheet of [this.#land, this.#paths, this.#plannedPaths, this.#outline, this.#overlay, this.#previewGround, this.#previewPath]) sheet.set([]);
    for (const material of Object.values(this.#materials)) material.dispose();
    this.#renderer.dispose();
  }
}
