const test = require('node:test');
const assert = require('node:assert/strict');
const { scoreMatch, makeBall, waitingBatters, freeBowlers } = require('../score.js');
const { bestPlayers, blockSize, overBlocks, ticks } = require('../stats.js');

const RULES = { wide: { runs: 1, again: true }, noBall: { runs: 1, again: true }, freeHit: false };
function start(size = 4) {
  const team = (name) => ({ name, players: Array.from({ length: size }, (_, i) => ({ label: `P${i}` })) });
  const match = { overs: 5, extras: RULES, battingFirst: 0, teams: [team('A'), team('B')], events: [] };
  const now = () => scoreMatch(match).current;
  const fill = () => { let s = now(); while (s.need) { match.events.push({ type: s.need, player: (s.need === 'batter' ? waitingBatters(s) : freeBowlers(s))[0] }); s = now(); } return s; };
  const ball = (runs, wicket = null, extras = null) => { const s = fill(); match.events.push(makeBall(s, runs, wicket && { out: s.striker, fielder: null, facing: null, ...wicket }, extras)); return now(); };
  return { match, now, fill, ball };
}

test('overs add up to the score, with extras and wickets in the right over', () => {
  const g = start();
  assert.deepEqual(g.now().overs, []);
  for (const r of [1, 0, 4]) g.ball(r);
  g.ball(0, null, { type: 'wide', ran: 1 });
  g.ball(0, { how: 'bowled' });
  g.ball(0); g.ball(2);
  g.ball(6);
  assert.deepEqual(g.now().overs, [{ runs: 9, wickets: 1, total: 9, down: 1, balls: 6 }, { runs: 6, wickets: 0, total: 15, down: 1, balls: 7 }]);
});

test('a batter retired out between overs counts in the over before', () => {
  const g = start();
  for (let i = 0; i < 6; i++) g.ball(0);
  g.match.events.push({ type: 'retire', player: g.now().striker, out: true });
  assert.equal(g.now().overs[0].wickets, 1);
  g.ball(1);
  assert.deepEqual(g.now().overs.map((o) => o.wickets), [1, 0]);
});

test('points for batting, bowling, and fielding', () => {
  const g = start();
  g.ball(4); g.ball(6); g.ball(1);
  g.ball(0, { how: 'caught', fielder: 2 });
  g.ball(0, { how: 'runout', fielder: 2 });
  const points = Object.fromEntries(bestPlayers(g.match).map((p) => [`${p.team}-${p.player}`, p.points]));
  assert.deepEqual(points, { '0-0': 14, '1-0': 20, '1-2': 20 });
  assert.deepEqual(bestPlayers(start().match), []);
});

test('points from both innings go to the same player', () => {
  const g = start(2);
  g.ball(4); g.ball(0, { how: 'bowled' });
  g.match.events.push({ type: 'innings' });
  g.ball(0, { how: 'bowled' });
  const [best] = bestPlayers(g.match);
  assert.deepEqual([best.team, best.player, best.points, best.runs, best.wickets], [0, 0, 25, 4, 1]);
});

test('long innings are grouped without losing runs', () => {
  assert.deepEqual([blockSize(20), blockSize(50), blockSize(51), blockSize(120)], [1, 1, 2, 5]);
  const overs = Array.from({ length: 12 }, (_, i) => ({ runs: i, wickets: i % 2 }));
  const blocks = overBlocks(overs, 5);
  assert.deepEqual(blocks.map((b) => [b.from, b.to]), [[1, 5], [6, 10], [11, 12]]);
  assert.equal(blocks.reduce((n, b) => n + b.runs, 0), 66);
});

test('axes use round numbers and always reach the top', () => {
  for (const max of [0, 1, 3, 7, 18, 36, 99, 250, 612]) {
    const list = ticks(max);
    assert.ok(list.length >= 2 && list.length <= 5 && list.at(-1) >= max, String(max));
  }
});
