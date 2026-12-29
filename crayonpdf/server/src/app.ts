import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { Readable } from 'node:stream';
import compress from '@fastify/compress';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import serveStatic from '@fastify/static';
import Fastify, { LogController, type FastifyError } from 'fastify';
import type { Config } from './config.ts';
import { canConvert, convert, OFFICE, QUALITIES, type Conversion, type Converter } from './convert.ts';
import { feedbackSchema, saveFeedback, type Feedback } from './feedback.ts';
import { Jobs, Refused } from './jobs.ts';

const FORMATS = [...OFFICE, 'pdf'];
/** The id is picked by the app and is the only key to the files, so it has to be a full random UUID. */
const params = {
  type: 'object',
  properties: { id: { type: 'string', pattern: '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' } },
};
const querystring = {
  type: 'object',
  required: ['from', 'to'],
  properties: {
    from: { type: 'string', enum: FORMATS },
    to: { type: 'string', enum: FORMATS },
    quality: { type: 'string', enum: QUALITIES, default: 'original' },
  },
};

/** Sent as a header rather than in the address, which proxies write to their logs. Base64, so any alphabet works. */
function readPassword(header: string | string[] | undefined): string | undefined {
  if (header === undefined) return undefined;
  const password = Buffer.from(String(header), 'base64').toString('utf8');
  // qpdf reads one line. No PDF password is longer than 127 bytes.
  if (!password || Buffer.byteLength(password) > 127 || /[\0\r\n]/.test(password)) throw new Refused(400, 'bad-password');
  return password;
}

export async function buildApp(config: Config, { convert: converter = convert, log = true }: { convert?: Converter; log?: boolean } = {}) {
  const app = Fastify({
    // Request logs would record job ids, which work like passwords. Jobs are logged without them instead.
    logger: log && { base: null },
    logController: new LogController({ disableRequestLogging: true }),
    trustProxy: config.trustProxy,
    bodyLimit: config.maxUploadBytes,
    requestTimeout: 15 * 60_000,
    // Browsers keep connections open for later, which would otherwise hold up a shutdown.
    forceCloseConnections: true,
  });
  const jobs = new Jobs(config, converter, (event) => app.log.info(event));
  await jobs.start();
  app.addHook('onClose', () => jobs.stop());

  app.addHook('onSend', async (request, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    if (request.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store');
  });
  app.setErrorHandler((error: FastifyError, _request, reply) => {
    const status = error.statusCode ?? 500;
    if (status >= 500 && !(error instanceof Refused)) app.log.error({ msg: 'request failed', detail: error.message });
    return reply.code(status).send({ error: error instanceof Refused ? error.code : status === 413 ? 'too-large' : status === 429 ? 'busy' : status < 500 ? 'bad-request' : 'failed' });
  });

  if (config.allowedOrigins.length) await app.register(cors, { origin: config.allowedOrigins, methods: ['GET', 'PUT', 'POST', 'DELETE'] });
  await app.register(rateLimit, { global: false });
  // Hand uploads over as a stream, so big files never sit in memory.
  app.removeAllContentTypeParsers();
  app.addContentTypeParser('application/octet-stream', (_request, payload, done) => done(null, payload));

  app.get('/api/health', async () => ({ app: 'crayonpdf', maxUploadBytes: config.maxUploadBytes }));

  app.put<{ Params: { id: string }; Querystring: Conversion }>(
    '/api/jobs/:id',
    { schema: { params, querystring }, config: { rateLimit: { max: config.rateLimit, timeWindow: 60_000 } } },
    async (request) => {
      const conversion = { ...request.query, password: readPassword(request.headers['x-pdf-password']) };
      if (!canConvert(conversion)) throw new Refused(400, 'unsupported');
      const length = Number(request.headers['content-length']);
      if (!request.body || !(length > 0)) throw new Refused(411, 'length-needed');
      return jobs.add(request.params.id, conversion, request.body as Readable, length);
    },
  );
  app.get<{ Params: { id: string } }>('/api/jobs/:id', { schema: { params } }, async (request) =>
    // Not a 404, because the app asks this before every upload and browsers log each 404 as an error.
    jobs.view(request.params.id) ?? { status: 'gone' },
  );
  app.get<{ Params: { id: string } }>('/api/jobs/:id/result', { schema: { params } }, async (request, reply) => {
    const result = jobs.result(request.params.id);
    if (!result) throw new Refused(404, 'gone');
    return reply.type('application/octet-stream').header('Content-Length', result.size).send(createReadStream(result.path));
  });
  app.delete<{ Params: { id: string } }>('/api/jobs/:id', { schema: { params } }, async (request, reply) => {
    await jobs.remove(request.params.id);
    return reply.code(204).send();
  });
  // Only this route reads JSON. It has its own size limit: a message and one shrunken screenshot.
  await app.register(async (scope) => {
    scope.addContentTypeParser('application/json', { parseAs: 'string' }, scope.getDefaultJsonParser('error', 'error'));
    scope.post<{ Body: Feedback }>(
      '/api/feedback',
      { schema: { body: feedbackSchema }, bodyLimit: 3 * 1024 * 1024, config: { rateLimit: { max: 5, timeWindow: 60_000 } } },
      async (request, reply) => {
        if (!config.feedbackDir) throw new Refused(503, 'feedback-off');
        await saveFeedback(config.feedbackDir, request.body);
        app.log.info({ msg: 'feedback received' });
        return reply.code(204).send();
      },
    );
  });
  app.all('/api/*', async () => {
    throw new Refused(404, 'gone');
  });

  const { configFile } = config;
  if (configFile) app.get('/config.json', async (_request, reply) => reply.type('application/json').header('Cache-Control', 'no-cache').send(await readFile(configFile)));
  if (config.webDir) {
    await app.register(compress, { global: true, threshold: 1024 });
    await app.register(serveStatic, {
      root: config.webDir,
      cacheControl: false,
      // Built files have their contents in their names, so they never change. Everything else is checked each time.
      setHeaders: (reply, path) => void reply.header('Cache-Control', /[\\/]assets[\\/]/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache'),
    });
  }
  return { app, jobs };
}
