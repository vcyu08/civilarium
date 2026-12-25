/**
 * The colors of docs/Civilarium_Style_Sheet.html. A color keeps its meaning: orange roofs are only homes. 1.2 Task 6: dry
 * hills are darker than the style sheet's #c4b579, so they are told apart from dry grass by lightness (map-legend.test.ts).
 */
export const palette = {
  grass: '#8fb35a', fertile: '#78a043', grassDry: '#bdb468', hills: '#abae6b', hillsDry: '#a8915e', forest: '#5f8b4c',
  tree: '#2f6148', trunk: '#6f4d37', rock: '#a2a5a3', boulder: '#7e8487', earth: '#a27c56',
  sea: '#3e8fb5', fishShadow: '#2c6f91', gull: '#f4f1e8', gullWing: '#9aa3a8', shelf: '#63a9c8', river: '#58accc', path: '#dcc392', timber: '#9c6b43', timberDark: '#75503a',
  wall: '#f3e6cb', homeRoof: '#d4633d', hallRoof: '#6d7478', stone: '#b4b6b2',
  crop: '#e8b93f', cropDry: '#ead9a6', soil: '#a8743c', soilDry: '#c9a878', crack: '#8f6c45',
  cream: '#fff6df', refuse: '#b3362b', ink: '#22303a', smoke: '#eceae4', sack: '#d8c08a',
  skinA: '#8a5a3c', skinB: '#e0b08a', skinC: '#c08560', tunicA: '#f0ead8', tunicB: '#7b4a68', tunicC: '#4d5b3c',
} as const;

export type Rgb = readonly [number, number, number];

/** Screen color values from 0 to 1. Shading multiplies these directly, as the style sheet does. */
export const rgb = (hex: string): Rgb => {
  const part = (at: number): number => parseInt(hex.slice(at, at + 2), 16) / 255;
  return [part(1), part(3), part(5)];
};

export const mix = (a: string, b: string, share: number): string => {
  const [from, to] = [rgb(a), rgb(b)];
  return `#${from.map((v, i) => Math.round((v + ((to[i] ?? v) - v) * share) * 255).toString(16).padStart(2, '0')).join('')}`;
};
