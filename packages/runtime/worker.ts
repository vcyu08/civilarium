import { IndexedDbShelf } from './indexed-db.ts';
import { Session } from './session.ts';

/** About one pump per display frame. The pacer works from real time, so a late timer loses nothing. */
const PUMP_MS = 16;

const session = new Session((response) => { self.postMessage(response); }, new IndexedDbShelf(self.name));
self.onmessage = (event: MessageEvent<unknown>) => { session.receive(event.data, performance.now()); };
setInterval(() => { session.pump(performance.now()); }, PUMP_MS);
