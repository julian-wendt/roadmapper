import assert from 'node:assert/strict';
import { mkdtemp, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createStore, slugify, StoreError } from '../server/store.ts';

const task = { id: 't1', title: 'Release', track: 'A', owner: 'Alex', start: '2026-12-14', end: '2026-12-14', status: 'open', milestone: true, deps: [], order: 1 };

test('create, put, list and remove a project', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'roadmapper-'));
  const store = createStore(dir);
  const id = await store.create('Website Relaunch');
  assert.equal(id, 'website-relaunch');
  assert.equal(await store.create('Website Relaunch'), 'website-relaunch-2');
  await store.put(id, { name: 'Website Relaunch', tasks: [task] });
  assert.deepEqual((await store.get(id)).tasks, [task]);
  assert.deepEqual((await store.list()).map((p) => `${p.id}:${p.taskCount}`).sort(), ['website-relaunch-2:0', 'website-relaunch:1']);
  await store.remove(id);
  assert.deepEqual(await readdir(dir), ['website-relaunch-2.json']);
});

test('ids that could leave the folder are refused before any file access', async () => {
  const store = createStore(await mkdtemp(join(tmpdir(), 'roadmapper-')));
  for (const id of ['../etc', 'a/b', '.hidden', 'UPPER', '']) {
    await assert.rejects(store.get(id), (e: StoreError) => e.status === 400);
  }
});

test('malformed projects are refused', async () => {
  const store = createStore(await mkdtemp(join(tmpdir(), 'roadmapper-')));
  const bad = [
    null,
    { name: '', tasks: [] },
    { name: 'x', tasks: [{ ...task, start: '14.12.2026' }] },
    { name: 'x', tasks: [{ ...task, end: '2026-12-01' }] },
    { name: 'x', tasks: [{ ...task, status: 'maybe' }] },
  ];
  for (const body of bad) await assert.rejects(store.put('p', body), (e: StoreError) => e.status === 400);
});

test('slugify turns German names into file-safe ids', () => {
  assert.equal(slugify('Straße & Brücken 2027'), 'strasse-brucken-2027');
  assert.equal(slugify('!!!'), 'projekt');
});
