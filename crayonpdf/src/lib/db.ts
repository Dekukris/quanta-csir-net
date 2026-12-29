import Dexie, { type EntityTable } from 'dexie';
import type { JobMeta } from './history';
import type { JobMap, JobKind, JobResult } from './types';

/** Kept apart from the job list, so listing history never loads the files themselves. */
export interface JobFiles {
  id: string;
  /** The input, until the job succeeds. Needed to pick the job up again after a refresh or crash. */
  payload?: JobMap[JobKind];
  result?: JobResult;
}

export const db = new Dexie('crayonpdf') as Dexie & {
  jobs: EntityTable<JobMeta, 'id'>;
  files: EntityTable<JobFiles, 'id'>;
};
db.version(1).stores({ jobs: 'id, createdAt', files: 'id' });
