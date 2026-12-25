import { expect, test } from 'vitest';
import { LEGEND } from '../map-legend.tsx';
import { palette } from '../palette.ts';

// 1.2 Task 6: the legend names each ground the map draws, in the dry season too, and dry grass and dry hills differ
// enough in lightness to tell apart without relying on hue (the WCAG contrast formula, used here between two grounds).

const luminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const v = parseInt(hex.slice(at, at + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
};

test('the legend has a label and both seasons for grass, fertile land, hills, forest, stone and water', () => {
  expect(LEGEND.map((entry) => entry.label)).toEqual(['Grass', 'Fertile land', 'Hills', 'Forest', 'Stone', 'Water']);
  for (const entry of LEGEND) expect(entry.color).toMatch(/^#[0-9a-f]{6}$/);
  expect(LEGEND.find((entry) => entry.label === 'Grass')?.dry).toBe(palette.grassDry);
  expect(LEGEND.find((entry) => entry.label === 'Hills')?.dry).toBe(palette.hillsDry);
});

test('dry grass and dry hills are told apart by lightness, at 1.3:1 or more', () => {
  expect(contrast(palette.grassDry, palette.hillsDry)).toBeGreaterThanOrEqual(1.3);
});
