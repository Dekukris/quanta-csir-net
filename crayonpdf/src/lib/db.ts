import Dexie, { type EntityTable, type Table } from 'dexie';
import type { EditPage } from './edit';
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
  drafts: Table<DraftPart, DraftPart['id']>;
};
/** The edit in progress. The file is saved once, and what's been done to it after every change. */
export type DraftPart = { id: 'file'; key: string; file: File; savedAt: number } | { id: 'pages'; key: string; pages: EditPage[]; savedAt: number };

db.version(1).stores({ jobs: 'id, createdAt', files: 'id' });
db.version(2).stores({ drafts: 'id' });
