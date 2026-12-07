/**
 * Vite plugin that serves the project API next to the app, so `npm run dev`
 * (and `npm start`) run one local process.
 *
 *   GET    /api/projects        list of { id, name, taskCount }
 *   POST   /api/projects        { name } → { id }
 *   GET    /api/projects/:id    the project
 *   PUT    /api/projects/:id    replaces the whole project
 *   DELETE /api/projects/:id
 *
 * Writes must be `application/json` and come from the app's own origin, so a
 * web page open in another tab cannot change the files.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Connect, Plugin } from 'vite';
import { createStore, StoreError } from './store.ts';

const MAX_BODY = 1_000_000;

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new StoreError(413, 'body too large');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new StoreError(400, 'invalid JSON');
  }
}

function send(res: ServerResponse, status: number, body?: unknown) {
  res.statusCode = status;
  if (body === undefined) return res.end();
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

export function api(dir: string): Plugin {
  const store = createStore(dir);

  const handler: Connect.NextHandleFunction = async (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://local');
    if (!url.pathname.startsWith('/api/')) return next();
    try {
      const method = req.method ?? 'GET';
      if (method !== 'GET') {
        const origin = req.headers.origin;
        if (origin && new URL(origin).host !== req.headers.host) throw new StoreError(403, 'foreign origin');
        if (method !== 'DELETE' && !req.headers['content-type']?.startsWith('application/json')) {
          throw new StoreError(415, 'expected application/json');
        }
      }
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length === 2 && parts[1] === 'projects') {
        if (method === 'GET') return send(res, 200, await store.list());
        if (method === 'POST') {
          const { name } = (await readJson(req)) as { name?: unknown };
          return send(res, 201, { id: await store.create(name) });
        }
      }
      if (parts.length === 3 && parts[1] === 'projects') {
        const id = decodeURIComponent(parts[2]);
        if (method === 'GET') return send(res, 200, await store.get(id));
        if (method === 'PUT') return send(res, 200, await store.put(id, await readJson(req)));
        if (method === 'DELETE') {
          await store.remove(id);
          return send(res, 204);
        }
      }
      throw new StoreError(404, 'no such route');
    } catch (e) {
      if (e instanceof StoreError) return send(res, e.status, { error: e.message });
      console.error(e);
      send(res, 500, { error: 'internal error' });
    }
  };

  return {
    name: 'roadmapper-api',
    configureServer: (server) => void server.middlewares.use(handler),
    configurePreviewServer: (server) => void server.middlewares.use(handler),
  };
}
