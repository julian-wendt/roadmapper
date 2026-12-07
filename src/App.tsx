import { useEffect, useState } from 'react';
import { getProject, listProjects, saveProject } from './api.ts';
import { Gantt } from './Gantt.tsx';
import { chainOf, dayLabel, todayIso, type Project, type Task } from './plan.ts';
import { TaskEditor } from './TaskEditor.tsx';

const ARROWS_KEY = 'roadmapper.arrows';

export function App() {
  const [id, setId] = useState<string | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [error, setError] = useState('');
  const [focus, setFocus] = useState<string | null>(null);
  const [editing, setEditing] = useState<Task | 'new' | null>(null);
  const [showArrows, setShowArrows] = useState(() => localStorage.getItem(ARROWS_KEY) === '1');

  useEffect(() => {
    listProjects()
      .then((all) => {
        if (!all.length) return;
        setId(all[0].id);
        return getProject(all[0].id).then(setProject);
      })
      .catch((e) => setError(`Projekte konnten nicht geladen werden: ${e.message}`));
  }, []);

  async function store(tasks: Task[]) {
    if (!id || !project) return;
    const next = { ...project, tasks };
    setProject(await saveProject(id, next));
  }

  const tasks = project?.tasks ?? [];
  const today = todayIso();
  const done = tasks.filter((t) => t.status === 'done').length;
  const next = tasks.filter((t) => t.milestone && t.status !== 'done' && t.start >= today).sort((a, b) => a.start.localeCompare(b.start))[0];
  const ft = focus ? tasks.find((t) => t.id === focus) : undefined;
  const chain = ft ? [...chainOf(tasks, ft.id)] : [];
  const openInChain = chain.filter((c) => tasks.find((t) => t.id === c)?.status !== 'done').length;

  return (
    <main>
      <header className="head">
        <h1>{project?.name ?? 'Roadmapper'}</h1>
        <p>
          {project ? <><b>{done} von {tasks.length}</b> Aufgaben erledigt</> : 'Lade Projekt …'}
          {next && <> · nächster Meilenstein: <b>{next.title}</b> am {dayLabel(next.start)}</>}
        </p>
      </header>
      <div className="body">
        {error && <p className="banner">{error}</p>}
        <div className="bar">
          <button className="pri" type="button" disabled={!project} onClick={() => setEditing('new')}>+ Aufgabe</button>
          <label className="tog">
            <input
              type="checkbox"
              checked={showArrows}
              onChange={(e) => {
                setShowArrows(e.target.checked);
                localStorage.setItem(ARROWS_KEY, e.target.checked ? '1' : '0');
              }}
            />
            Abhängigkeiten zeigen
          </label>
          <div className="legend">
            <span><i style={{ background: 'var(--open)' }} />offen</span>
            <span><i style={{ background: 'var(--running)' }} />läuft</span>
            <span><i style={{ background: 'var(--done)' }} />erledigt</span>
            <span><i style={{ background: 'var(--today)', height: 2, verticalAlign: 3 }} />heute</span>
          </div>
        </div>
        <p className="hint">
          {ft ? (
            <>„{ft.title}“ wartet auf <b>{chain.length}</b> {chain.length === 1 ? 'Aufgabe' : 'Aufgaben'}, davon <b>{openInChain}</b> nicht erledigt. Klick auf dieselbe Zeile hebt das wieder auf.</>
          ) : (
            'Klick auf eine Zeile zeigt alles, was vorher fertig sein muss. Der Stift öffnet die Aufgabe.'
          )}
        </p>
        <div className="card">
          {tasks.length ? (
            <Gantt tasks={tasks} showArrows={showArrows} focus={focus} onFocus={setFocus} onEdit={setEditing} />
          ) : (
            <div className="msg">{project ? 'Noch keine Aufgaben. Leg mit „+ Aufgabe“ die erste an.' : 'Lade …'}</div>
          )}
        </div>
      </div>
      {editing && (
        <TaskEditor
          task={editing === 'new' ? null : editing}
          tasks={tasks}
          onClose={() => setEditing(null)}
          onSave={async (t) => {
            await store(tasks.some((x) => x.id === t.id) ? tasks.map((x) => (x.id === t.id ? t : x)) : [...tasks, t]);
            setEditing(null);
          }}
          onDelete={async (taskId) => {
            await store(tasks.filter((x) => x.id !== taskId).map((x) => ({ ...x, deps: x.deps.filter((d) => d !== taskId) })));
            setEditing(null);
          }}
        />
      )}
    </main>
  );
}
