/**
 * What pdf.js and this app call that a browser from 2023 doesn't have. On phones the Android app draws with the
 * "Android System WebView", which some people never update. Import this first, in the page and in every pdf.js worker.
 */
Promise.withResolvers ??= function <T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};

/** Adds a method where it's missing, as the browser itself would have. */
function add(to: object | undefined, name: string, value: (this: never, ...args: never[]) => unknown) {
  if (to && !(name in to)) Object.defineProperty(to, name, { configurable: true, writable: true, value });
}

add(Array.prototype, 'toReversed', function (this: unknown[]) {
  return [...this].reverse();
});

/** The browser's own one also empties the old buffer. pdf.js doesn't look at that one again. */
add(ArrayBuffer.prototype, 'transferToFixedLength', function (this: ArrayBuffer, length = this.byteLength) {
  if (length <= this.byteLength) return this.slice(0, length);
  const longer = new Uint8Array(length);
  longer.set(new Uint8Array(this));
  return longer.buffer;
});

for (const kind of [globalThis.Response, globalThis.Blob])
  add(kind?.prototype, 'bytes', async function (this: Blob) {
    return new Uint8Array(await this.arrayBuffer());
  });

export {};
