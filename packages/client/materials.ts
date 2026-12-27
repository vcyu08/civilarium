import { DoubleSide, EqualStencilFunc, IncrementStencilOp, KeepStencilOp, LessEqualDepth, ShaderMaterial, Vector3 } from 'three';
import { palette, rgb } from './palette.ts';

/** The style sheet's light: 62% from everywhere, 38% from a sun 65 degrees high at the viewer's upper left. */
const SUN_HEIGHT = (65 * Math.PI) / 180;
const SUN_VIEW = { x: -0.8 * Math.cos(SUN_HEIGHT), y: Math.sin(SUN_HEIGHT), z: 0.6 * Math.cos(SUN_HEIGHT) } as const;
/** A shadow's length for each unit of height. */
const SHADOW_LENGTH = 1 / Math.tan(SUN_HEIGHT);

/** Shared by every material, so turning the view turns all the light at once. */
const sun = { value: new Vector3() };
const away = { value: new Vector3() };

export function turnSun(yaw: number): void {
  const { x, y, z } = SUN_VIEW;
  sun.value.set(x * Math.cos(yaw) + z * Math.sin(yaw), y, z * Math.cos(yaw) - x * Math.sin(yaw));
  const level = Math.hypot(sun.value.x, sun.value.z);
  away.value.set((-sun.value.x / level) * SHADOW_LENGTH, 0, (-sun.value.z / level) * SHADOW_LENGTH);
}
turnSun(0);

const place = /* glsl */ `
  mat4 world = modelMatrix;
  #ifdef USE_INSTANCING
    world = modelMatrix * instanceMatrix;
  #endif
  vec4 at = world * vec4(position, 1.0);`;

const litVertex = /* glsl */ `
  uniform vec3 sun;
  varying vec3 shade;
  void main() {${place}
    vec3 n = mat3(world) * normal;
    // Ground has no normal and keeps its exact color.
    shade = color * (dot(n, n) < 0.0001 ? 1.0 : 0.62 + 0.38 * max(0.0, dot(normalize(n), sun)));
    gl_Position = projectionMatrix * viewMatrix * at;
  }`;

/** Colors go to the screen as they are. The palette is already in screen values. */
export const solid = (): ShaderMaterial => new ShaderMaterial({
  vertexColors: true,
  uniforms: { sun },
  vertexShader: litVertex,
  fragmentShader: 'varying vec3 shade; void main() { gl_FragColor = vec4(shade, 1.0); }',
});

/** Planned work: cream and see-through. `ghostDepth` goes first, so only the nearest surface shows. */
export const ghost = (): ShaderMaterial => new ShaderMaterial({
  vertexColors: true,
  uniforms: { sun, cream: { value: new Vector3(...rgb(palette.cream)) } },
  vertexShader: litVertex.replace('shade = color', 'shade = cream').replace('uniform vec3 sun;', 'uniform vec3 sun; uniform vec3 cream;'),
  fragmentShader: 'varying vec3 shade; void main() { gl_FragColor = vec4(shade, 0.45); }',
  transparent: true, depthWrite: false, depthFunc: LessEqualDepth,
});

export const ghostDepth = (): ShaderMaterial => new ShaderMaterial({
  vertexShader: `void main() {${place} gl_Position = projectionMatrix * viewMatrix * at; }`,
  fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
  transparent: true, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
});

/**
 * A piece pressed flat onto the ground it stands on, away from the sun. The stencil lets each pixel darken once, so
 * overlapping parts do not add up. This costs one draw call for each kind of piece and needs no shadow map.
 */
export const shadow = (): ShaderMaterial => new ShaderMaterial({
  uniforms: { away, ink: { value: new Vector3(...rgb(palette.ink)) } },
  vertexShader: `
    uniform vec3 away;
    void main() {${place}
      float base = world[3].y;
      at.xyz += away * max(0.0, at.y - base);
      at.y = base + 0.01;
      gl_Position = projectionMatrix * viewMatrix * at;
    }`,
  fragmentShader: 'uniform vec3 ink; void main() { gl_FragColor = vec4(ink, 0.18); }',
  transparent: true, depthWrite: false, side: DoubleSide,
  stencilWrite: true, stencilRef: 0, stencilFunc: EqualStencilFunc,
  stencilFail: KeepStencilOp, stencilZFail: KeepStencilOp, stencilZPass: IncrementStencilOp,
});

/**
 * Item 4 of the Three.js review (threejs-shaders, "Instanced Meshes and Custom Attributes"): smoke, lit like any
 * piece but see-through by its own per-instance fade. It writes no depth, so puffs never cut holes in one another.
 */
export const haze = (): ShaderMaterial => new ShaderMaterial({
  vertexColors: true,
  uniforms: { sun },
  vertexShader: litVertex.replace('varying vec3 shade;', 'varying vec3 shade; attribute float fade; varying float seen;').replace('gl_Position =', 'seen = fade;\n    gl_Position ='),
  fragmentShader: 'varying vec3 shade; varying float seen; void main() { gl_FragColor = vec4(shade, seen); }',
  transparent: true, depthWrite: false,
});
