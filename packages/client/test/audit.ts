import { expect } from 'vitest';

// The checks the accessibility audit runs on whatever is on screen (Phase 6 Task 11, decision 8). The game holds itself
// to more than WCAG 2.2 AA asks: 7:1 text contrast (AA: 4.5:1) and 44-pixel controls (AA: 24).

type Color = readonly [number, number, number, number];
const colorOf = (css: string): Color => {
  const [r = 0, g = 0, b = 0, a = 1] = (css.match(/[\d.]+/g) ?? []).map(Number);
  return [r, g, b, a];
};
const light = ([r, g, b]: Color): number => {
  const part = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b);
};
/** WCAG 1.4.3: the text's colour against the first opaque background behind it. */
export function contrastOf(element: Element): number {
  let behind: Element | null = element;
  while (behind && colorOf(getComputedStyle(behind).backgroundColor)[3] < 1) behind = behind.parentElement;
  const [a, b] = [light(colorOf(getComputedStyle(element).color)), behind ? light(colorOf(getComputedStyle(behind).backgroundColor)) : 1];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** WCAG 4.1.2 and 1.1.1: what a screen reader would announce for a control or image. */
export function nameOf(element: Element): string {
  const labelled = element.getAttribute('aria-label');
  if (labelled) return labelled.trim();
  if (element instanceof HTMLInputElement) return (element.labels?.[0]?.textContent ?? '').trim();
  return (element.textContent ?? '').trim();
}

/** The first opaque background behind an element, white if none. */
const behindOf = (element: Element): Color => {
  let behind: Element | null = element.parentElement;
  while (behind && colorOf(getComputedStyle(behind).backgroundColor)[3] < 1) behind = behind.parentElement;
  return behind ? colorOf(getComputedStyle(behind).backgroundColor) : [255, 255, 255, 1];
};
const ratio = (a: Color, b: Color): number => {
  const [x, y] = [light(a), light(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/**
 * Phase 9 Task 5: what sets a control apart from what is behind it, as its best contrast: its own background, its
 * border, or an inset ring (WCAG 1.4.11 asks 3:1; high contrast asks 7:1).
 */
export function outlineOf(control: Element): number {
  const style = getComputedStyle(control);
  const behind = behindOf(control);
  const edges: Color[] = [];
  const fill = colorOf(style.backgroundColor);
  if (fill[3] === 1) edges.push(fill);
  if (parseFloat(style.borderTopWidth) >= 1 && style.borderTopStyle !== 'none') edges.push(colorOf(style.borderTopColor));
  const ring = /^(rgba?\([^)]*\))/.exec(style.boxShadow);
  if (ring?.[1] && style.boxShadow.includes('inset')) edges.push(colorOf(ring[1]));
  return Math.max(0, ...edges.map((edge) => ratio(edge, behind)));
}

/**
 * Runs every check on the page as it now stands; `where` names the state in a failure. `highContrast` also asks every
 * button and field to stand out at 7:1 (native checkboxes, radio buttons and sliders draw their own edges).
 */
export function audit(page: HTMLElement, where: string, { highContrast = false } = {}): void {
  for (const element of page.querySelectorAll('*')) {
    const speaks = [...element.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
    // Controls that cannot be used, and text only a screen reader hears, are exempt from contrast targets (WCAG 1.4.3).
    if (speaks && !element.closest('button:disabled') && !element.closest('.spoken')) {
      expect(contrastOf(element), `${where}, contrast: ${element.textContent}`).toBeGreaterThanOrEqual(7);
    }
  }
  for (const control of page.querySelectorAll('button, [role="option"], input, select, textarea')) {
    // Phase 9 Task 6: a control not drawn at all (display: none), such as a narrow screen's hidden readings, is no target.
    if (control.getClientRects().length === 0) continue;
    const { width, height } = control.getBoundingClientRect();
    // WCAG 2.5.8; the file field's own button is measured as the field.
    expect(Math.min(width, height), `${where}, target: ${nameOf(control)}`).toBeGreaterThanOrEqual(44);
    expect(nameOf(control), `${where}, name of a ${control.tagName.toLowerCase()}`).not.toBe('');
  }
  if (highContrast) {
    for (const control of page.querySelectorAll('button:not(:disabled), input:not([type="checkbox"], [type="radio"], [type="range"])')) {
      expect(outlineOf(control), `${where}, outline: ${nameOf(control)}`).toBeGreaterThanOrEqual(7);
    }
  }
  for (const image of page.querySelectorAll('svg[role="img"], img')) {
    expect(nameOf(image) || image.getAttribute('alt'), `${where}, image name`).toBeTruthy();
  }
}
