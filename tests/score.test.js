const test = require('node:test');
const assert = require('node:assert/strict');
const { scoreInnings, makeBall, possibleWickets, lastWicket, waitingBatters, freeBowlers, oversText, runRate } = require('../score.js');

// Plays a short script: numbers are runs, and objects are wickets ({ how }) or extras ({ type, ran }).
// New batters and bowlers are chosen in order unless the script says otherwise.
const RULES = { wide: { runs: 1, again: true }, noBall: { runs: 1, again: true }, freeHit: false };
function play({ size = 11, overs = 10, balls = [], rules = RULES } = {}) {
  const team = () => ({ players: Array.from({ length: size }, (_, i) => ({ label: `P${i}` })) });
  const match = { overs, extras: rules, battingFirst: 0, teams: [team(), team()], events: [] };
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
    if (s.done) break;
    const { runs = 0, type, ran = 0, ...wicket } = typeof ball === 'number' ? { runs: ball } : ball;
    match.events.push(makeBall(s, runs, wicket.how ? { out: s.striker, fielder: null, facing: null, ...wicket } : null, type ? { type, ran } : null));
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
    const balls = Array.from({ length: 150 }, () => {
      const r = Math.random();
      if (r < .06) return { how: 'caught' };
      if (r < .09) return { how: 'runout', runs: 1, facing: r < .075 ? 'new' : 'stayed' };
      if (r < .15) return { type: 'wide', ran: Math.floor(Math.random() * 3) };
      if (r < .20) return { type: 'noball', runs: Math.floor(Math.random() * 5) };
      if (r < .23) return { type: 'noball', ran: 1 };
      if (r < .30) return { type: r < .27 ? 'bye' : 'legbye', ran: 1 + Math.floor(Math.random() * 4) };
      return [0, 1, 2, 3, 4, 6][Math.floor(Math.random() * 6)];
    });
    const { s } = play({ balls });
    const sum = (list, key) => list.reduce((total, item) => total + item[key], 0);
    const { wide, noball, bye, legbye } = s.extras;
    assert.equal(sum(s.batters, 'runs') + wide + noball + bye + legbye, s.runs);
    assert.equal(sum(s.bowlers, 'runs') + bye + legbye, s.runs);
    assert.equal(sum(s.batters, 'balls'), s.balls + sum(s.bowlers, 'noballs'));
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

test('a wide adds runs to the bowler but not a ball, and nobody faces it', () => {
  const { s } = play({ balls: [{ type: 'wide' }, { type: 'wide', ran: 1 }] });
  assert.deepEqual([s.runs, s.balls, s.extras.wide, s.striker], [3, 0, 3, 1]);
  assert.deepEqual([bowler(s, 0).runs, bowler(s, 0).balls, bowler(s, 0).wides], [3, 0, 2]);
  assert.equal(batter(s, 0).balls, 0);
  assert.equal(s.over.length, 2);
});

test('runs hit off a no-ball go to the batter', () => {
  const { s } = play({ balls: [{ type: 'noball', runs: 4 }] });
  assert.deepEqual([s.runs, s.balls, s.extras.noball], [5, 0, 1]);
  assert.deepEqual([batter(s, 0).runs, batter(s, 0).balls, batter(s, 0).fours], [4, 1, 1]);
  assert.equal(bowler(s, 0).runs, 5);
});

test('byes run off a no-ball are not charged to the bowler', () => {
  const { s } = play({ balls: [{ type: 'noball', ran: 1 }] });
  assert.deepEqual([s.runs, s.extras.noball, s.extras.bye, s.striker], [2, 1, 1, 1]);
  assert.equal(bowler(s, 0).runs, 1);
});

test('byes and leg byes count as a ball, but not for the batter or bowler', () => {
  const { s } = play({ balls: [{ type: 'bye', ran: 1 }, { type: 'legbye', ran: 2 }] });
  assert.deepEqual([s.runs, s.balls, s.extras.bye, s.extras.legbye, s.striker], [3, 2, 1, 2, 1]);
  assert.equal(batter(s, 0).runs + batter(s, 1).runs + bowler(s, 0).runs, 0);
  assert.deepEqual([batter(s, 0).balls, batter(s, 1).balls], [1, 1]);
});

test('an over with a wide still needs six proper balls', () => {
  const balls = [0, 0, 0, 0, 0, { type: 'wide' }];
  const before = play({ balls }).s;
  assert.deepEqual([before.balls, before.bowler], [5, 0]);
  const after = play({ balls: [...balls, 0] }).s;
  assert.deepEqual([after.balls, after.over.length, after.lastBowler, bowler(after, 0).maidens], [6, 7, 0, 0]);
});

test('a wide at the start of an over belongs to the new over', () => {
  const { s } = play({ balls: [0, 0, 0, 0, 0, 0, { type: 'wide' }, { type: 'wide' }, 1] });
  assert.deepEqual([s.over.length, s.balls, bowler(s, 1).runs], [3, 7, 3]);
});

test('byes do not spoil a maiden over', () => {
  const { s } = play({ balls: [0, 0, { type: 'bye', ran: 2 }, 0, 0, 0] });
  assert.equal(bowler(s, 0).maidens, 1);
});

test('the match\'s own rules decide what extras are worth', () => {
  const rules = { wide: { runs: 0, again: true }, noBall: { runs: 2, again: false } };
  const { s } = play({ rules, balls: [{ type: 'wide' }, { type: 'noball', runs: 1 }] });
  assert.deepEqual([s.runs, s.balls, s.extras.wide, s.extras.noball], [3, 1, 0, 2]);
  const last = play({ rules, overs: 1, balls: [0, 0, 0, 0, 0, { type: 'noball' }] }).s;
  assert.equal(last.done, 'overs');
});

test('the innings does not end on a wide', () => {
  const { s, match } = play({ overs: 1, balls: [0, 0, 0, 0, 0, { type: 'wide' }] });
  assert.equal(s.done, null);
  assert.equal(lastWicket(s, match), true);
  assert.equal(lastWicket(s, match, 'wide'), false);
});

test('only some wickets are possible on extras', () => {
  const { s } = play();
  assert.equal(possibleWickets(s).length, 6);
  assert.deepEqual(possibleWickets(s, 'wide'), ['runout', 'stumped', 'hitwicket']);
  assert.deepEqual(possibleWickets(s, 'noball'), ['runout']);
  assert.deepEqual(possibleWickets(s, 'bye'), ['runout']);
  const stumped = play({ balls: [{ type: 'wide', how: 'stumped' }] }).s;
  assert.deepEqual([stumped.runs, stumped.balls, stumped.wickets, stumped.striker, bowler(stumped, 0).wickets], [1, 0, 1, 2, 1]);
});

test('a free hit follows a no-ball and lasts until a proper ball', () => {
  const rules = { ...RULES, freeHit: true };
  const free = (...balls) => play({ rules, balls }).s.freeHit;
  assert.equal(free({ type: 'noball' }), true);
  assert.equal(free({ type: 'noball' }, { type: 'wide' }), true);
  assert.equal(free({ type: 'noball' }, 4), false);
  assert.equal(free({ type: 'noball' }, { type: 'noball' }), true);
  assert.deepEqual(possibleWickets(play({ rules, balls: [{ type: 'noball' }] }).s), ['runout']);
  assert.equal(play({ balls: [{ type: 'noball' }] }).s.freeHit, false);
});
