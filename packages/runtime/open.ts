import type { LabRequest, LabResponse } from './lab-protocol.ts';
import { SimLink } from './link.ts';
import type { Response } from './protocol.ts';

/**
 * Starts the simulation in its own worker. `onPacket` runs after the link has taken each packet in.
 * `database` names where saves are kept. The worker reads it from its own name.
 */
export function openSimulation(onPacket: (response: Response) => void, database = 'civilarium'): SimLink {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: database });
  // Each link has a worker to itself, so the name only has to differ from an empty one.
  const sessionId = 'island';
  const link = new SimLink((request) => { worker.postMessage(request); }, sessionId, () => { worker.terminate(); });
  const take = (response: Response): void => {
    link.receive(response);
    onPacket(response);
  };
  worker.onmessage = (event: MessageEvent<Response>) => { take(event.data); };
  // A worker that fails to load cannot report it itself.
  worker.onerror = (event) => {
    take({ type: 'Fault', sessionId, revision: 0, message: event.message || 'the simulation worker failed to start', fatal: true });
  };
  return link;
}

/** Phase 7 Task 3 (decision 4): the lab worker, reading saves from the same database as the game. */
export interface LabLink {
  readonly send: (request: LabRequest) => void;
  readonly close: () => void;
}

export function openLab(onPacket: (response: LabResponse) => void, database = 'civilarium'): LabLink {
  const worker = new Worker(new URL('./lab-worker.ts', import.meta.url), { type: 'module', name: database });
  worker.onmessage = (event: MessageEvent<LabResponse>) => { onPacket(event.data); };
  worker.onerror = (event) => { onPacket({ type: 'Fault', jobId: -1, message: event.message || 'the lab worker failed to start' }); };
  return { send: (request) => { worker.postMessage(request); }, close: () => { worker.terminate(); } };
}
