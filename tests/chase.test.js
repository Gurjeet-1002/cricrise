const test = require('node:test');
const assert = require('node:assert/strict');
const { scoreMatch, resultText, needText, makeBall, waitingBatters, freeBowlers } = require('../score.js');

// Plays two innings. Numbers are runs, 'W' is a wicket, and 'Wd' is a wide.
function play(first, second, { size = 11, overs = 1, battingFirst = 0 } = {}) {
  const team = (name) => ({ name, players: Array.from({ length: size }, (_, i) => ({ label: `P${i}` })) });
  const match = {
    overs, battingFirst, teams: [team('Tigers'), team('Lions')], events: [],
    extras: { wide: { runs: 1, again: true }, noBall: { runs: 1, again: true }, freeHit: false },
  };
  const now = () => scoreMatch(match).current;
  const choose = () => {
    for (let s = now(); s.need; s = now()) {
      match.events.push({ type: s.need, player: (s.need === 'batter' ? waitingBatters(s, match) : freeBowlers(s, match))[0] });
    }
  };
  const bat = (balls) => {
    choose();
    for (const ball of balls) {
      const s = now();
      assert.equal(s.done, null, 'the innings ended early');
      match.events.push(makeBall(s, Number(ball) || 0,
        ball === 'W' ? { how: 'bowled', out: s.striker, fielder: null, facing: null } : null,
        ball === 'Wd' ? { type: 'wide', ran: 0 } : null));
      choose();
    }
  };
  bat(first);
  if (second) {
    match.events.push({ type: 'innings' });
    bat(second);
  }
  const score = scoreMatch(match);
  return { match, score, text: score.result && resultText(match, score.result) };
}
const TEN = [4, 4, 2, 0, 0, 0];

test('the other team bats second, starting from nothing', () => {
  const { score } = play(TEN, []);
  assert.deepEqual([score.innings.length, score.chasing, score.target, score.result], [2, true, 11, null]);
  assert.deepEqual([score.current.batting, score.current.runs, score.current.balls], [1, 0, 0]);
  assert.equal(score.innings[0].runs, 10);
  assert.equal(play(TEN, [], { battingFirst: 1 }).score.current.batting, 0);
});

test('the match has no result after one innings', () => {
  const { score } = play(TEN);
  assert.deepEqual([score.chasing, score.result, score.current.done], [false, null, 'overs']);
});

test('the chase ends the moment the target is reached', () => {
  const { score, text } = play(TEN, [6, 6]);
  assert.equal(score.current.done, 'chased');
  assert.equal(score.current.runs, 12);
  assert.equal(text, 'Lions won by 10 wickets, with 4 balls left');
});

test('a wide can win the match', () => {
  assert.equal(play(TEN, [6, 4, 0, 0, 0, 'Wd']).text, 'Lions won by 10 wickets, with 1 ball left');
});

test('a win off the last ball has no balls left', () => {
  assert.equal(play(TEN, [6, 'W', 0, 0, 4, 1]).text, 'Lions won by 9 wickets');
});

test('the team batting first wins when the overs or wickets run out', () => {
  assert.equal(play(TEN, [6, 0, 0, 0, 0, 3]).text, 'Tigers won by 1 run');
  assert.equal(play(TEN, [2, 'W', 'W'], { size: 3 }).text, 'Tigers won by 8 runs');
});

test('level scores are a tie', () => {
  assert.equal(play(TEN, [6, 4, 0, 0, 0, 0]).text, 'Match tied');
  assert.equal(play(TEN, [6, 4, 'W'], { size: 2 }).text, 'Match tied');
});

test('winning by one wicket is written properly', () => {
  assert.equal(play(TEN, ['W', 6, 6], { size: 3 }).text, 'Lions won by 1 wicket, with 3 balls left');
});

test('runs needed counts down', () => {
  const { match, score } = play(TEN, [6, 4]);
  assert.equal(needText(match, score.current), 'Lions need 1 run from 4 balls');
});

test('undo goes back from the second innings to the first', () => {
  const { match } = play(TEN, [6]);
  while (match.events.at(-1).type !== 'innings') match.events.pop();
  match.events.pop();
  assert.deepEqual(scoreMatch(match), play(TEN).score);
});

test('undoing the winning runs reopens the match', () => {
  const { match } = play(TEN, [6, 6]);
  match.events.pop();
  const { result, current } = scoreMatch(match);
  assert.deepEqual([result, current.runs, current.need], [null, 6, null]);
});
