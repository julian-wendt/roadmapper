/**
 * Roadmapper's single screen: the project list on the left, the selected
 * project's Gantt chart on the right. The selected project lives in the
 * address (`#website-relaunch`), so a reload or a bookmark opens it again.
 */
import { useCallback, useEffect, useState } from 'react';
import { createProject, deleteProject, getProject, listProjects, saveProject } from './api.ts';
import { Gantt } from './Gantt.tsx';
import { chainOf, dayLabel, todayIso, type Project, type ProjectSummary, type Task } from './plan.ts';
import { ProjectList } from './ProjectList.tsx';
import { TaskEditor } from './TaskEditor.tsx';

const ARROWS_KEY = 'roadmapper.arrows';
const hashId = () => decodeURIComponent(location.hash.slice(1));

export function App() {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [id, setId] = useState(hashId);
  const [project, setProject] = useState<Project | null>(null);
  const [error, setError] = useState('');
  const [focus, setFocus] = useState<string | null>(null);
  const [editing, setEditing] = useState<Task | 'new' | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [sureDelete, setSureDelete] = useState(false);
  const [showArrows, setShowArrows] = useState(() => localStorage.getItem(ARROWS_KEY) === '1');

  const fail = (what: string) => (e: Error) => setError(`${what}: ${e.message}`);
  const refreshList = useCallback(() => listProjects().then(setProjects).catch(fail('Projekte konnten nicht geladen werden')), []);

  useEffect(() => {
    refreshList();
    const onHash = () => setId(hashId());
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, [refreshList]);

  useEffect(() => {
    if (projects && projects.length && !projects.some((p) => p.id === id)) location.hash = projects[0].id;
  }, [projects, id]);

  useEffect(() => {
    setProject(null);
    setFocus(null);
    setRenaming(null);
    setSureDelete(false);
    if (id) getProject(id).then(setProject).catch(fail('Projekt konnte nicht geladen werden'));
  }, [id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (editing) setEditing(null);
      else setFocus(null);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [editing]);

  async function store(next: Project) {
    setError('');
    setProject(await saveProject(id, next));
    refreshList();
  }

  async function addProject(name: string) {
    const { id: created } = await createProject(name);
    await refreshList();
    location.hash = created;
  }

  async function removeProject() {
    if (!sureDelete) return setSureDelete(true);
    try {
      await deleteProject(id);
    } catch (e) {
      return fail('Löschen ging nicht')(e as Error);
    }
    location.hash = '';
    await refreshList();
  }

  const tasks = project?.tasks ?? [];
  const today = todayIso();
  const done = tasks.filter((t) => t.status === 'done').length;
  const next = tasks.filter((t) => t.milestone && t.status !== 'done' && t.start >= today).sort((a, b) => a.start.localeCompare(b.start))[0];
  const ft = focus ? tasks.find((t) => t.id === focus) : undefined;
  const chain = ft ? [...chainOf(tasks, ft.id)] : [];
  const openInChain = chain.filter((c) => tasks.find((t) => t.id === c)?.status !== 'done').length;

  return (
    <div className="app">
      <ProjectList projects={projects} selected={id} onCreate={addProject} />
      <main>
        <header className="head">
          {renaming !== null ? (
            <form
              className="tools"
              onSubmit={(e) => {
                e.preventDefault();
                if (project && renaming.trim()) store({ ...project, name: renaming.trim() }).then(() => setRenaming(null), fail('Umbenennen ging nicht'));
              }}
            >
              <input autoFocus value={renaming} onChange={(e) => setRenaming(e.target.value)} aria-label="Projektname" />
              <button type="submit">Speichern</button>
              <button type="button" onClick={() => setRenaming(null)}>Abbrechen</button>
            </form>
          ) : (
            <h1>{project?.name ?? (projects?.length === 0 ? 'Roadmapper' : ' ')}</h1>
          )}
          <p>
            {project ? <><b>{done} von {tasks.length}</b> Aufgaben erledigt</> : projects?.length === 0 ? 'Leg links dein erstes Projekt an.' : 'Lade Projekt …'}
            {next && <> · nächster Meilenstein: <b>{next.title}</b> am {dayLabel(next.start)}</>}
          </p>
          {project && renaming === null && (
            <div className="tools">
              <button type="button" onClick={() => setRenaming(project.name)}>Umbenennen</button>
              <button type="button" onClick={removeProject} onBlur={() => setSureDelete(false)}>
                {sureDelete ? 'Wirklich löschen? Die Datei ist dann weg.' : 'Projekt löschen'}
              </button>
            </div>
          )}
        </header>
        <div className="body">
          {error && <p className="banner">{error}</p>}
          {project && (
            <>
              <div className="bar">
                <button className="pri" type="button" onClick={() => setEditing('new')}>+ Aufgabe</button>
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
                  <div className="msg">Noch keine Aufgaben. Leg mit „+ Aufgabe“ die erste an.</div>
                )}
              </div>
            </>
          )}
        </div>
      </main>
      {editing && project && (
        <TaskEditor
          task={editing === 'new' ? null : editing}
          tasks={tasks}
          onClose={() => setEditing(null)}
          onSave={async (t) => {
            const all = tasks.some((x) => x.id === t.id) ? tasks.map((x) => (x.id === t.id ? t : x)) : [...tasks, t];
            await store({ ...project, tasks: all });
            setEditing(null);
          }}
          onDelete={async (taskId) => {
            const rest = tasks.filter((x) => x.id !== taskId).map((x) => ({ ...x, deps: x.deps.filter((d) => d !== taskId) }));
            await store({ ...project, tasks: rest });
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
