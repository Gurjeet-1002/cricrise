const test = require('node:test');
const assert = require('node:assert/strict');
const { newCode, readCode, packMatch, packChanges, applyMessage, unpackMatch } = require('../livedata.js');

const ball = (runs) => ({ type: 'ball', runs, extras: null, wicket: null });
const match = (...events) => ({ id: 'a1', voice: 'pa', live: 'ABC234', teams: [{ name: 'Tigers' }, { name: 'Lions' }], overs: 5, events });
const full = (m) => { const { info, events } = packMatch(m); return { owner: 'me', info, events: { ...events } }; };

test('codes are easy to read, and typed codes and links both work', () => {
  for (let i = 0; i < 200; i++) assert.equal(readCode(newCode())?.length, 6);
  assert.equal(readCode(' abc 234 '), 'ABC234');
  assert.equal(readCode('https://example.com/cricrise/#watch=ABC234'), 'ABC234');
  for (const wrong of ['', 'ABC', 'ABC10O', '../../x', 'ABCDEFG']) assert.equal(readCode(wrong), null);
});

test('a match comes back the same, without the phone\'s own settings', () => {
  const { voice, live, ...shared } = match({ type: 'batter', player: 0 }, ball(4));
  assert.deepEqual(unpackMatch(full(match({ type: 'batter', player: 0 }, ball(4)))), shared);
});

test('a new ball sends only that ball', () => {
  const changes = packChanges(packMatch(match(ball(1))), packMatch(match(ball(1), ball(6))));
  assert.deepEqual(Object.keys(changes), ['events/1']);
});

test('undo and edits reach the viewer', () => {
  const steps = [match(), match(ball(1)), match(ball(1), ball(4)), match(ball(1)), match(ball(1), { ...ball(6), region: 3 }), match()];
  let seen = applyMessage(null, 'put', { path: '/', data: full(steps[0]) });
  for (let i = 1; i < steps.length; i++) {
    const data = packChanges(packMatch(steps[i - 1]), packMatch(steps[i]));
    seen = applyMessage(seen, 'patch', { path: '/', data });
    assert.deepEqual(unpackMatch(seen).events, steps[i].events, `step ${i}`);
  }
});

test('Firebase may send a list, or one ball at a time', () => {
  const { info, events } = packMatch(match(ball(1), ball(2)));
  let seen = applyMessage(null, 'put', { path: '/', data: { info, events } });
  seen = applyMessage(seen, 'put', { path: '/events/2', data: JSON.stringify(ball(3)) });
  assert.deepEqual(unpackMatch(seen).events.map((e) => e.runs), [1, 2, 3]);
  seen = applyMessage(seen, 'put', { path: '/events/2', data: null });
  assert.equal(unpackMatch(seen).events.length, 2);
});

test('balls stay in order past ten', () => {
  const many = match(...Array.from({ length: 25 }, (_, i) => ({ ...ball(0), n: i })));
  assert.deepEqual(unpackMatch(full(many)).events.map((e) => e.n), Array.from({ length: 25 }, (_, i) => i));
});

test('a stopped or damaged match is not shown', () => {
  assert.equal(applyMessage(full(match()), 'put', { path: '/', data: null }), null);
  for (const state of [null, {}, { info: 'oops' }, { info: '{}' }, { info: '{"teams":[1]}' }]) assert.equal(unpackMatch(state), null);
});
