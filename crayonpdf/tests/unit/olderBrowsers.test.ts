import { afterEach, expect, test, vi } from 'vitest';

const missing: [object, string][] = [
  [Promise, 'withResolvers'],
  [Array.prototype, 'toReversed'],
  [ArrayBuffer.prototype, 'transferToFixedLength'],
  [Response.prototype, 'bytes'],
  [Blob.prototype, 'bytes'],
];
const kept = missing.map(([on, name]) => Object.getOwnPropertyDescriptor(on, name));
afterEach(() => missing.forEach(([on, name], i) => (kept[i] ? Object.defineProperty(on, name, kept[i]) : Reflect.deleteProperty(on, name))));

test('a browser from 2023 gets what pdf.js needs', async () => {
  for (const [on, name] of missing) Reflect.deleteProperty(on, name);
  vi.resetModules();
  await import('../../src/lib/olderBrowsers');

  const { promise, resolve } = Promise.withResolvers<number>();
  resolve(3);
  expect(await promise).toBe(3);
  const failing = Promise.withResolvers<number>();
  failing.reject(new Error('no'));
  await expect(failing.promise).rejects.toThrow('no');

  expect([1, 2, 3].toReversed()).toEqual([3, 2, 1]);

  const { buffer } = new Uint8Array([1, 2, 3]);
  const resized = (length?: number) => [...new Uint8Array((buffer as ArrayBuffer & { transferToFixedLength(n?: number): ArrayBuffer }).transferToFixedLength(length))];
  expect(resized(2)).toEqual([1, 2]);
  expect(resized()).toEqual([1, 2, 3]);
  expect(resized(5)).toEqual([1, 2, 3, 0, 0]);

  expect([...(await new Response(new Uint8Array([7, 8])).bytes())]).toEqual([7, 8]);
});
