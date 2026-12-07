/**
 * Plan model shared by the browser and the local server.
 *
 * A project is one JSON file: `{ name, tasks }`. A task is a bar (start to end,
 * both days inclusive) or a milestone (end equals start). `deps` lists the ids of
 * tasks that must be finished first.
 *
 * Example: chainOf(tasks, 'videos') returns every task "videos" waits on,
 * directly or through other tasks, e.g. release, banner and copy.
 */
export type Status = 'open' | 'running' | 'done';

export type Task = {
  id: string;
  title: string;
  track: string;
  owner: string;
  start: string;
  end: string;
  status: Status;
  milestone: boolean;
  deps: string[];
  order: number;
};

export type Project = { name: string; tasks: Task[] };

export type ProjectSummary = { id: string; name: string; taskCount: number };

export const STATUS_LABEL: Record<Status, string> = { open: 'open', running: 'in progress', done: 'done' };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const dayNum = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;

export const isoOf = (n: number) => new Date(n * 864e5).toISOString().slice(0, 10);

export const dayLabel = (iso: string) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;

export function todayIso(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Tasks grouped by track; tracks keep the order of their earliest task. */
export function ordered(tasks: Task[]): Task[] {
  const first = new Map<string, number>();
  for (const t of tasks) first.set(t.track, Math.min(first.get(t.track) ?? Infinity, t.order));
  return [...tasks].sort(
    (a, b) => first.get(a.track)! - first.get(b.track)! || a.track.localeCompare(b.track) || a.order - b.order,
  );
}

/** Every task `id` waits on, directly or transitively. Cycles are tolerated. */
export function chainOf(tasks: Task[], id: string): Set<string> {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const out = new Set<string>();
  const todo = [id];
  while (todo.length) {
    for (const d of byId.get(todo.pop()!)?.deps ?? []) {
      if (d !== id && !out.has(d)) {
        out.add(d);
        todo.push(d);
      }
    }
  }
  return out;
}
