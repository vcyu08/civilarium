import { expect, test } from 'vitest';
import type { ProjectView } from '@civilarium/runtime/messages';
import { cheapestOpen } from '../research-panel.tsx';

// 1.2 Task 1: the research panel marks the cheapest discovery that can be studied now.
const view = (project: ProjectView['project'], status: ProjectView['status'], remaining: number): ProjectView => ({
  project, era: 'dawn', cost: remaining, points: 0, chosen: false, status, first: [], remaining, days: null,
});

test('the cheapest open project is marked; ties go to the first in content order', () => {
  expect(cheapestOpen([view('tools', 'open', 300), view('pottery', 'open', 200), view('nets', 'open', 200)])).toBe('pottery');
});

test('discovered, locked and prerequisite-bound projects are never marked, and none open means none marked', () => {
  expect(cheapestOpen([view('tools', 'discovered', 0), view('writing', 'era-locked', 10), view('roads', 'needs-prerequisite', 20), view('nets', 'open', 500)])).toBe('nets');
  expect(cheapestOpen([view('tools', 'discovered', 0), view('writing', 'era-locked', 10)])).toBeNull();
});
