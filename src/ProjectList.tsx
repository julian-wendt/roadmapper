/** Left column: the logo, all projects with their task count, and a field to add one. */
import { useState } from 'react';
import type { ProjectSummary } from './plan.ts';
import { ThemeToggle } from './ThemeToggle.tsx';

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
      <h3>Projects</h3>
      {projects === null && <span className="muted">Loading …</span>}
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
        <input placeholder="New project" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name of a new project" />
        <button type="submit" aria-label="Create project"><svg className="ico plus" viewBox="1.2 1.2 9.6 9.6" aria-hidden="true"><path d="M6 2v8M2 6h8" /></svg></button>
      </form>
      {error && <p className="err">{error}</p>}
      <ThemeToggle />
    </nav>
  );
}
