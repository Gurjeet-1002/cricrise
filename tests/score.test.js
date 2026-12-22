const test = require('node:test');
const assert = require('node:assert/strict');
const { scoreInnings, makeBall, lastWicket, waitingBatters, freeBowlers, oversText, runRate } = require('../score.js');

// Plays a short script: numbers are runs, and objects are wickets.
// New batters and bowlers are chosen in order unless the script says otherwise.
function play({ size = 11, overs = 10, balls = [] } = {}) {
  const team = () => ({ players: Array.from({ length: size }, (_, i) => ({ label: `P${i}` })) });
  const match = { overs, battingFirst: 0, teams: [team(), team()], events: [] };
  const fill = () => {
    let s = scoreInnings(match);
    while (s.need) {
      const player = s.need === 'batter' ? waitingBatters(s, match)[0] : freeBowlers(s, match)[0];
      match.events.push({ type: s.need, player });
      s = scoreInnings(match);
    }
    return s;
  };
  let s = fill();
  for (const ball of balls) {
    const { runs = 0, ...wicket } = typeof ball === 'number' ? { runs: ball } : ball;
    match.events.push(makeBall(s, runs, wicket.how ? { out: s.striker, fielder: null, facing: null, ...wicket } : null));
    s = fill();
  }
  return { match, s };
}
const batter = (s, p) => s.batters.find((b) => b.player === p);
const bowler = (s, p) => s.bowlers.find((b) => b.player === p);

test('openers and a bowler are needed before the first ball', () => {
  const match = play().match;
  assert.deepEqual(match.events.map((e) => e.type), ['batter', 'batter', 'bowler']);
  match.events = [];
  assert.equal(scoreInnings(match).need, 'batter');
});

test('odd runs change the strike and even runs do not', () => {
  for (const [runs, striker] of [[0, 0], [1, 1], [2, 0], [3, 1], [4, 0], [6, 0]]) {
    assert.equal(play({ balls: [runs] }).s.striker, striker, `${runs} runs`);
  }
});

test('runs go to the batter, the bowler, and the team', () => {
  const { s } = play({ balls: [4, 1, 6, 2] });
  assert.deepEqual([s.runs, s.wickets, s.balls], [13, 0, 4]);
  assert.deepEqual(batter(s, 0), { player: 0, runs: 5, balls: 2, fours: 1, sixes: 0, out: null });
  assert.deepEqual(batter(s, 1), { player: 1, runs: 8, balls: 2, fours: 0, sixes: 1, out: null });
  assert.equal(bowler(s, 0).runs, 13);
});

test('the over ends after six balls, with a change of strike and bowler', () => {
  const { s, match } = play({ balls: [0, 0, 0, 0, 0, 0] });
  assert.equal(s.striker, 1);
  assert.equal(s.lastBowler, 0);
  assert.equal(s.bowler, 1);
  assert.equal(bowler(s, 0).maidens, 1);
  assert.ok(!freeBowlers(s, match).includes(0));
});

test('a single off the last ball keeps the same batter on strike', () => {
  const { s } = play({ balls: [0, 0, 0, 0, 0, 1] });
  assert.equal(s.striker, 0);
  assert.equal(bowler(s, 0).maidens, 0);
});

test('a bowler can come back after one over off', () => {
  const { s } = play({ balls: Array(12).fill(0) });
  assert.equal(s.bowler, 0);
  assert.equal(s.bowlers.length, 2);
});

test('the new batter faces after a wicket, or waits if the over ended', () => {
  const mid = play({ balls: [{ how: 'bowled' }] }).s;
  assert.deepEqual([mid.striker, mid.nonStriker, mid.wickets], [2, 1, 1]);
  assert.equal(bowler(mid, 0).wickets, 1);
  assert.deepEqual(batter(mid, 0).out, { how: 'bowled', fielder: null, bowler: 0 });
  const end = play({ balls: [0, 0, 0, 0, 0, { how: 'caught' }] }).s;
  assert.deepEqual([end.striker, end.nonStriker], [1, 2]);
});

test('a run out counts its runs, is not the bowler\'s wicket, and lets the scorer set the strike', () => {
  const first = play({ balls: [{ how: 'runout', out: 1, runs: 1, facing: 'stayed' }] }).s;
  assert.deepEqual([first.runs, first.striker, first.nonStriker], [1, 0, 2]);
  assert.equal(bowler(first, 0).wickets, 0);
  assert.equal(batter(first, 0).runs, 1);
  assert.equal(batter(first, 1).out.how, 'runout');
  const second = play({ balls: [{ how: 'runout', out: 0, facing: 'new' }] }).s;
  assert.deepEqual([second.striker, second.nonStriker], [2, 1]);
  const overEnd = play({ balls: [0, 0, 0, 0, 0, { how: 'runout', out: 0, facing: 'new' }] }).s;
  assert.deepEqual([overEnd.striker, overEnd.nonStriker], [2, 1]);
});

test('the innings ends when the overs run out', () => {
  const { s } = play({ overs: 1, balls: [1, 1, 1, 1, 1, 1] });
  assert.deepEqual([s.done, s.need, s.runs], ['overs', null, 6]);
});

test('the innings ends when only one batter is left', () => {
  const { s } = play({ size: 3, balls: [{ how: 'bowled' }, { how: 'lbw' }] });
  assert.deepEqual([s.done, s.need, s.wickets], ['all out', null, 2]);
  assert.equal(play({ size: 2, balls: [{ how: 'bowled' }] }).s.done, 'all out');
});

test('the app knows when the next wicket would end the innings', () => {
  const near = play({ size: 3, balls: [{ how: 'bowled' }] });
  assert.equal(lastWicket(near.s, near.match), true);
  const far = play();
  assert.equal(lastWicket(far.s, far.match), false);
});

test('removing the last event goes back exactly one step', () => {
  const { match } = play({ balls: [4, { how: 'bowled' }] });
  const before = play({ balls: [4] }).s;
  match.events.pop(); // The new batter
  assert.equal(scoreInnings(match).need, 'batter');
  match.events.pop(); // The wicket
  assert.deepEqual(scoreInnings(match), before);
});

test('totals always agree over many random innings', () => {
  for (let game = 0; game < 200; game++) {
    const balls = Array.from({ length: 60 }, () => {
      const r = Math.random();
      if (r < .06) return { how: 'caught' };
      if (r < .09) return { how: 'runout', runs: 1, facing: r < .075 ? 'new' : 'stayed' };
      return [0, 1, 2, 3, 4, 6][Math.floor(Math.random() * 6)];
    });
    let last;
    for (let n = 1; n <= balls.length && !last?.s.done; n++) last = play({ balls: balls.slice(0, n) });
    const { s } = last;
    const sum = (list, key) => list.reduce((total, item) => total + item[key], 0);
    assert.equal(sum(s.batters, 'runs'), s.runs);
    assert.equal(sum(s.bowlers, 'runs'), s.runs);
    assert.equal(sum(s.batters, 'balls'), s.balls);
    assert.equal(sum(s.bowlers, 'balls'), s.balls);
    assert.equal(s.batters.filter((b) => b.out).length, s.wickets);
    assert.ok(s.done);
  }
});

test('overs and run rate are written the usual way', () => {
  assert.deepEqual([0, 5, 6, 50].map(oversText), ['0.0', '0.5', '1.0', '8.2']);
  assert.equal(runRate(86, 50), '10.32');
  assert.equal(runRate(0, 0), '0.00');
});
