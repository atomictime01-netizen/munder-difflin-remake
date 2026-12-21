'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const loadTs = require('./load-ts.cjs');

const { planPods, podSignText } = loadTs('src/shared/officePods.ts');

// The office's shape: two rows of six, two rooms of two, six spare chairs.
// Seat 0 is the boss's and is in no list.
const PODS = [
  { id: 'row-north', seats: [1, 2, 3, 4, 5, 6] },
  { id: 'row-south', seats: [7, 8, 9, 10, 11, 12] },
  { id: 'war-room', seats: [13, 14] },
  { id: 'corner', seats: [15, 16] }
];
const SPARE = [17, 18, 19, 20, 21, 22];
const AT = {
  1: [2, 13], 2: [6, 13], 3: [10, 13], 4: [14, 13], 5: [18, 13], 6: [22, 13],
  7: [2, 18], 8: [6, 18], 9: [10, 18], 10: [14, 18], 11: [18, 18], 12: [22, 18],
  13: [20, 7], 14: [23, 7], 15: [27, 5], 16: [30, 5],
  17: [9, 3], 18: [10, 3], 19: [15, 3], 20: [16, 3], 21: [9, 7], 22: [10, 7]
};
const seatAt = (s) => (AT[s] ? { x: AT[s][0], y: AT[s][1] } : undefined);

const team = (key, ...agentIds) => ({ key, agentIds });
const plan = (groups, extra = {}) => planPods({ groups, loose: [], pods: PODS, spare: SPARE, seatAt, ...extra });
const podOfSeat = (seat) => PODS.find((p) => p.seats.includes(seat))?.id ?? null;
const seats = (p, ids) => ids.map((id) => p.seatOf.get(id));

test('each project gets a pod of its own and its agents sit inside it', () => {
  const p = plan([team('revivessf2', 'kelly', 'jim', 'jim2'), team('sonora-root', 'pam', 'ellis', 'mira', 'phyllis')]);
  assert.notEqual(p.podOf.get('revivessf2'), p.podOf.get('sonora-root'));
  for (const id of ['kelly', 'jim', 'jim2']) assert.equal(podOfSeat(p.seatOf.get(id)), p.podOf.get('revivessf2'));
  for (const id of ['pam', 'ellis', 'mira', 'phyllis']) assert.equal(podOfSeat(p.seatOf.get(id)), p.podOf.get('sonora-root'));
  const all = [...p.seatOf.values()];
  assert.equal(new Set(all).size, all.length, 'no two agents share a desk');
});

test('a pair takes a two-desk room and leaves the rows for bigger teams', () => {
  const p = plan([team('duo', 'a', 'b'), team('big', 'c', 'd', 'e', 'f', 'g')]);
  assert.equal(p.podOf.get('duo'), 'war-room');
  assert.equal(p.podOf.get('big'), 'row-north');
});

test('a hire keeps everyone else at their desk', () => {
  const before = plan([team('alpha', 'a1', 'a2'), team('beta', 'b1', 'b2', 'b3')]);
  const after = plan([team('alpha', 'a1', 'a2'), team('beta', 'b1', 'b2', 'b3', 'b4')], { prev: before });
  for (const id of ['a1', 'a2', 'b1', 'b2', 'b3']) assert.equal(after.seatOf.get(id), before.seatOf.get(id));
  assert.equal(podOfSeat(after.seatOf.get('b4')), after.podOf.get('beta'));
});

test('a new project does not move the teams already seated', () => {
  const before = plan([team('mango', 'm1', 'm2', 'm3'), team('zebra', 'z1', 'z2', 'z3')]);
  const after = plan(
    [team('apple', 'x1', 'x2', 'x3'), team('mango', 'm1', 'm2', 'm3'), team('zebra', 'z1', 'z2', 'z3')],
    { prev: before }
  );
  assert.equal(after.podOf.get('mango'), before.podOf.get('mango'));
  assert.equal(after.podOf.get('zebra'), before.podOf.get('zebra'));
  assert.deepEqual(seats(after, ['m1', 'm2', 'm3', 'z1', 'z2', 'z3']), seats(before, ['m1', 'm2', 'm3', 'z1', 'z2', 'z3']));
  assert.ok(after.podOf.get('apple'));
});

test('an agent that changes project moves into the new pod', () => {
  const before = plan([team('alpha', 'a1', 'a2', 'a3'), team('beta', 'b1', 'b2', 'b3')]);
  const after = plan([team('alpha', 'a1', 'a2'), team('beta', 'b1', 'b2', 'b3', 'a3')], { prev: before });
  assert.equal(podOfSeat(after.seatOf.get('a3')), after.podOf.get('beta'));
  assert.equal(after.seatOf.get('a1'), before.seatOf.get('a1'));
});

test('a team too big for any pod fills one and seats the rest outside other teams\' pods', () => {
  const big = team('big', 'a', 'b', 'c', 'd', 'e', 'f', 'g');
  const other = team('other', 'o1', 'o2', 'o3');
  const p = plan([big, other]);
  const bigPod = p.podOf.get('big');
  const inside = big.agentIds.filter((id) => podOfSeat(p.seatOf.get(id)) === bigPod);
  assert.equal(inside.length, 6);
  const outside = big.agentIds.find((id) => podOfSeat(p.seatOf.get(id)) !== bigPod);
  assert.notEqual(podOfSeat(p.seatOf.get(outside)), p.podOf.get('other'));
  assert.notEqual(p.seatOf.get(outside), null);
});

test('a team that outgrows a small room moves to a free row', () => {
  const before = plan([team('duo', 'a', 'b')]);
  assert.equal(before.podOf.get('duo'), 'war-room');
  const after = plan([team('duo', 'a', 'b', 'c')], { prev: before });
  assert.equal(after.podOf.get('duo'), 'row-north');
  for (const id of ['a', 'b', 'c']) assert.equal(podOfSeat(after.seatOf.get(id)), 'row-north');
});

test('with more projects than pods the extra project sits together at the spare seats', () => {
  const groups = ['p1', 'p2', 'p3', 'p4', 'p5'].map((k) => team(k, `${k}-a`, `${k}-b`));
  const p = plan(groups);
  assert.equal(p.podOf.size, 4);
  const left = groups.find((g) => !p.podOf.has(g.key));
  const [s1, s2] = seats(p, left.agentIds);
  assert.ok(SPARE.includes(s1) && SPARE.includes(s2));
  const d = Math.abs(seatAt(s1).x - seatAt(s2).x) + Math.abs(seatAt(s1).y - seatAt(s2).y);
  assert.ok(d <= 1, 'the two sit side by side');
});

test('agents with no project use the desks in nobody\'s pod', () => {
  const p = plan([team('alpha', 'a1', 'a2', 'a3')], { loose: ['l1', 'l2'] });
  for (const id of ['l1', 'l2']) {
    assert.notEqual(podOfSeat(p.seatOf.get(id)), p.podOf.get('alpha'));
    assert.notEqual(p.seatOf.get(id), null);
  }
  const none = plan([], { loose: ['x', 'y'] });
  assert.deepEqual(seats(none, ['x', 'y']), [1, 2]);
});

test('a full floor leaves the last agents without a seat, never a shared one', () => {
  const ids = Array.from({ length: 25 }, (_, i) => `a${i}`);
  const p = plan([team('huge', ...ids)]);
  const got = ids.map((id) => p.seatOf.get(id));
  const seated = got.filter((s) => s !== null);
  assert.equal(seated.length, 22);
  assert.equal(new Set(seated).size, 22);
  assert.equal(got.filter((s) => s === null).length, 3);
});

test('sign text is cut to fit the plate', () => {
  assert.equal(podSignText('ReviveSSF2'), 'ReviveSSF2');
  assert.equal(podSignText('a-very-long-project-name'), 'a-very-long-pro…');
  assert.equal(podSignText('  sonora-root '), 'sonora-root');
});
