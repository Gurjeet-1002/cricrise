const test = require('node:test');
const assert = require('node:assert/strict');
const { scoreCard, outText, statusText, shareText, scoreMatch, makeBall, waitingBatters, freeBowlers } = require('../score.js');

const team = (name) => ({ name, players: [1, 2, 3, 4].map((n) => ({ label: `${name[0]}${n}` })) });
function start(overs = 1) {
  const match = {
    overs, battingFirst: 0, teams: [team('Tigers'), team('Lions')], events: [],
    extras: { wide: { runs: 1, again: true }, noBall: { runs: 1, again: true }, freeHit: false },
  };
  const choose = () => {
    for (let s = scoreMatch(match).current; s.need; s = scoreMatch(match).current) {
      match.events.push({ type: s.need, player: (s.need === 'batter' ? waitingBatters(s, match) : freeBowlers(s, match))[0] });
    }
  };
  const ball = (runs, how = null, extras = null) => {
    const s = scoreMatch(match).current;
    match.events.push(makeBall(s, runs, how && { how, out: s.striker, fielder: 1, facing: null }, extras));
    choose();
  };
  const second = () => { match.events.push({ type: 'innings' }); choose(); };
  choose();
  return { match, ball, second };
}

test('dismissals are written the way scorecards write them', () => {
  const name = (p) => ['Raj', 'Vik'][p];
  const out = (how, fielder) => outText({ how, fielder, bowler: 0 }, name);
  assert.equal(out('bowled', null), 'b Raj');
  assert.equal(out('lbw', null), 'lbw b Raj');
  assert.equal(out('hitwicket', null), 'hit wicket b Raj');
  assert.equal(out('caught', 1), 'c Vik b Raj');
  assert.equal(out('caught', 0), 'c & b Raj');
  assert.equal(out('caught', null), 'caught b Raj');
  assert.equal(out('stumped', 1), 'st Vik b Raj');
  assert.equal(out('stumped', null), 'stumped b Raj');
  assert.equal(out('runout', 1), 'run out (Vik)');
  assert.equal(out('runout', null), 'run out');
});

test('the card lists batters, extras, wickets, and bowlers', () => {
  const { match, ball } = start();
  ball(4);
  ball(0, null, { type: 'wide', ran: 0 });
  ball(0, 'caught');
  const [n] = scoreCard(match);
  assert.deepEqual([n.team, n.score, n.overs, n.extras, n.extrasText], ['Tigers', '5/1', '0.2', 1, 'wd 1']);
  assert.deepEqual(n.batters[0], { name: 'T1', how: 'c L2 b L1', out: true, runs: 4, balls: 2, fours: 1, sixes: 0, strikeRate: '200.0' });
  assert.equal(n.batters[1].how, 'batting');
  assert.equal(n.batters[1].strikeRate, '-');
  assert.deepEqual([n.waitingTitle, n.waiting], ['Yet to bat', ['T4']]);
  assert.deepEqual(n.falls, ['5/1 T1 (0.2)']);
  assert.deepEqual(n.bowlers, [{ name: 'L1', overs: '0.2', maidens: 0, runs: 5, wickets: 1, economy: '15.00' }]);
});

test('the words change once an innings is over', () => {
  const { match, ball } = start();
  assert.equal(statusText(match), 'Tigers are batting');
  for (let i = 0; i < 6; i++) ball(0);
  const [n] = scoreCard(match);
  assert.deepEqual([n.batters[0].how, n.waitingTitle], ['not out', 'Did not bat']);
  assert.equal(statusText(match), 'Lions need 1 to win');
});

test('the shared message has the result and both innings', () => {
  const { match, ball, second } = start();
  for (let i = 0; i < 6; i++) ball(0);
  second();
  assert.equal(statusText(match), 'Lions need 1 run from 6 balls');
  ball(6);
  const text = shareText(match);
  assert.match(text, /^\*Tigers vs Lions\*\nLions won by 3 wickets, with 5 balls left\n/);
  assert.match(text, /\*Tigers 0\/0\* \(1\.0 overs\)/);
  assert.match(text, /L1 6 \(1\) not out/);
  assert.match(text, /_Bowling_\nT1 0\/6 \(0\.1\)/);
});

test('a card with no balls bowled still works', () => {
  const { match } = start();
  match.events = [];
  assert.equal(scoreCard(match)[0].waiting.length, 4);
  assert.ok(shareText(match));
});
