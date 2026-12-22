// Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const { newDraft, readDraft, sameNames, checkDraft, flipCoin, coinWinner } = require('../match.js');

const ready = (changes = {}) => ({ ...newDraft(), tossWinner: 0, decision: 'bat', ...changes });

test('blank names get defaults', () => {
  const { match } = checkDraft(ready());
  assert.deepEqual(match.teams.map((t) => t.name), ['Team A', 'Team B']);
  assert.equal(match.teams[0].players.length, 11);
  assert.equal(match.teams[1].players[10].label, 'Player 11');
  assert.equal(match.overs, 10);
});

test('the toss decides who bats first', () => {
  const first = (tossWinner, decision) => checkDraft(ready({ tossWinner, decision })).match.battingFirst;
  assert.deepEqual([first(0, 'bat'), first(0, 'bowl'), first(1, 'bat'), first(1, 'bowl')], [0, 1, 1, 0]);
});

test('the toss must be complete', () => {
  assert.match(checkDraft(newDraft()).errors.toss, /who won/);
  assert.match(checkDraft(ready({ decision: null })).errors.toss, /Team A will bat or bowl/);
});

test('team names must differ, ignoring capitals and spaces', () => {
  const draft = ready();
  draft.teams[0].name = 'Tigers';
  draft.teams[1].name = ' tigers ';
  assert.ok(checkDraft(draft).errors.teams);
  draft.teams[0].name = 'Team B';
  draft.teams[1].name = '';
  assert.ok(checkDraft(draft).errors.teams);
});

test('teammates with the same name need different numbers', () => {
  const draft = ready({ size: 6 });
  const [team] = draft.teams;
  team.name = 'Tigers';
  team.players[0] = 'Aman';
  team.players[8] = 'Aman';
  assert.ok(checkDraft(draft).match, 'only players in the match count');

  team.players[1] = ' aman ';
  assert.deepEqual(sameNames(draft, 0), [{ name: 'Aman', players: [0, 1] }]);
  assert.match(checkDraft(draft).errors.players0, /Give each Aman in Tigers a number/);
  team.numbers[0] = '7';
  assert.match(checkDraft(draft).errors.players0, /Give each/);
  for (const same of ['7', '07']) {
    team.numbers[1] = same;
    assert.match(checkDraft(draft).errors.players0, /different number/);
  }
  team.numbers[1] = 'x';
  assert.match(checkDraft(draft).errors.players0, /Give each/);
  team.numbers[1] = '18';
  const { players } = checkDraft(draft).match.teams[0];
  assert.deepEqual(players.slice(0, 3).map((p) => p.label), ['Aman (7)', 'aman (18)', 'Player 3']);
});

test('a typed name can match a default one', () => {
  const draft = ready();
  draft.teams[1].players[0] = 'Player 3';
  assert.ok(checkDraft(draft).errors.players1);
});

test('opponents with the same name get their team name', () => {
  const draft = ready();
  draft.teams[0].name = 'Tigers';
  draft.teams[1].name = 'Lions';
  draft.teams[0].players[0] = 'Aman';
  draft.teams[1].players[4] = 'AMAN';
  let { teams } = checkDraft(draft).match;
  assert.equal(teams[0].players[0].label, 'Aman (Tigers)');
  assert.equal(teams[1].players[4].label, 'AMAN (Lions)');
  assert.equal(teams[0].players[1].label, 'Player 2');

  draft.teams[0].players[1] = 'Aman';
  draft.teams[0].numbers[0] = '7';
  draft.teams[0].numbers[1] = '18';
  ({ teams } = checkDraft(draft).match);
  assert.deepEqual(teams[0].players.slice(0, 2).map((p) => p.label), ['Aman (Tigers, 7)', 'Aman (Tigers, 18)']);
  assert.equal(teams[1].players[4].label, 'AMAN (Lions)');
});

test('custom overs must be a whole number from 1 to 50', () => {
  const overs = (customOvers) => checkDraft(ready({ overs: 'custom', customOvers }));
  for (const bad of ['', '0', '51', '-5', '2.5', 'abc']) assert.ok(overs(bad).errors.overs, bad);
  assert.equal(overs('1').match.overs, 1);
  assert.equal(overs(' 50 ').match.overs, 50);
});

test('white ball has one innings each, and a Test has two with no over limit', () => {
  const white = checkDraft(ready({ overs: '20' })).match;
  assert.deepEqual([white.type, white.innings, white.overs], ['white', 1, 20]);
  const long = checkDraft(ready({ type: 'test', overs: 'custom', customOvers: '' })).match;
  assert.deepEqual([long.type, long.innings, long.overs], ['test', 2, null]);
});

test('the teams decide what a wide and a no-ball are worth', () => {
  const standard = { runs: 1, again: true };
  assert.deepEqual(checkDraft(ready()).match.extras, { wide: standard, noBall: standard, freeHit: false });
  const { extras } = checkDraft(ready({ wideRuns: '0', noBallRuns: '2', noBallAgain: 'no' })).match;
  assert.deepEqual(extras, { wide: { runs: 0, again: true }, noBall: { runs: 2, again: false }, freeHit: false });
  assert.equal(checkDraft(ready({ freeHit: 'yes' })).match.extras.freeHit, true);
  assert.equal(checkDraft(ready({ freeHit: 'yes', type: 'test' })).match.extras.freeHit, false);
});

test('a saved draft comes back, and a damaged one is safe', () => {
  const draft = ready({ size: 7, overs: 'custom', customOvers: '8', type: 'test', wideRuns: '2', noBallAgain: 'no' });
  draft.teams[0].name = 'Tigers';
  assert.deepEqual(readDraft(JSON.stringify(draft)), draft);
  for (const bad of [null, '', '{', 'null', '5', '{"teams":7,"size":99,"overs":3,"tossWinner":"x","type":"x","wideRuns":9}']) {
    assert.deepEqual(readDraft(bad), newDraft());
  }
});

test('a draft saved before numbers existed still loads', () => {
  const old = ready();
  old.teams[0].players[0] = 'Aman';
  for (const team of old.teams) delete team.numbers;
  const draft = readDraft(JSON.stringify(old));
  assert.equal(draft.teams[0].players[0], 'Aman');
  assert.equal(draft.teams[0].numbers.length, 11);
});

test('a correct call wins the toss, and a wrong call loses it', () => {
  assert.equal(coinWinner(0, 'heads', 'heads'), 0);
  assert.equal(coinWinner(0, 'heads', 'tails'), 1);
  assert.equal(coinWinner(1, 'tails', 'tails'), 1);
  assert.equal(coinWinner(1, 'tails', 'heads'), 0);
});

test('the coin is fair', () => {
  let heads = 0;
  for (let i = 0; i < 100000; i++) if (flipCoin() === 'heads') heads++;
  assert.ok(heads > 49000 && heads < 51000, `${heads} heads in 100,000 flips`);
});
