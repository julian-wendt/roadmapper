import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chainOf, ordered, type Task } from '../src/plan.ts';

const t = (id: string, deps: string[] = [], track = 'A', order = 0): Task => ({
  id, title: id, track, owner: '', start: '2026-12-07', end: '2026-12-08',
  status: 'open', milestone: false, deps, order,
});

test('chainOf follows dependencies transitively', () => {
  const tasks = [t('copy'), t('banner'), t('release', ['copy', 'banner']), t('place'), t('videos', ['release', 'place'])];
  assert.deepEqual([...chainOf(tasks, 'videos')].sort(), ['banner', 'copy', 'place', 'release']);
  assert.equal(chainOf(tasks, 'copy').size, 0);
});

test('chainOf survives a cycle and never contains the task itself', () => {
  const tasks = [t('a', ['b']), t('b', ['a'])];
  assert.deepEqual([...chainOf(tasks, 'a')], ['b']);
});

test('ordered keeps tracks in the order of their earliest task', () => {
  const tasks = [t('x', [], 'Later', 5), t('y', [], 'First', 1), t('z', [], 'Later', 2)];
  assert.deepEqual(ordered(tasks).map((x) => x.id), ['y', 'z', 'x']);
});
