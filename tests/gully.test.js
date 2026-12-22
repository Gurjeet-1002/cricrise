const test = require('node:test');
const assert = require('node:assert/strict');
const { scoreMatch, scoreCard, scoreInnings, resultText, makeBall, possibleWickets, lastWicket, wicketsLeft, waitingBatters, freeBowlers } = require('../score.js');
const { newDraft, readDraft, checkDraft } = require('../match.js');

function start({ size = 3, overs = 5, ...rules } = {}) {
  const draft = { ...newDraft(), size, overs: 'custom', customOvers: String(overs), tossWinner: 0, decision: 'bat', ...rules };
  const match = { ...checkDraft(draft).match, events: [] };
  const now = () => scoreMatch(match).current;
  const add = (event) => { match.events.push(event); return now(); };
  const fill = () => {
    let s = now();
    while (s.need) s = add({ type: s.need, player: (s.need === 'batter' ? waitingBatters(s) : freeBowlers(s))[0] });
    return s;
  };
  const ball = (runs, how, more) => { const s = fill(); add(makeBall(s, runs, how ? { how, out: s.striker, fielder: null, facing: null, ...more } : null)); return fill(); };
  return { match, now, add, fill, ball };
}
const LAST = { lastMan: 'yes' };

test('the rules start switched off, and a saved setup keeps them', () => {
  const ready = { ...newDraft(), tossWinner: 0, decision: 'bat' };
  assert.deepEqual(checkDraft(ready).match.rules, { lastMan: false, oneTip: false, lbw: true });
  const saved = readDraft(JSON.stringify({ ...ready, lastMan: 'yes', oneTip: 'yes', lbw: 'no' }));
  assert.deepEqual(checkDraft(saved).match.rules, { lastMan: true, oneTip: true, lbw: false });
});

test('LBW and one tip follow the rules, and old matches keep LBW', () => {
  assert.ok(!possibleWickets(start().fill()).includes('onetip'));
  assert.ok(possibleWickets(start({ oneTip: 'yes' }).fill()).includes('onetip'));
  assert.ok(!possibleWickets(start({ lbw: 'no' }).fill()).includes('lbw'));
  const old = start().match;
  delete old.rules;
  assert.ok(possibleWickets(scoreInnings(old)).includes('lbw'));
});

test('a one-tip catch is the bowler\'s wicket', () => {
  const g = start({ oneTip: 'yes' });
  const s = g.ball(0, 'onetip', { fielder: 1 });
  assert.equal(s.bowlers[0].wickets, 1);
  assert.equal(scoreCard(g.match)[0].batters[0].how, 'c Player 2 b Player 1 (one tip)');
});

test('without the rule, the innings ends with one batter left', () => {
  const g = start();
  g.ball(0, 'bowled');
  assert.equal(g.ball(0, 'bowled').done, 'all out');
});

test('the last man bats alone and keeps the strike', () => {
  const g = start(LAST);
  g.ball(0, 'bowled');
  assert.ok(lastWicket(g.now(), g.match, null));
  let s = g.ball(0, 'bowled');
  assert.deepEqual([s.done, s.need, s.alone, s.striker, s.nonStriker, wicketsLeft(s)], [null, null, true, 1, null, 1]);
  for (const runs of [1, 2, 3, 1, 0, 1, 1]) s = g.ball(runs);
  assert.deepEqual([s.striker, s.nonStriker, s.batters.find((b) => b.player === 1).runs], [1, null, 9]);
  s = g.ball(0, 'bowled');
  assert.deepEqual([s.done, s.wickets], ['all out', 3]);
  g.match.events.pop();
  assert.equal(g.now().alone, true);
});

test('a run out leaves whoever is not out', () => {
  for (const stays of [0, 2]) {
    const g = start(LAST);
    g.ball(0, 'bowled');
    const s0 = g.now();
    const out = [s0.striker, s0.nonStriker][stays ? 1 : 0];
    const s = g.ball(1, 'runout', { out });
    assert.deepEqual([s.alone, s.striker, s.nonStriker], [true, [s0.striker, s0.nonStriker][stays ? 0 : 1], null]);
  }
});

test('the last man can win, and the margin counts them', () => {
  const g = start(LAST);
  for (let i = 0; i < 3; i++) g.ball(0, 'bowled');
  assert.equal(g.now().done, 'all out');
  g.add({ type: 'innings' });
  g.ball(0, 'bowled'); g.ball(0, 'bowled');
  const s = g.fill();
  g.add(makeBall(s, 1));
  assert.match(resultText(g.match, scoreMatch(g.match).result), /^Team B won by 1 wicket,/);
});

test('a hurt batter can come back, or leave the last man alone', () => {
  const g = start({ ...LAST, size: 4 });
  g.fill();
  g.add({ type: 'retire', player: 0, out: false }); g.fill();
  g.ball(0, 'bowled');
  let s = g.add(makeBall(g.now(), 0, { how: 'bowled', out: g.now().striker, fielder: null, facing: null }));
  assert.deepEqual([s.need, waitingBatters(s)], ['batter', [0]]);
  const back = scoreInnings(g.match, [...g.match.events, { type: 'batter', player: 0 }]);
  assert.deepEqual([back.need, back.alone], [null, false]);
  s = g.add({ type: 'close' });
  assert.deepEqual([s.done, s.need, s.alone], [null, null, true]);
  s = g.add(makeBall(s, 0, { how: 'bowled', out: s.striker, fielder: null, facing: null }));
  assert.deepEqual([s.done, s.need], ['all out', null]);
});

test('the last man can retire', () => {
  const g = start({ ...LAST, size: 2 });
  g.ball(0, 'bowled');
  const hurt = scoreInnings(g.match, [...g.match.events, { type: 'retire', player: 1, out: false }]);
  assert.deepEqual([hurt.need, hurt.done], ['batter', null]);
  const events = [...g.match.events, { type: 'retire', player: 1, out: false }];
  assert.equal(scoreInnings(g.match, [...events, { type: 'close' }]).done, 'closed');
  assert.equal(scoreInnings(g.match, [...events, { type: 'batter', player: 1 }]).alone, true);
  assert.equal(scoreInnings(g.match, [...g.match.events, { type: 'retire', player: 1, out: true }]).done, 'all out');
});

test('a late player joins the last man', () => {
  const g = start({ ...LAST, size: 2 });
  g.ball(0, 'bowled');
  g.match.teams[0].players.push({ name: 'Raj', number: null, label: 'Raj' });
  let s = g.add({ type: 'join', team: 0, player: 2 });
  assert.deepEqual([s.need, s.alone], ['batter', false]);
  s = g.fill();
  assert.deepEqual([s.striker, s.nonStriker, s.need], [1, 2, null]);
});

test('hundreds of random innings always finish properly', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 300; n++) {
    const g = start({ ...LAST, size: 2 + (n % 5), overs: 6 });
    let s = g.fill();
    for (let i = 0; !s.done && i < 200; i++) {
      const r = random();
      if (r < .05) { g.add({ type: 'retire', player: s.striker, out: random() < .5 }); s = g.fill(); } else {
        const out = s.nonStriker !== null && random() < .5 ? s.nonStriker : s.striker;
        s = r < .35 ? g.ball(random() < .5 ? 1 : 0, 'runout', { out, facing: lastWicket(s, g.match, null) ? null : random() < .5 ? 'new' : 'stayed' }) : g.ball(Math.floor(random() * 5));
      }
      assert.ok(s.done || (s.striker !== null && (s.alone ? s.nonStriker === null : s.nonStriker !== null)));
      assert.ok(s.wickets <= s.size && s.batters.filter((b) => b.out).length === s.wickets);
    }
    assert.ok(s.done);
  }
});
