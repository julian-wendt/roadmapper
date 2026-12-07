/**
 * Command line for Roadmapper. One command so far:
 *
 *   npm run import -- plan.json
 *
 * reads a file in the short import format (see server/import.ts and the
 * README), checks it and adds it as a new project next to the others. An
 * existing project is never overwritten: a second import of "Launch" becomes
 * `launch-2`. The app does not need to run; an open app shows the project
 * after a reload.
 */
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromImport } from './import.ts';
import { createStore, StoreError } from './store.ts';

const dir = fileURLToPath(new URL('../projects', import.meta.url));
const file = process.argv[2];

if (!file) {
  console.error('usage: npm run import -- <file.json>');
  process.exit(2);
}

try {
  // npm runs scripts in the package folder; INIT_CWD is where the user typed the command
  const path = resolve(process.env.INIT_CWD ?? process.cwd(), file);
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(path, 'utf8'));
  } catch (e) {
    throw new StoreError(400, (e as NodeJS.ErrnoException).code === 'ENOENT' ? `no file at ${path}` : `not valid JSON: ${(e as Error).message}`);
  }
  const project = fromImport(raw);
  const id = await createStore(dir).create(project.name, project.tasks);
  console.log(`Imported "${project.name}" with ${project.tasks.length} tasks as projects/${id}.json`);
} catch (e) {
  console.error(e instanceof StoreError ? `Import failed: ${e.message}` : e);
  process.exit(1);
}
