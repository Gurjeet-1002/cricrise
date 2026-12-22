// Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const { newDraft, readDraft, checkDraft } = require('../match.js');

const ready = (changes = {}) => ({ ...newDraft(), tossWinner: 0, decision: 'bat', ...changes });

test('blank names get defaults', () => {
  const { match } = checkDraft(ready());
  assert.deepEqual(match.teams.map((t) => t.name), ['Team A', 'Team B']);
  assert.equal(match.teams[0].players.length, 11);
  assert.equal(match.teams[1].players[10], 'Player 11');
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

test('player names must differ within a team, but only among those playing', () => {
  const draft = ready({ size: 6 });
  draft.teams[1].players[0] = 'Aman';
  draft.teams[0].players[0] = 'Aman';
  assert.ok(checkDraft(draft).match);
  draft.teams[0].players[8] = 'Aman';
  assert.ok(checkDraft(draft).match);
  draft.teams[0].players[1] = 'aman';
  assert.ok(checkDraft(draft).errors.players0);
  draft.teams[0].players[1] = 'Player 3';
  assert.ok(checkDraft(draft).errors.players0);
});

test('custom overs must be a whole number from 1 to 50', () => {
  const overs = (customOvers) => checkDraft(ready({ overs: 'custom', customOvers }));
  for (const bad of ['', '0', '51', '-5', '2.5', 'abc']) assert.ok(overs(bad).errors.overs, bad);
  assert.equal(overs('1').match.overs, 1);
  assert.equal(overs(' 50 ').match.overs, 50);
});

test('a saved draft comes back, and a damaged one is safe', () => {
  const draft = ready({ size: 7, overs: 'custom', customOvers: '8' });
  draft.teams[0].name = 'Tigers';
  assert.deepEqual(readDraft(JSON.stringify(draft)), draft);
  for (const bad of [null, '', '{', 'null', '5', '{"teams":7,"size":99,"overs":3,"tossWinner":"x"}']) {
    assert.deepEqual(readDraft(bad), newDraft());
  }
});
