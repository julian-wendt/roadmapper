/**
 * Overlay form to create or change one task. `task` is null for a new one.
 * Deleting asks once more in the button itself ("Wirklich löschen?").
 */
import { useState, type FormEvent } from 'react';
import { ordered, STATUS_LABEL, todayIso, type Status, type Task } from './plan.ts';

type Props = {
  task: Task | null;
  tasks: Task[];
  onSave: (task: Task) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
};

export function TaskEditor({ task, tasks, onSave, onDelete, onClose }: Props) {
  const today = todayIso();
  const [draft, setDraft] = useState<Task>(
    task ?? {
      id: crypto.randomUUID(),
      title: '',
      track: ordered(tasks).at(-1)?.track ?? 'Allgemein',
      owner: '',
      start: today,
      end: today,
      status: 'open',
      milestone: false,
      deps: [],
      order: Math.max(0, ...tasks.map((t) => t.order)) + 1,
    },
  );
  const [error, setError] = useState('');
  const [sure, setSure] = useState(false);
  const set = <K extends keyof Task>(k: K, v: Task[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const tracks = [...new Set(tasks.map((t) => t.track))];
  const others = ordered(tasks).filter((t) => t.id !== draft.id);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const end = draft.milestone ? draft.start : draft.end || draft.start;
    if (end < draft.start) return setError('Das Ende liegt vor dem Start.');
    try {
      await onSave({ ...draft, title: draft.title.trim(), track: draft.track.trim(), owner: draft.owner.trim(), end });
    } catch (ex) {
      setError(`Speichern ging nicht: ${(ex as Error).message}`);
    }
  }

  async function remove() {
    if (!sure) return setSure(true);
    try {
      await onDelete(draft.id);
    } catch (ex) {
      setError(`Löschen ging nicht: ${(ex as Error).message}`);
    }
  }

  return (
    <div className="ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="panel" onSubmit={submit}>
        <h2>{task ? 'Aufgabe bearbeiten' : 'Neue Aufgabe'}</h2>
        <label className="f">
          <span>Titel</span>
          <input autoFocus required value={draft.title} onChange={(e) => set('title', e.target.value)} />
        </label>
        <div className="two">
          <label className="f">
            <span>Spur</span>
            <input list="tracks" required value={draft.track} onChange={(e) => set('track', e.target.value)} />
            <datalist id="tracks">{tracks.map((t) => <option key={t} value={t} />)}</datalist>
          </label>
          <label className="f">
            <span>Verantwortlich</span>
            <input value={draft.owner} onChange={(e) => set('owner', e.target.value)} />
          </label>
        </div>
        <div className="two">
          <label className="f">
            <span>Start</span>
            <input type="date" required value={draft.start} onChange={(e) => set('start', e.target.value)} />
          </label>
          <label className="f" style={{ visibility: draft.milestone ? 'hidden' : undefined }}>
            <span>Ende</span>
            <input type="date" value={draft.end} onChange={(e) => set('end', e.target.value)} />
          </label>
        </div>
        <div className="two">
          <label className="f">
            <span>Status</span>
            <select value={draft.status} onChange={(e) => set('status', e.target.value as Status)}>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="tog end">
            <input type="checkbox" checked={draft.milestone} onChange={(e) => set('milestone', e.target.checked)} /> Meilenstein
          </label>
        </div>
        <div className="f">
          <span>Wartet auf</span>
          <div className="deps">
            {others.length === 0 && <span className="muted">Keine anderen Aufgaben</span>}
            {others.map((o) => (
              <label key={o.id}>
                <input
                  type="checkbox"
                  checked={draft.deps.includes(o.id)}
                  onChange={(e) => set('deps', e.target.checked ? [...draft.deps, o.id] : draft.deps.filter((d) => d !== o.id))}
                />
                {o.title}
              </label>
            ))}
          </div>
        </div>
        {error && <p className="err">{error}</p>}
        <div className="act">
          <button className="pri" type="submit">Speichern</button>
          <button type="button" onClick={onClose}>Abbrechen</button>
          <span className="sp" />
          {task && <button type="button" className="danger" onClick={remove}>{sure ? 'Wirklich löschen?' : 'Löschen'}</button>}
        </div>
      </form>
    </div>
  );
}
