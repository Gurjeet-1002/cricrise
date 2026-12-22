const test = require('node:test');
const assert = require('node:assert/strict');
const { matchUps, placeShot } = require('../score.js');
const { newDraft, checkDraft } = require('../match.js');

const ball = (striker, bowler, runs, more = {}) => ({ striker, bowler, runs, extras: null, wicket: null, ...more });

test('the wagon wheel is off unless it is chosen', () => {
  const ready = { ...newDraft(), tossWinner: 0, decision: 'bat' };
  assert.equal(checkDraft(ready).match.wagon, false);
  assert.equal(checkDraft({ ...ready, wagon: 'yes' }).match.wagon, true);
});

test('runs are added up for each batter against each bowler, most runs first', () => {
  const pairs = matchUps({ log: [ball(0, 5, 1), ball(1, 5, 4), ball(1, 5, 6), ball(1, 6, 2)] });
  assert.deepEqual(pairs.map((p) => [p.batter, p.bowler, p.runs, p.balls, p.fours, p.sixes]),
    [[1, 5, 10, 2, 1, 1], [1, 6, 2, 1, 0, 0], [0, 5, 1, 1, 0, 0]]);
});

test('extras and run outs are kept apart', () => {
  const [pair] = matchUps({ log: [
    ball(0, 5, 0, { extras: { type: 'wide', ran: 1 } }),
    ball(0, 5, 2, { extras: { type: 'noball', ran: 0 } }),
    ball(0, 5, 0, { extras: { type: 'bye', ran: 4 } }),
    ball(0, 5, 0, { wicket: { how: 'runout', out: 0 } }),
  ] });
  assert.deepEqual([pair.runs, pair.balls, pair.fours, pair.out], [2, 3, 0, false]);
  assert.equal(matchUps({ log: [ball(0, 5, 0, { wicket: { how: 'bowled', out: 0 } })] })[0].out, true);
  const [stumped] = matchUps({ log: [ball(0, 5, 0, { extras: { type: 'wide', ran: 0 }, wicket: { how: 'stumped', out: 0 } })] });
  assert.deepEqual([stumped.out, stumped.balls], [true, 0]);
});

test('fours and sixes finish on the boundary, in the direction of the tap', () => {
  for (const [x, y] of [[30, 0], [-40, 20], [0, 60], [0, -40], [90, 90]]) {
    const [px, py] = placeShot(x, y, 4);
    assert.ok(Math.abs(Math.hypot(px, py) - 100) < 1.5, `${px}, ${py}`);
    const turn = Math.atan2(py + 15, px) - Math.atan2(y + 15, x);
    assert.ok(Math.abs(turn) < .03);
  }
});

test('other shots stay where they were tapped, inside the ground', () => {
  assert.deepEqual(placeShot(20.4, 30.2, 1), [20, 30]);
  assert.ok(Math.hypot(...placeShot(100, 100, 2)) < 99);
  assert.deepEqual(placeShot(0, -15, 4), [0, -15]);
});
