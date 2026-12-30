export type ErrorCode =
  | 'too-large'
  | 'locked'
  | 'password'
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
      name && !/\.pdf$/i.test(name)
        ? 'Open it in the app that made it, save a copy without the password, then add that copy here.'
        : 'Remove the password with Unlock PDF first, then add the unlocked copy here.',
    ),
  wrongPassword: (name?: string) =>
    new AppError('password', `That password doesn’t open ${name ? `“${name}”` : 'this file'}.`, 'Check capital letters and spaces, then type it again. If you don’t know it, ask whoever sent you the file.'),
  passwordAgain: (name: string, tool = 'Unlock PDF') =>
    new AppError('password', `The password for “${name}” is needed again.`, `It’s never saved, so a refresh forgets it. Open ${tool}, then add the file and password again.`),
  notLocked: (name?: string) =>
    new AppError('unsupported', `${label(name)} isn’t locked.`, 'There’s nothing to remove. You can use it in any tool as it is.'),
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
  if (name === 'NotReadableError' || name === 'NotFoundError') {
    return new AppError('unknown', `${label(fileName)} can’t be read any more.`, 'It may have been moved or changed. Choose it again.');
  }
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
