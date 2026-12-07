/** Left column: the logo, all projects with their task count, and a field to add one. */
import { useState } from 'react';
import type { ProjectSummary } from './plan.ts';

type Props = {
  projects: ProjectSummary[] | null;
  selected: string;
  onCreate: (name: string) => Promise<void>;
};

export function ProjectList({ projects, selected, onCreate }: Props) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  return (
    <nav className="side">
      <div className="brand"><img src="/icon.svg" alt="" />Roadmapper</div>
      <h3>Projekte</h3>
      {projects === null && <span className="muted">Lade …</span>}
      {projects?.map((p) => (
        <button key={p.id} type="button" className={p.id === selected ? 'proj sel' : 'proj'} onClick={() => (location.hash = p.id)}>
          <span>{p.name}</span>
          <small>{p.taskCount}</small>
        </button>
      ))}
      <form
        className="newp"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onCreate(name.trim()).then(() => { setName(''); setError(''); }, (ex: Error) => setError(ex.message));
        }}
      >
        <input placeholder="Neues Projekt" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name für ein neues Projekt" />
        <button type="submit">+</button>
      </form>
      {error && <p className="err">{error}</p>}
    </nav>
  );
}
