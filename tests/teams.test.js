const test = require('node:test');
const assert = require('node:assert/strict');
const { readTeams, putTeam, findTeam, isSaved, namedPlayers } = require('../match.js');

const team = (name, players = []) => ({ name, players: Array.from({ length: 11 }, (_, p) => players[p] || ''), numbers: Array(11).fill('') });

test('teams are kept in order, and saving the same name replaces the old one', () => {
  let teams = putTeam([], team('Tigers', ['Aman']));
  teams = putTeam(teams, team('Lions'));
  teams = putTeam(teams, team(' tigers ', ['Raj', 'Vik']));
  assert.deepEqual(teams.map((t) => t.name), ['Lions', 'tigers']);
  assert.equal(namedPlayers(teams[1]), 2);
});

test('renaming a team does not leave the old one behind', () => {
  const teams = putTeam(putTeam([], team('Tigers')), team('Royal Tigers'), 'Tigers');
  assert.deepEqual(teams.map((t) => t.name), ['Royal Tigers']);
});

test('a team counts as saved only while nothing has changed', () => {
  const teams = putTeam([], team('Tigers', ['Aman']));
  assert.equal(isSaved(teams, team('Tigers', ['Aman '])), true);
  assert.equal(isSaved(teams, team('Tigers', ['Raj'])), false);
  assert.equal(isSaved(teams, team('')), false);
  assert.equal(findTeam(teams, 'TIGERS').name, 'Tigers');
});

test('damaged saved teams are repaired or dropped', () => {
  assert.deepEqual(readTeams('not json'), []);
  assert.deepEqual(readTeams('{"a":1}'), []);
  const [only, ...rest] = readTeams(JSON.stringify([null, 5, { name: ' ' }, { name: 'Tigers', players: [7, 'Aman'] }]));
  assert.equal(rest.length, 0);
  assert.deepEqual([only.players.length, only.players[0], only.players[1], only.numbers.length], [11, '', 'Aman', 11]);
});
