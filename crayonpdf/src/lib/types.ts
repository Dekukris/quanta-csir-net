import type { EditPage } from './edit';

export interface OutputFile {
  name: string;
  blob: Blob;
}

export interface JobResult {
  outputs: OutputFile[];
  /** Things the user should know about the result, in plain language. */
  notes: string[];
  /** Total size of the input, when the point of the job was to make it smaller. */
  before?: number;
}

/** `done` runs from 0 to 1. */
export type OnProgress = (done: number, label: string) => void;

/** Low is the smallest file. Original means pictures are not touched. */
export type Quality = 'low' | 'medium' | 'high' | 'original';

export type CompressMode = { kind: 'preset'; quality: Exclude<Quality, 'original'> } | { kind: 'target'; bytes: number };

export type ImageFormat = 'keep' | 'jpeg' | 'png' | 'webp';
export type ResizeMode =
  | { kind: 'dimensions'; width: number | null; height: number | null; stretch: boolean }
  | { kind: 'percent'; percent: number }
  | { kind: 'target'; bytes: number };
export interface ResizeOptions {
  mode: ResizeMode;
  format: ImageFormat;
  quality: Quality;
}

/** Corners as fractions of the image (0-1): top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Point, Point, Point, Point];
export interface Point {
  x: number;
  y: number;
}
/** `doc` looks like it came out of an office scanner: white paper, dark ink, colours kept. */
export type ScanFilter = 'original' | 'doc' | 'gray' | 'bw';
export interface ScanOptions {
  quality: Quality;
  output: 'pdf' | 'jpg';
}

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

export type OfficeFormat = 'docx' | 'pptx';

export interface JobMap {
  merge: { items: { file: File; skip: number[] }[]; quality?: Quality };
  split: { file: File; mode: SplitMode; quality?: Quality };
  compress: { file: File; mode: CompressMode };
  resize: { files: File[]; options: ResizeOptions };
  scan: { pages: { file: File; quad: Quad; filter: ScanFilter }[]; options: ScanOptions };
  imagesToPdf: { files: File[]; options: ImagesToPdfOptions };
  pdfToImages: { file: File; options: PdfToImagesOptions };
  officeToPdf: { file: File; quality: Quality };
  pdfToOffice: { file: File; format: OfficeFormat };
  /** The password is missing after a refresh, because it's never saved. */
  unlock: { file: File; password?: string };
  protect: { file: File; password?: string };
  edit: { file: File; pages: EditPage[]; quality: Quality };
  zip: { files: OutputFile[]; name: string };
}
export type JobKind = keyof JobMap;
/** Jobs that go to the conversion server, if the app was built with one. */
export type ServerKind = 'officeToPdf' | 'pdfToOffice' | 'unlock';
