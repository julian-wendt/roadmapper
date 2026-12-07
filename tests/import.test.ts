import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromImport } from '../server/import.ts';
import { StoreError } from '../server/store.ts';

test('the short format fills in ids, defaults, tracks and dependencies', () => {
  const p = fromImport({
    name: 'Launch',
    tasks: [
      { title: 'Build', track: 'Dev', owner: 'Alex', start: '2026-12-08', end: '2026-12-10', status: 'running' },
      { title: 'Go live', start: '2026-12-11', end: '2026-12-20', milestone: true, waitsOn: ['Build'] },
    ],
  });
  assert.deepEqual(p.tasks, [
    { id: 'build', title: 'Build', track: 'Dev', owner: 'Alex', start: '2026-12-08', end: '2026-12-10', status: 'running', milestone: false, deps: [], order: 1 },
    { id: 'go-live', title: 'Go live', track: 'Dev', owner: '', start: '2026-12-11', end: '2026-12-11', status: 'open', milestone: true, deps: ['build'], order: 2 },
  ]);
});

test('mistakes name the task and what is wrong', () => {
  const cases: [unknown, RegExp][] = [
    [{ name: 'x', tasks: [{ title: 'A', start: '2026-12-08' }, { title: 'B', start: '2026-12-08', waitsOn: ['C'] }] }, /task 2 \("B"\): waits on "C"/],
    [{ name: 'x', tasks: [{ title: 'A', start: '8.12.2026' }] }, /task 1 \("A"\): check "start"/],
    [{ name: 'x', tasks: [{ title: 'A', start: '2026-12-08', deps: [] }] }, /unknown field "deps"/],
    [{ name: 'x', tasks: [{ title: 'A', start: '2026-12-08' }, { title: 'A', start: '2026-12-08' }] }, /same title/],
    [{ name: '', tasks: [] }, /"name" is missing/],
  ];
  for (const [raw, msg] of cases) assert.throws(() => fromImport(raw), (e: StoreError) => e.status === 400 && msg.test(e.message));
});
