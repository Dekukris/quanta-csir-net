export type Matrix = [number, number, number, number, number, number];
/** Do `b` first, then `a`. */
export const times = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];
export const START: Matrix = [1, 0, 0, 1, 0, 0];

/** What pdf.js calls its instructions, and a page's list of them. */
export type Ops = Record<string, number>;
export interface Steps { fnArray: number[]; argsArray: unknown[] }
