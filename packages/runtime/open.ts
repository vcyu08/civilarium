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
