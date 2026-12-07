/**
 * The short import format: a project as a person or Claude writes it, turned
 * into the full project file the app stores.
 *
 * Only `name` and, per task, `title` and `start` are required. The rest has
 * defaults: `end` = `start`, `status` = "open", `owner` = "", `milestone` =
 * false, `track` = the previous task's track ("General" for the first), order =
 * position in the list. `waitsOn` names other tasks by title; ids are made from
 * the titles.
 *
 * Example:
 *   fromImport({ name: 'Launch', tasks: [
 *     { title: 'Build', track: 'Dev', start: '2026-12-08', end: '2026-12-10' },
 *     { title: 'Go live', start: '2026-12-11', milestone: true, waitsOn: ['Build'] },
 *   ] })
 *   // → tasks 'build' and 'go-live'; 'go-live' has deps ['build'] and track 'Dev'
 *
 * Throws StoreError 400 naming the task (number and title) that is wrong.
 */
import type { Project } from '../src/plan.ts';
import { slugify, StoreError, validateProject } from './store.ts';

const KNOWN = new Set(['title', 'track', 'owner', 'start', 'end', 'status', 'milestone', 'waitsOn']);

export function fromImport(raw: unknown): Project {
  const bad = (why: string): never => {
    throw new StoreError(400, why);
  };
  if (typeof raw !== 'object' || raw === null) bad('the file must hold one object with "name" and "tasks"');
  const { name, tasks } = raw as { name?: unknown; tasks?: unknown };
  if (!Array.isArray(tasks)) bad('"tasks" must be a list');

  const items = tasks as Record<string, unknown>[];
  const where = (i: number) => `task ${i + 1}${typeof items[i]?.title === 'string' ? ` ("${items[i].title}")` : ''}`;
  const ids = new Map<string, string>();
  let track = 'General';

  const out = items.map((t, i) => {
    if (typeof t !== 'object' || t === null) bad(`${where(i)} is not an object`);
    const unknown = Object.keys(t).filter((k) => !KNOWN.has(k));
    if (unknown.length) bad(`${where(i)}: unknown field ${unknown.map((k) => `"${k}"`).join(', ')}`);
    if (typeof t.title !== 'string' || !t.title.trim()) bad(`${where(i)}: "title" is missing`);
    const title = (t.title as string).trim();
    if (ids.has(title)) bad(`${where(i)}: another task has the same title`);
    let id = slugify(title);
    for (let n = 2; [...ids.values()].includes(id); n++) id = `${slugify(title)}-${n}`;
    ids.set(title, id);
    if (t.track !== undefined) track = t.track as string;
    const milestone = t.milestone ?? false;
    return { t, i, task: { id, title, track, owner: t.owner ?? '', start: t.start, end: milestone === true ? t.start : (t.end ?? t.start), status: t.status ?? 'open', milestone, deps: [] as string[], order: i + 1 } };
  });

  for (const { t, i, task } of out) {
    const waits = t.waitsOn ?? [];
    if (!Array.isArray(waits)) bad(`${where(i)}: "waitsOn" must be a list of titles`);
    for (const w of waits as unknown[]) {
      const dep = typeof w === 'string' ? ids.get(w.trim()) : undefined;
      if (!dep) bad(`${where(i)}: waits on "${w}", but no task has that title`);
      task.deps.push(dep as string);
    }
  }

  try {
    return validateProject({ name, tasks: out.map((o) => o.task) });
  } catch (e) {
    const m = /^invalid project: task (\d+)$/.exec((e as Error).message);
    if (m) bad(`${where(+m[1])}: check "start"/"end" (YYYY-MM-DD, end not before start), "status" (open, running, done) and "milestone" (true/false)`);
    if ((e as Error).message === 'invalid project: name') bad('"name" is missing');
    throw e;
  }
}
