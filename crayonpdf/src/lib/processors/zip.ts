import JSZip from 'jszip';
import type { JobMap, JobResult, OnProgress } from '../types';

export async function zipFiles({ files, name }: JobMap['zip'], onProgress: OnProgress): Promise<JobResult> {
  const zip = new JSZip();
  for (const file of files) zip.file(file.name, file.blob.arrayBuffer());
  // PDFs and JPGs are already compressed. Storing them as-is is far quicker and just as small.
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', streamFiles: true }, ({ percent }) =>
    onProgress(percent / 100, 'Making ZIP'),
  );
  return { outputs: [{ name, blob }], notes: [] };
}
