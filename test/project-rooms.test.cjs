'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const loadTs = require('./load-ts.cjs');

const { buildProjectMap, projectNameOf, LOBBY_KEY } = loadTs('src/shared/projectRooms.ts');

const ids = (room) => room.agents.map((a) => a.id);

test('agents on the same project share a room; the boss is in none', () => {
  const map = buildProjectMap([
    { id: 'god', name: 'Tom Boss', project: 'hive', isGod: true },
    { id: 'pam', name: 'Pam', project: 'sonora-root' },
    { id: 'kelly', name: 'Kelly', project: 'ReviveSSF2' },
    { id: 'ellis', name: 'Ellis', project: 'sonora-root' },
    { id: 'jim', name: 'Jim', project: 'ReviveSSF2' }
  ]);
  assert.equal(map.boss.id, 'god');
  assert.deepEqual(map.rooms.map((r) => r.label), ['ReviveSSF2', 'sonora-root']);
  assert.deepEqual(ids(map.rooms[0]), ['kelly', 'jim']);
  assert.deepEqual(ids(map.rooms[1]), ['pam', 'ellis']);
  assert.equal(map.projectCount, 2);
});

test('project names match without regard to case; the first spelling labels the room', () => {
  const map = buildProjectMap([
    { id: 'a', name: 'A', project: 'Sonora-Root' },
    { id: 'b', name: 'B', project: 'sonora-root' }
  ]);
  assert.equal(map.rooms.length, 1);
  assert.equal(map.rooms[0].label, 'Sonora-Root');
  assert.deepEqual(ids(map.rooms[0]), ['a', 'b']);
});

test('no project or the hive placeholder goes to the Lobby, after every project room', () => {
  const map = buildProjectMap([
    { id: 'x', name: 'X', project: 'hive' },
    { id: 'y', name: 'Y', project: '  ' },
    { id: 'z', name: 'Z' },
    { id: 'p', name: 'P', project: 'alpha' }
  ]);
  assert.deepEqual(map.rooms.map((r) => r.key), ['alpha', LOBBY_KEY]);
  assert.equal(map.rooms[1].lobby, true);
  assert.deepEqual(ids(map.rooms[1]), ['x', 'y', 'z']);
  assert.equal(map.projectCount, 1);
});

test('archived agents are left out and assistants sit with the boss', () => {
  const map = buildProjectMap([
    { id: 'god', name: 'Boss', isGod: true },
    { id: 'helper', name: 'Helper', isAssistant: true, project: 'alpha' },
    { id: 'gone', name: 'Gone', project: 'alpha', archived: true },
    { id: 'live', name: 'Live', project: 'alpha' }
  ]);
  assert.deepEqual(map.assistants.map((a) => a.id), ['helper']);
  assert.deepEqual(ids(map.rooms[0]), ['live']);
});

test('rooms follow the roster: moving an agent moves it, an emptied room disappears', () => {
  const roster = [
    { id: 'a', name: 'A', project: 'alpha' },
    { id: 'b', name: 'B', project: 'beta' }
  ];
  assert.deepEqual(buildProjectMap(roster).rooms.map((r) => r.label), ['alpha', 'beta']);
  const moved = roster.map((a) => (a.id === 'b' ? { ...a, project: 'alpha' } : a));
  const after = buildProjectMap(moved);
  assert.deepEqual(after.rooms.map((r) => r.label), ['alpha']);
  assert.deepEqual(ids(after.rooms[0]), ['a', 'b']);
});

test('rooms sort by name with numbers in order; no boss is reported as null', () => {
  const map = buildProjectMap([
    { id: '1', name: '1', project: 'app10' },
    { id: '2', name: '2', project: 'app2' },
    { id: '3', name: '3', project: 'Beta' }
  ]);
  assert.deepEqual(map.rooms.map((r) => r.label), ['app2', 'app10', 'Beta']);
  assert.equal(map.boss, null);
});

test('projectNameOf trims and treats the hive placeholder as none', () => {
  assert.equal(projectNameOf({ project: ' web ' }), 'web');
  assert.equal(projectNameOf({ project: 'HIVE' }), null);
  assert.equal(projectNameOf({}), null);
});

test("the strip's tabs: one per project, the Lobby last, and the boss under every one", () => {
  const { stripRoomOf, projectTabs, showsUnderTab, LOBBY_KEY } = loadTs('src/shared/projectRooms.ts');
  const roster = [
    { id: 'god', name: 'Tom Boss', isGod: true, project: 'hive' },
    { id: 'a', name: 'Pam', project: 'sonora-root' },
    { id: 'b', name: 'Kelly', project: 'ReviveSSF2' },
    { id: 'c', name: 'Jim', project: 'revivessf2' },
    { id: 'd', name: 'Temp', project: '' },
    { id: 'e', name: 'Prep', isAssistant: true, project: 'sonora-root' }
  ];
  const rooms = roster.map(stripRoomOf);
  assert.deepEqual(rooms, ['', 'sonora-root', 'ReviveSSF2', 'revivessf2', LOBBY_KEY, '']);
  assert.deepEqual(projectTabs(rooms), [
    { key: 'revivessf2', label: 'ReviveSSF2', lobby: false, count: 2 },
    { key: 'sonora-root', label: 'sonora-root', lobby: false, count: 1 },
    { key: LOBBY_KEY, label: '', lobby: true, count: 1 }
  ]);
  const under = (tab) => roster.filter((_, i) => showsUnderTab(rooms[i], tab)).map((a) => a.id);
  assert.deepEqual(under(''), ['god', 'a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(under('revivessf2'), ['god', 'b', 'c', 'e']);
  assert.deepEqual(under('sonora-root'), ['god', 'a', 'e']);
  assert.deepEqual(under(LOBBY_KEY), ['god', 'd', 'e']);
  assert.deepEqual(projectTabs(['', '']), []);
});
