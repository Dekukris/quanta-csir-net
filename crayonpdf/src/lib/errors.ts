export type ErrorCode =
  | 'too-large'
  | 'locked'
  | 'unsupported'
  | 'corrupt'
  | 'empty'
  | 'bad-range'
  | 'out-of-memory'
  | 'target'
  | 'unknown';

/** An error whose text is written for the person using the app: what happened, then what to do next. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly hint: string;
  constructor(code: ErrorCode, message: string, hint: string) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.hint = hint;
  }
}

export interface ErrorShape {
  code: ErrorCode;
  message: string;
  hint: string;
}

const label = (name?: string) => (name ? `“${name}”` : 'This file');

export const errors = {
  locked: (name?: string) =>
    new AppError(
      'locked',
      `${label(name)} is password-protected.`,
      'Open it in your PDF reader, save a copy without the password, then add that copy here.',
    ),
  corrupt: (name?: string) =>
    new AppError(
      'corrupt',
      `${label(name)} is damaged and can’t be read.`,
      'Download or export the file again, then try the new copy.',
    ),
  empty: (name?: string) =>
    new AppError('empty', `${label(name)} is empty.`, 'Check that it finished downloading, then add it again.'),
  unsupported: (name: string | undefined, expected: string) =>
    new AppError('unsupported', `${label(name)} isn’t a file this tool can use.`, `Choose ${expected} instead.`),
  tooLarge: (name: string | undefined, limit: string) =>
    new AppError(
      'too-large',
      `${label(name)} is larger than ${limit}, the most this device can handle safely.`,
      'Try a smaller file, or split it on a computer with more memory first.',
    ),
};

/** Turn anything thrown by a library into something we can show. */
export function toAppError(error: unknown, fileName?: string): AppError {
  if (error instanceof AppError) return error;
  const name = error instanceof Error ? error.name : '';
  const message = error instanceof Error ? error.message : String(error);
  if (name === 'PasswordException' || /is encrypted|password/i.test(message)) return errors.locked(fileName);
  if (name === 'RangeError' || /allocation|out of memory|array buffer/i.test(message)) {
    return new AppError(
      'out-of-memory',
      'This device ran out of memory.',
      'Close other tabs, or work with fewer pages or a lower DPI, then try again.',
    );
  }
  if (name === 'InvalidPDFException' || /parse|invalid pdf|no pdf header|expected instance|SOI|not a png/i.test(message)) {
    return errors.corrupt(fileName);
  }
  return new AppError(
    'unknown',
    fileName ? `Something went wrong with “${fileName}”.` : 'Something went wrong.',
    'Try again. If it keeps happening, try a different copy of the file.',
  );
}

export const toErrorShape = (e: AppError): ErrorShape => ({ code: e.code, message: e.message, hint: e.hint });
export const fromErrorShape = (s: ErrorShape) => new AppError(s.code, s.message, s.hint);
