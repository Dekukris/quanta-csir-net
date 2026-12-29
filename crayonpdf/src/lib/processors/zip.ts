import JSZip from 'jszip';
import type { JobMap, JobResult, OnProgress } from '../types';

export async function zipFiles({ files, name }: JobMap['zip'], onProgress: OnProgress): Promise<JobResult> {
  const zip = new JSZip();
  for (const file of files) {
    // Two inputs can share a name. A ZIP would silently keep only the last one.
    let entry = file.name;
    for (let i = 2; zip.file(entry); i++) entry = file.name.replace(/(\.[^.]*)?$/, ` (${i})$1`);
    zip.file(entry, file.blob.arrayBuffer());
  }
  // PDFs and JPGs are already compressed. Storing them as-is is far quicker and just as small.
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', streamFiles: true }, ({ percent }) =>
    onProgress(percent / 100, 'Making ZIP'),
  );
  return { outputs: [{ name, blob }], notes: [] };
}
