import { runForecastJob } from './forecast-job.ts';
import { IndexedDbShelf } from './indexed-db.ts';
import type { LabRequest, LabResponse } from './lab-protocol.ts';
import { SaveFile } from './saves.ts';

// Phase 7 Task 3 (decision 4): forecasts run here, beside the game's own worker, so play keeps its speed. This worker
// only reads saves; the database it reads is named by the worker's own name, as the game's is.

const file = new SaveFile(new IndexedDbShelf(self.name));
const canceled = new Set<number>();
const post = (response: LabResponse): void => { self.postMessage(response); };

self.onmessage = (event: MessageEvent<LabRequest>) => {
  const request = event.data;
  if (request.type === 'CancelJob') { canceled.add(request.jobId); return; }
  void runForecastJob(file, request, post, () => canceled.has(request.jobId), () => performance.now())
    .finally(() => { canceled.delete(request.jobId); });
};
