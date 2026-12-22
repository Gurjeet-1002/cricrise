const test = require('node:test');
const assert = require('node:assert/strict');
const { scoreMatch, scoreCard, resultText, shareText, makeBall, lastWicket, waitingBatters, yetToBat, freeBowlers, ballsThisOver } = require('../score.js');
const { newDraft, checkDraft, renameTeam } = require('../match.js');
const { CALLS, callText } = require('../calls.js');

function start({ size = 4, overs = 5, names = [[], []] } = {}) {
  const draft = newDraft();
  Object.assign(draft, { size, overs: 'custom', customOvers: String(overs), tossWinner: 0, decision: 'bat' });
  names.forEach((list, t) => list.forEach((name, p) => { draft.teams[t].players[p] = name; }));
  const match = { ...checkDraft(draft).match, events: [] };
  const now = () => scoreMatch(match).current;
  const add = (event) => { match.events.push(event); return now(); };
  const fill = () => {
    let s = now();
    while (s.need) s = add({ type: s.need, player: (s.need === 'batter' ? waitingBatters(s) : freeBowlers(s))[0] });
    return s;
  };
  const ball = (runs, wicket) => { add(makeBall(fill(), runs, wicket && { fielder: null, facing: null, out: now().striker, ...wicket })); return fill(); };
  const join = (t, name = '', number = '') => {
    const { players } = match.teams[t];
    const { teams, error } = renameTeam(match, t, { name: '', players: [...players.map((p) => p.name), name], numbers: [...players.map((p) => p.number || ''), number] });
    if (error) return error;
    match.teams = teams;
    return add({ type: 'join', team: t, player: players.length });
  };
  fill();
  return { match, now, add, fill, ball, join };
}
const batter = (s, p) => s.batters.find((b) => b.player === p);
const bowler = (s, p) => s.bowlers.find((b) => b.player === p);

test('swapping the strike changes who faces, and undo puts it back', () => {
  const g = start();
  assert.equal(g.add({ type: 'swap' }).striker, 1);
  assert.equal(batter(g.ball(4), 1).runs, 4);
  g.match.events.splice(-2);
  assert.equal(g.now().striker, 0);
});

test('correcting the bowler moves every ball of the over, and undo puts them back', () => {
  const g = start();
  g.ball(4); g.ball(0, { how: 'bowled' });
  const s = g.add({ type: 'bowler', player: 2, fix: true });
  assert.deepEqual([s.bowlers.length, bowler(s, 2).runs, bowler(s, 2).wickets, bowler(s, 2).balls, s.bowler], [1, 4, 1, 2, 2]);
  assert.equal(s.batters.find((b) => b.out).out.bowler, 2);
  assert.ok(s.log.every((b) => b.bowler === 2));
  g.match.events.pop();
  assert.equal(bowler(g.now(), 0).runs, 4);
});

test('correcting the bowler leaves earlier overs alone', () => {
  const g = start();
  for (let i = 0; i < 7; i++) g.ball(1);
  const s = g.add({ type: 'bowler', player: 3, fix: true });
  assert.deepEqual(s.bowlers.map((b) => [b.player, b.balls]), [[0, 6], [3, 1]]);
});

test('a new bowler can finish the over, and neither bowls the next one', () => {
  const g = start();
  for (let i = 0; i < 3; i++) g.ball(0);
  assert.equal(ballsThisOver(g.now()), 3);
  assert.ok(!freeBowlers(g.now()).includes(0));
  g.add({ type: 'bowler', player: 1 });
  assert.equal(ballsThisOver(g.now()), 0);
  for (let i = 0; i < 2; i++) g.ball(0);
  const s = g.add(makeBall(g.now(), 0));
  assert.equal(s.need, 'bowler');
  assert.deepEqual([bowler(s, 0).balls, bowler(s, 1).balls, bowler(s, 0).maidens + bowler(s, 1).maidens], [3, 3, 0]);
  assert.deepEqual(freeBowlers(s), [2, 3]);
});

test('the bowler of the last over is not offered mid-over, and tiny teams never get stuck', () => {
  const g = start({ size: 2 });
  for (let i = 0; i < 7; i++) g.ball(0);
  assert.deepEqual(freeBowlers(g.now()), []);
  const h = start({ size: 2 });
  h.ball(0); h.add({ type: 'bowler', player: 1 });
  for (let i = 0; i < 4; i++) h.ball(0);
  const s = h.add(makeBall(h.now(), 0));
  assert.deepEqual(freeBowlers(s), [0]);
});

test('retired hurt is not a wicket, and the batter can come back with their runs', () => {
  const g = start();
  g.ball(4);
  let s = g.add({ type: 'retire', player: 0, out: false });
  assert.deepEqual([s.need, s.wickets, s.striker, s.nonStriker], ['batter', 0, null, 1]);
  assert.deepEqual([waitingBatters(s), yetToBat(s)], [[2, 3, 0], [2, 3]]);
  g.fill();
  assert.equal(scoreCard(g.match)[0].batters[0].how, 'retired hurt');
  assert.deepEqual(scoreCard(g.match)[0].waiting, ['Player 4']);
  g.ball(0, { how: 'bowled' });
  g.ball(0, { how: 'bowled' });
  s = g.now();
  assert.deepEqual([s.done, s.wickets, s.striker], [null, 2, 0]);
  assert.ok(lastWicket(s, g.match, null));
  s = g.ball(6);
  assert.deepEqual([batter(s, 0).runs, s.batters.length], [10, 4]);
  assert.equal(g.ball(0, { how: 'bowled' }).done, 'all out');
});

test('the non-striker can retire too', () => {
  const g = start();
  g.add({ type: 'retire', player: 1, out: false });
  const s = g.fill();
  assert.deepEqual([s.striker, s.nonStriker], [0, 2]);
});

test('an innings can end when only hurt batters are left', () => {
  const g = start({ size: 3 });
  g.ball(2);
  g.add({ type: 'retire', player: 0, out: false }); g.fill();
  let s = g.add(makeBall(g.now(), 0, { how: 'bowled', out: 2, fielder: null, facing: null }));
  assert.deepEqual([s.need, yetToBat(s), waitingBatters(s)], ['batter', [], [0]]);
  s = g.add({ type: 'close' });
  assert.deepEqual([s.done, s.need, scoreMatch(g.match).target], ['closed', null, 3]);
  assert.match(callText(g.match, scoreMatch(g.match), CALLS.en), /End of the innings/);
});

test('retired out is a wicket, but not the bowler\'s', () => {
  const g = start({ size: 3 });
  let s = g.add({ type: 'retire', player: 0, out: true });
  assert.deepEqual([s.wickets, bowler(s, 0).wickets, s.falls.length], [1, 0, 1]);
  assert.deepEqual(waitingBatters(s), [2]);
  assert.equal(scoreCard(g.match)[0].batters[0].how, 'retired out');
  assert.match(shareText(g.match), /retired out/);
  g.fill();
  s = g.add({ type: 'retire', player: 1, out: true });
  assert.equal(s.done, 'all out');
});

test('fixes in the middle of an innings are silent', () => {
  const g = start();
  for (const event of [{ type: 'swap' }, { type: 'bowler', player: 1, fix: true }, { type: 'retire', player: 0, out: true }]) {
    g.add(event);
    assert.equal(callText(g.match, scoreMatch(g.match), CALLS.en), '');
  }
});

test('a late player can bat and bowl, and adds a wicket', () => {
  const g = start({ size: 3 });
  g.ball(0, { how: 'bowled' });
  g.join(0, 'Raj');
  g.join(1);
  assert.deepEqual(waitingBatters(g.now()), [3]);
  assert.ok(freeBowlers(g.now()).includes(3));
  assert.deepEqual([g.match.teams[0].players[3].label, g.match.teams[1].players[3].label], ['Raj', 'Player 4']);
  assert.equal(g.ball(0, { how: 'bowled' }).done, null);
  assert.equal(g.ball(0, { how: 'bowled' }).done, 'all out');
});

test('a late player does not reopen an innings that has ended', () => {
  const g = start({ size: 2 });
  g.ball(1); g.add(makeBall(g.now(), 0, { how: 'bowled', out: 1, fielder: null, facing: null }));
  g.join(0, 'Raj');
  g.join(1, 'Vik');
  assert.equal(g.now().done, 'all out');
  assert.deepEqual(scoreCard(g.match)[0].waiting, []);
  g.add({ type: 'innings' }); g.fill();
  assert.deepEqual([g.now().size, g.now().bowlingSize, scoreMatch(g.match).innings[0].done], [3, 3, 'all out']);
  g.ball(0, { how: 'bowled' });
  assert.equal(g.now().done, null);
  g.add(makeBall(g.now(), 2));
  assert.equal(resultText(g.match, scoreMatch(g.match).result), 'Team B won by 1 wicket, with 28 balls left');
});

test('names can be corrected without touching the score', () => {
  const g = start({ names: [['Aman', 'Raj'], ['Vik']] });
  g.ball(4);
  g.match.teams[0].players[0].left = true;
  const change = (t, players, numbers = [], name = '') => renameTeam(g.match, t, { name, players, numbers: players.map((_, p) => numbers[p] || '') });
  const { teams } = change(0, ['Amandeep', 'Raj', '', ''], [], ' Royal  Tigers ');
  assert.deepEqual([teams[0].name, teams[0].players[0].label, teams[0].players[2].label, teams[0].players[0].left], ['Royal Tigers', 'Amandeep', 'Player 3', true]);
  assert.match(change(0, ['Raj', 'Raj', '', '']).error, /Give each Raj/);
  assert.equal(change(0, ['Raj', 'Raj', '', ''], ['1', '2']).teams[0].players[1].label, 'Raj (2)');
  assert.deepEqual(change(0, ['Vik', 'Raj', '', '']).teams.map((t) => t.players[0].label), ['Vik (Team A)', 'Vik (Team B)']);
  assert.match(change(0, ['Aman', 'Raj', '', ''], [], 'team b').error, /different names/);
  assert.equal(g.now().runs, 4);
});
