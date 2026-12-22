const test = require('node:test');
const assert = require('node:assert/strict');
const { scoreMatch, resultText, statusText, scoreCard, makeBall, waitingBatters, freeBowlers, lastWicket } = require('../score.js');

// Plays a Test. Each innings is a list: numbers are runs, 'W' is a wicket, 'Wd' a wide,
// 'dec' a declaration, and 'draw' ends the match. 'follow' first means a follow-on.
function play(innings, size = 3) {
  const team = (name) => ({ name, players: Array.from({ length: size }, (_, i) => ({ label: `${name[0]}${i}` })) });
  const match = {
    type: 'test', overs: null, battingFirst: 0, teams: [team('Tigers'), team('Lions')], events: [],
    extras: { wide: { runs: 1, again: true }, noBall: { runs: 1, again: true }, freeHit: false },
  };
  innings.forEach((balls, i) => {
    if (i) match.events.push({ type: 'innings', ...(balls[0] === 'follow' && { followOn: true }) });
    for (const ball of balls.filter((b) => b !== 'follow')) {
      if (ball === 'dec' || ball === 'draw') {
        match.events.push({ type: ball === 'dec' ? 'declare' : 'draw' });
        continue;
      }
      let s = scoreMatch(match).current;
      for (; s.need; s = scoreMatch(match).current) {
        match.events.push({ type: s.need, player: (s.need === 'batter' ? waitingBatters(s, match) : freeBowlers(s, match))[0] });
      }
      assert.equal(s.done, null, 'the innings ended early');
      match.events.push(makeBall(s, Number(ball) || 0,
        ball === 'W' ? { how: 'bowled', out: s.striker, fielder: null, facing: null } : null,
        ball === 'Wd' ? { type: 'wide', ran: 0 } : null));
    }
  });
  const score = scoreMatch(match);
  return { match, score, status: statusText(match), text: score.result && resultText(match, score.result) };
}
const OUT = ['W', 'W'];
const sixes = (n) => Array(n).fill(6);

test('a Test innings has no over limit', () => {
  const { match, score } = play([['Wd', ...Array(400).fill(0)]]);
  assert.deepEqual([score.current.balls, score.current.done], [400, null]);
  assert.equal(lastWicket(score.current, match), false);
});

test('teams take turns, and the fourth innings has a target', () => {
  const { score, status } = play([[6, 6, ...OUT], [4, ...OUT], [4, ...OUT], []]);
  assert.deepEqual(score.innings.map((s) => s.batting), [0, 1, 0, 1]);
  assert.deepEqual([score.chasing, score.target], [true, 13]);
  assert.equal(status, 'Lions need 13 runs to win');
});

test('winning, losing, and tying the chase', () => {
  const start = [[6, 6, ...OUT], [4, ...OUT], [4, ...OUT]];
  assert.equal(play([...start, [6, 6, 1]]).text, 'Lions won by 2 wickets');
  assert.equal(play([...start, [6, ...OUT]]).text, 'Tigers won by 6 runs');
  assert.equal(play([...start, [6, 6, ...OUT]]).text, 'Match tied');
});

test('a declaration ends the innings with wickets left', () => {
  const { match, score, status } = play([[6, 6, 'dec']]);
  assert.deepEqual([score.current.done, score.result, status], ['declared', null, 'Tigers made 12/0 dec']);
  assert.equal(scoreCard(match)[0].score, '12/0 dec');
});

test('a team can lose by an innings', () => {
  assert.equal(play([[4, ...OUT], [6, 6, 6, ...OUT], [6, 6, ...OUT]]).text, 'Lions won by an innings and 2 runs');
  const level = play([[4, ...OUT], [6, 6, ...OUT], [4, 4, ...OUT]]).score;
  assert.deepEqual([level.result, level.target], [null, 1]);
});

test('the follow-on needs a lead of 75', () => {
  assert.equal(play([[...sixes(12), 3, 'dec'], [...OUT]]).score.canFollowOn, true);
  assert.equal(play([[...sixes(12), 2, 'dec'], [...OUT]]).score.canFollowOn, false);
  assert.equal(play([[...sixes(13), 'dec'], [6]]).score.canFollowOn, false);
});

test('after a follow-on the same team bats again, then the other team chases', () => {
  const first = [...sixes(13), 'dec'];
  const lost = play([first, OUT, ['follow', 6, ...OUT]]);
  assert.deepEqual(lost.score.innings.map((s) => s.batting), [0, 1, 1]);
  assert.equal(lost.text, 'Tigers won by an innings and 72 runs');
  const { score } = play([first, OUT, ['follow', ...sixes(14), ...OUT], []]);
  assert.deepEqual([score.current.batting, score.target], [0, 7]);
});

test('leads and trails are worked out over all innings', () => {
  assert.equal(play([[6, ...OUT], [4]]).status, 'Lions trail by 2 runs');
  assert.equal(play([[6, ...OUT], [6]]).status, 'Scores are level');
  assert.equal(play([[6, ...OUT], [4, ...OUT], [1]]).status, 'Tigers lead by 3 runs');
  assert.equal(play([[6, ...OUT], [4, ...OUT], [1, ...OUT]]).status, 'Lions need 4 to win');
});

test('a draw ends the match at any point, and undo reopens it', () => {
  const { match, score, text } = play([[6, ...OUT], [4, 'draw']]);
  assert.deepEqual([text, score.current.need, score.current.done], ['Match drawn', null, 'drawn']);
  match.events.pop();
  assert.equal(scoreMatch(match).result, null);
});

test('the scorecard names each innings', () => {
  const { match } = play([[6, ...OUT], [4, ...OUT], [1]]);
  assert.deepEqual(scoreCard(match).map((n) => `${n.team} ${n.which}`), ['Tigers 1st innings', 'Lions 1st innings', 'Tigers 2nd innings']);
});
