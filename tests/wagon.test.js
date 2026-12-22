const test = require('node:test');
const assert = require('node:assert/strict');
const { REGIONS, regionAt, pointIn, shotOf, regionTotals, matchUps, placeShot } = require('../score.js');

const ball = (striker, bowler, runs, more = {}) => ({ striker, bowler, runs, extras: null, wicket: null, ...more });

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

test('the eight regions are in the right places for a right-hander', () => {
  // The batter faces down, so the off side is on the left of the picture.
  const at = (x, y) => REGIONS[regionAt([x, y])];
  assert.deepEqual([at(-20, -60), at(-60, -20), at(-60, 20), at(-20, 60)], ['Third man', 'Point', 'Cover', 'Long off']);
  assert.deepEqual([at(20, 60), at(60, 20), at(60, -20), at(20, -60)], ['Long on', 'Midwicket', 'Square leg', 'Fine leg']);
});

test('the middle of every region belongs to that region', () => {
  REGIONS.forEach((_, i) => assert.equal(regionAt(pointIn(i, 60)), i));
});

test('fours and sixes reach the boundary, and other shots stay inside', () => {
  for (const [x, y] of [[30, 1], [-40, 20], [0, 60], [90, 90]]) {
    const spot = placeShot(x, y, 4);
    assert.ok(Math.abs(Math.hypot(...spot) - 100) < 1.5);
    assert.equal(regionAt(spot), regionAt([x, y]));
  }
  assert.deepEqual(placeShot(20.4, 30.2, 1), [20, 30]);
  assert.ok(Math.hypot(...placeShot(100, 100, 2)) < 94);
});

test('runs are added up for each region, and unmarked shots are left out', () => {
  const totals = regionTotals([
    ball(0, 5, 4, { shot: [90, 40], region: 5 }), ball(0, 5, 1, { shot: [30, 10], region: 5 }),
    ball(0, 5, 6, { shot: [-20, 98], region: 3 }), ball(0, 5, 2),
  ]);
  assert.deepEqual(totals[5], { name: 'Midwicket', runs: 5, shots: 2 });
  assert.deepEqual(totals[3], { name: 'Long off', runs: 6, shots: 1 });
  assert.equal(totals.reduce((sum, region) => sum + region.runs, 0), 11);
});

test('shots marked in the first version of the wheel still work', () => {
  const { spot, region } = shotOf({ shot: [-85, -52], runs: 4 });
  assert.equal(REGIONS[region], 'Point');
  assert.ok(Math.abs(Math.hypot(...spot) - 100) < 1.5);
  assert.equal(shotOf({ runs: 4 }), null);
});
