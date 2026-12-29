import { toAppError, toErrorShape, type ErrorShape } from '../lib/errors';

export type RpcReply = { id: number } & ({ ok: true; value: unknown } | { ok: false; error: ErrorShape });

/** Answers questions from a WorkerRpc on the page, for helpers that stay open between requests. */
export function serveRpc<R>(handle: (request: R) => Promise<unknown>) {
  self.addEventListener('message', async ({ data }: MessageEvent<R & { id: number }>) => {
    let reply: RpcReply;
    try {
      reply = { id: data.id, ok: true, value: await handle(data) };
    } catch (error) {
      reply = { id: data.id, ok: false, error: toErrorShape(toAppError(error)) };
    }
    const { value } = reply as { value?: unknown };
    self.postMessage(reply, { transfer: value instanceof ImageBitmap ? [value] : [] });
  });
}
