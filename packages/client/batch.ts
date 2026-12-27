import type { TileId } from '@civilarium/contracts';
import { InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import type { BufferGeometry, Material, Object3D } from 'three';
import type { Placement } from './scenery.ts';

const UP = new Vector3(0, 1, 0);
const matrix = new Matrix4();
const spot = new Vector3();
const turn = new Quaternion();
const size = new Vector3();

/** Every copy of one piece. Each pass over them, such as the shadow, is one draw call however many there are. */
export class Batch {
  readonly #passes: readonly InstancedMesh[];
  readonly #capacity: number;
  #tiles: (TileId | null)[] = [];

  /** Passes run in the order given by their render orders. All share one set of positions. */
  constructor(scene: Object3D, geometry: BufferGeometry, passes: readonly { readonly material: Material; readonly order: number }[], capacity: number) {
    this.#capacity = capacity;
    this.#passes = passes.map(({ material, order }) => {
      const mesh = new InstancedMesh(geometry, material, capacity);
      mesh.renderOrder = order;
      mesh.count = 0;
      mesh.visible = false;
      // The whole island fits in view most of the time, so testing pieces against the view gains nothing.
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    });
    const [first, ...rest] = this.#passes;
    if (first) for (const mesh of rest) mesh.instanceMatrix = first.instanceMatrix;
  }

  /** The pass that taps are tested against. */
  get solid(): InstancedMesh | undefined { return this.#passes[0]; }

  tileAt(instance: number): TileId | null { return this.#tiles[instance] ?? null; }

  set(placements: readonly Placement[]): void {
    if (placements.length > this.#capacity) throw new Error(`no room for ${placements.length} pieces`);
    const [first] = this.#passes;
    if (!first) return;
    placements.forEach((p, i) => {
      // Three.js turns the other way round: from +x toward -z.
      turn.setFromAxisAngle(UP, -p.turn);
      matrix.compose(spot.set(p.x, p.y, p.z), turn, size.setScalar(p.size ?? 1));
      first.setMatrixAt(i, matrix);
    });
    first.instanceMatrix.needsUpdate = true;
    // A see-through piece's geometry carries a fade for each copy (materials.ts, haze).
    const fade = first.geometry.getAttribute('fade');
    if (fade instanceof InstancedBufferAttribute) {
      placements.forEach((p, i) => { fade.setX(i, p.fade ?? 1); });
      fade.needsUpdate = true;
    }
    this.#tiles = placements.map((p) => p.tile ?? null);
    for (const mesh of this.#passes) {
      mesh.count = placements.length;
      mesh.visible = placements.length > 0;
    }
    // Kept by Three.js for testing taps, and wrong once anything moves.
    first.boundingSphere = null;
  }

  dispose(): void {
    for (const mesh of this.#passes) {
      mesh.removeFromParent();
      mesh.dispose();
    }
    this.#passes[0]?.geometry.dispose();
  }
}
