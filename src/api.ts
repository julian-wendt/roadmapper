import type { Project, ProjectSummary } from './plan.ts';

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/projects${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}));
    throw new Error(detail.error ?? `HTTP ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const listProjects = () => call<ProjectSummary[]>('GET', '');
export const getProject = (id: string) => call<Project>('GET', `/${encodeURIComponent(id)}`);
export const saveProject = (id: string, p: Project) => call<Project>('PUT', `/${encodeURIComponent(id)}`, p);
export const createProject = (name: string) => call<{ id: string }>('POST', '', { name });
export const deleteProject = (id: string) => call<void>('DELETE', `/${encodeURIComponent(id)}`);
