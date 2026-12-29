export interface OutputFile {
  name: string;
  blob: Blob;
}

export interface JobResult {
  outputs: OutputFile[];
  /** Things the user should know about the result, in plain language. */
  notes: string[];
}

/** `done` runs from 0 to 1. */
export type OnProgress = (done: number, label: string) => void;

export type SplitMode =
  | { kind: 'ranges'; ranges: string; combine: boolean }
  | { kind: 'every'; size: number }
  | { kind: 'each' };

export type PageSize = 'match' | 'a4' | 'letter';
export type Orientation = 'auto' | 'portrait' | 'landscape';
export type Margin = 'none' | 'small' | 'large';
export type Dpi = 72 | 150 | 300;

export interface ImagesToPdfOptions {
  pageSize: PageSize;
  orientation: Orientation;
  margin: Margin;
  /** null keeps the original image data untouched. */
  recompress: { dpi: Dpi; quality: number } | null;
}

export interface PdfToImagesOptions {
  dpi: Dpi;
  /** 1-100 */
  quality: number;
  /** Empty means every page. */
  pages: string;
}

export interface JobMap {
  merge: { items: { file: File; skip: number[] }[] };
  split: { file: File; mode: SplitMode };
  imagesToPdf: { files: File[]; options: ImagesToPdfOptions };
  pdfToImages: { file: File; options: PdfToImagesOptions };
  zip: { files: OutputFile[]; name: string };
}
export type JobKind = keyof JobMap;
