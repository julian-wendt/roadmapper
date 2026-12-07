/**
 * Project files on disk: one `<id>.json` per project in a folder.
 *
 * The id is the file name without `.json` and is the only part of a path that
 * comes from a request, so it is checked against a strict pattern before any
 * file access. Writes go to a temporary file first and are renamed into place,
 * so a crash mid-write never leaves half a project behind.
 *
 * Example:
 *   const store = createStore('projects');
 *   const id = await store.create('Website Relaunch');   // 'website-relaunch'
 *   await store.put(id, { name: 'Website Relaunch', tasks: [] });
 */
import { access, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Project, ProjectSummary, Task } from '../src/plan.ts';

export class StoreError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = new Set(['open', 'running', 'done']);

export const isProjectId = (id: string) => ID.test(id);

export function slugify(name: string) {
  const slug = name
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'projekt';
}

const str = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;

/** Throws a 400 unless `body` has the exact shape of a project. Returns a clean copy. */
export function validateProject(body: unknown): Project {
  const bad = (why: string): never => {
    throw new StoreError(400, `invalid project: ${why}`);
  };
  if (typeof body !== 'object' || body === null) bad('not an object');
  const { name, tasks } = body as Record<string, unknown>;
  if (!str(name, 200) || !(name as string).trim()) bad('name');
  if (!Array.isArray(tasks) || tasks.length > 2000) bad('tasks');
  const clean = (tasks as Record<string, unknown>[]).map((t, i): Task => {
    if (typeof t !== 'object' || t === null) bad(`task ${i}`);
    const ok =
      str(t.id, 100) && (t.id as string).length > 0 &&
      str(t.title, 300) && str(t.track, 200) && str(t.owner, 200) &&
      typeof t.start === 'string' && DATE.test(t.start) &&
      typeof t.end === 'string' && DATE.test(t.end) && t.end >= t.start &&
      STATUSES.has(t.status as string) &&
      typeof t.milestone === 'boolean' &&
      Array.isArray(t.deps) && t.deps.every((d) => str(d, 100)) &&
      typeof t.order === 'number' && Number.isFinite(t.order);
    if (!ok) bad(`task ${i}`);
    const { id, title, track, owner, start, end, status, milestone, deps, order } = t as Task;
    return { id, title, track, owner, start, end, status, milestone, deps: [...deps], order };
  });
  return { name: (name as string).trim(), tasks: clean };
}

export function createStore(dir: string) {
  const file = (id: string) => {
    if (!isProjectId(id)) throw new StoreError(400, 'invalid project id');
    return join(dir, `${id}.json`);
  };
  const exists = (id: string) => access(file(id)).then(() => true, () => false);

  async function get(id: string): Promise<Project> {
    try {
      return JSON.parse(await readFile(file(id), 'utf8'));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw new StoreError(404, 'project not found');
      throw e;
    }
  }

  async function put(id: string, body: unknown) {
    const project = validateProject(body);
    await mkdir(dir, { recursive: true });
    const target = file(id);
    await writeFile(`${target}.tmp`, `${JSON.stringify(project, null, 2)}\n`);
    await rename(`${target}.tmp`, target);
    return project;
  }

  return {
    get,
    put,
    async list(): Promise<ProjectSummary[]> {
      await mkdir(dir, { recursive: true });
      const ids = (await readdir(dir)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter(isProjectId);
      const all = await Promise.all(ids.map(async (id) => {
        const p = await get(id);
        return { id, name: p.name, taskCount: p.tasks.length };
      }));
      return all.sort((a, b) => a.name.localeCompare(b.name, 'de'));
    },
    async create(name: unknown, tasks: unknown[] = []) {
      const base = slugify(typeof name === 'string' ? name : '');
      let id = base;
      for (let n = 2; await exists(id); n++) id = `${base}-${n}`;
      await put(id, { name, tasks });
      return id;
    },
    async remove(id: string) {
      if (!(await exists(id))) throw new StoreError(404, 'project not found');
      await rm(file(id));
    },
  };
}
