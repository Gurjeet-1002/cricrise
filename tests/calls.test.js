const test = require('node:test');
const assert = require('node:assert/strict');
const { CALLS, callText } = require('../calls.js');

const ball = (runs, extras = null, wicket = null) => ({ type: 'ball', runs, extras, wicket });
const now = (more = {}, result = null) => ({ result, current: { runs: 45, wickets: 2, done: null, overDone: false, ...more } });
const match = (event) => ({ teams: [{ name: 'Tigers' }, { name: 'Lions' }], events: event ? [event] : [] });
const say = (event, language = 'en', score = now()) => callText(match(event), score, CALLS[language]);

test('every ball has a call in every language', () => {
  for (const language of Object.keys(CALLS)) {
    const calls = [0, 1, 2, 3, 4, 6].map((n) => say(ball(n), language));
    assert.equal(new Set(calls).size, 6, language);
    for (const how of Object.keys(CALLS.en.out)) assert.ok(say(ball(0, null, { how }), language));
    for (const type of ['wide', 'noball', 'bye', 'legbye']) {
      for (const ran of [0, 1, 2, 3, 4]) assert.ok(!/undefined|null/.test(say(ball(0, { type, ran }), language)));
    }
    assert.deepEqual(Object.keys(CALLS[language]), Object.keys(CALLS.en));
  }
});

test('singles, fours, sixes, and wickets', () => {
  assert.deepEqual([say(ball(1)), say(ball(4)), say(ball(6))], ['Single', 'Four!', 'Six!']);
  assert.deepEqual([say(ball(4), 'hi'), say(ball(6), 'pa')], ['चौका!', 'ਛੱਕਾ!']);
  assert.equal(say(ball(0, null, { how: 'bowled' })), 'Out! Bowled');
  assert.equal(say(ball(1, null, { how: 'runout' })), 'one run, Run out!');
});

test('extras say the kind first, then the runs', () => {
  assert.equal(say(ball(0, { type: 'wide', ran: 0 })), 'Wide');
  assert.equal(say(ball(0, { type: 'wide', ran: 2 })), 'Wide, two runs');
  assert.equal(say(ball(4, { type: 'noball', ran: 0 })), 'No ball, Four!');
  assert.equal(say(ball(0, { type: 'wide', ran: 0 }, { how: 'stumped' })), 'Wide, Out! Stumped');
});

test('the score is read at the end of an over and an innings', () => {
  assert.equal(say(ball(1), 'en', now({ overDone: true })), 'Single. End of the over. 45 for 2');
  assert.equal(say(ball(4), 'en', now({ overDone: true, done: 'overs' })), 'Four! End of the innings. 45 for 2');
  assert.equal(say({ type: 'declare' }, 'en', now({ done: 'declared' })), 'End of the innings. 45 for 2');
});

test('the result is called once the match is over', () => {
  assert.equal(say(ball(4), 'en', now({ done: 'chased' }, { winner: 1, by: 'wicket' })), 'Four! Lions won the match');
  assert.equal(say(ball(0), 'en', now({ done: 'overs' }, { winner: null, by: 'tie' })), 'Dot ball. The match is tied');
  assert.equal(say({ type: 'draw' }, 'en', now({ done: 'drawn' }, { winner: null, by: 'draw' })), 'The match is drawn');
});

test('choosing a batter or bowler says nothing', () => {
  assert.equal(say({ type: 'batter', player: 0 }), '');
  assert.equal(say(null), '');
});
