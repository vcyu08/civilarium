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

/** Runs every check on the page as it now stands; `where` names the state in a failure. */
export function audit(page: HTMLElement, where: string): void {
  for (const element of page.querySelectorAll('*')) {
    const speaks = [...element.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
    // Controls that cannot be used, and text only a screen reader hears, are exempt from contrast targets (WCAG 1.4.3).
    if (speaks && !element.closest('button:disabled') && !element.closest('.spoken')) {
      expect(contrastOf(element), `${where}, contrast: ${element.textContent}`).toBeGreaterThanOrEqual(7);
    }
  }
  for (const control of page.querySelectorAll('button, [role="option"], input, select, textarea')) {
    const { width, height } = control.getBoundingClientRect();
    // WCAG 2.5.8; the file field's own button is measured as the field.
    expect(Math.min(width, height), `${where}, target: ${nameOf(control)}`).toBeGreaterThanOrEqual(44);
    expect(nameOf(control), `${where}, name of a ${control.tagName.toLowerCase()}`).not.toBe('');
  }
  for (const image of page.querySelectorAll('svg[role="img"], img')) {
    expect(nameOf(image) || image.getAttribute('alt'), `${where}, image name`).toBeTruthy();
  }
}
