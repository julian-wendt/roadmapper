/**
 * Roadmapper's single screen: the project list on the left, the selected
 * project's Gantt chart on the right. The selected project lives in the
 * address (`#website-relaunch`), so a reload or a bookmark opens it again.
 */
import { useCallback, useEffect, useState } from 'react';
import { createProject, deleteProject, getProject, listProjects, saveProject } from './api.ts';
import { Gantt } from './Gantt.tsx';
import { chainOf, dayLabel, STATUS_LABEL, todayIso, type Project, type ProjectSummary, type Status, type Task } from './plan.ts';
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
  const [toast, setToast] = useState('');
  const [showArrows, setShowArrows] = useState(() => localStorage.getItem(ARROWS_KEY) === '1');

  const fail = (what: string) => (e: Error) => setError(`${what}: ${e.message}`);
  const refreshList = useCallback(() => listProjects().then(setProjects).catch(fail('Could not load projects')), []);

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
    if (id) getProject(id).then(setProject).catch(fail('Could not load project'));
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

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  function setStatus(task: Task, status: Status) {
    if (!project || task.status === status) return;
    store({ ...project, tasks: project.tasks.map((t) => (t.id === task.id ? { ...t, status } : t)) }).then(
      () => setToast(`${task.title} → ${STATUS_LABEL[status]}`),
      fail('Could not change the status'),
    );
  }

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
      return fail('Could not delete')(e as Error);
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
              className="rename"
              onSubmit={(e) => {
                e.preventDefault();
                if (project && renaming.trim()) store({ ...project, name: renaming.trim() }).then(() => setRenaming(null), fail('Could not rename'));
              }}
            >
              <input autoFocus value={renaming} onChange={(e) => setRenaming(e.target.value)} aria-label="Project name" />
              <button type="submit">Save</button>
              <button type="button" onClick={() => setRenaming(null)}>Cancel</button>
            </form>
          ) : (
            <h1>{project?.name ?? (projects?.length === 0 ? 'Roadmapper' : ' ')}</h1>
          )}
          <p>
            {project ? <><b>{done} of {tasks.length}</b> tasks done</> : projects?.length === 0 ? 'Create your first project on the left.' : 'Loading project …'}
            {next && <> · next milestone: <b>{next.title}</b> on {dayLabel(next.start)}</>}
          </p>
          {project && (
            <div className="tools">
              <button type="button" disabled={renaming !== null} onClick={() => setRenaming(project.name)}>Rename</button>
              <button type="button" disabled={renaming !== null} onClick={removeProject} onBlur={() => setSureDelete(false)}>
                {sureDelete ? 'Really delete? The file will be gone.' : 'Delete project'}
              </button>
            </div>
          )}
        </header>
        <div className="body">
          {error && <p className="banner">{error}</p>}
          {project && (
            <>
              <div className="bar">
                <button className="pri" type="button" onClick={() => setEditing('new')}>Add task<svg className="ico plus" viewBox="1.2 1.2 9.6 9.6" aria-hidden="true"><path d="M6 2v8M2 6h8" /></svg></button>
                <label className="tog">
                  <input
                    type="checkbox"
                    checked={showArrows}
                    disabled={!!ft}
                    onChange={(e) => {
                      setShowArrows(e.target.checked);
                      localStorage.setItem(ARROWS_KEY, e.target.checked ? '1' : '0');
                    }}
                  />
                  Show dependencies
                </label>
                <div className="legend">
                  <span><i style={{ background: 'var(--bar)' }} />open</span>
                  <span><i style={{ background: 'linear-gradient(90deg,var(--acc) 50%,var(--acc2) 50%)' }} />in progress</span>
                  <span><i style={{ background: 'var(--acc)' }} />done</span>
                </div>
              </div>
              <p className="hint">
                {ft ? (
                  <>“{ft.title}” waits on <b>{chain.length}</b> {chain.length === 1 ? 'task' : 'tasks'}, <b>{openInChain}</b> of them not done. Click the row again to clear.</>
                ) : (
                  'Click a row to see everything that must finish first. The circle at the row end, or a right click, sets the status; double-click or the pencil edits the task.'
                )}
              </p>
              <div className="card">
                {tasks.length ? (
                  <Gantt tasks={tasks} showArrows={showArrows} focus={focus} onFocus={setFocus} onEdit={setEditing} onStatus={setStatus} />
                ) : (
                  <div className="msg">No tasks yet. Add the first one with “Add task”.</div>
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
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
