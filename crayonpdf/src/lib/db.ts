import Dexie, { type EntityTable, type Table } from 'dexie';
import type { SavedDoc } from './desk';
import type { EditPage, Shape } from './edit';
import type { JobMeta } from './history';
import type { JobMap, JobKind, JobResult } from './types';

/** Kept apart from the job list, so listing history never loads the files themselves. */
export interface JobFiles {
  id: string;
  /** The input, until the job succeeds. Needed to pick the job up again after a refresh or crash. */
  payload?: JobMap[JobKind];
  result?: JobResult;
}

/** Kept only when asked to. */
export interface SavedSignature {
  id: string;
  shape: Extract<Shape, { kind: 'ink' | 'image' }>;
  ratio: number;
  savedAt: number;
}

export const db = new Dexie('crayonpdf') as Dexie & {
  jobs: EntityTable<JobMeta, 'id'>;
  files: EntityTable<JobFiles, 'id'>;
  drafts: Table<DraftPart, DraftPart['id']>;
  desk: EntityTable<SavedDoc, 'id'>;
  signatures: EntityTable<SavedSignature, 'id'>;
};
/** Edits in progress. Each file is saved once, and what's been done to it after every change. */
export type DraftPart = { id: string; key: string; file: File; savedAt: number } | { id: string; key: string; pages: EditPage[]; savedAt: number };

db.version(1).stores({ jobs: 'id, createdAt', files: 'id' });
db.version(2).stores({ drafts: 'id' });
db.version(3).stores({ desk: 'id', signatures: 'id', drafts: 'id, key' });
