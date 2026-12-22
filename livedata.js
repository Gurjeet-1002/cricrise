// How a match is stored online for live score, with no screen or network code.
//   live/CODE = { owner, info, events: { 0: '...', 1: '...' }, updated }
// Each ball is its own piece of text, so a new ball sends only that ball. Firebase drops
// empty values like null, so the pieces are kept as JSON text.
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // No I, O, 0, or 1, which look alike.

const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map((n) => CODE_LETTERS[n % 32]).join('');

// Accepts a code typed with spaces or small letters, or a whole link. Returns null if it's neither.
function readCode(text) {
  const code = text.split('watch=').at(-1).replace(/[\s-]/g, '').toUpperCase();
  return /^[A-HJ-NP-Z2-9]{6}$/.test(code) ? code : null;
}

function packMatch(match) {
  const { events, voice, live, ...info } = match; // The voice and sharing settings stay on this phone.
  return { info: JSON.stringify(info), events: events.map((event) => JSON.stringify(event)) };
}

// What to send so that someone who has `before` ends up with `after`. null removes a ball.
function packChanges(before, after) {
  const changes = {};
  if (before.info !== after.info) changes.info = after.info;
  for (let i = 0; i < Math.max(before.events.length, after.events.length); i++) {
    if (before.events[i] !== after.events[i]) changes[`events/${i}`] = after.events[i] ?? null;
  }
  return changes;
}

// Applies one message from Firebase. put replaces what's at the path, and patch merges into it.
function applyMessage(state, kind, { path, data }) {
  const base = path.split('/').filter(Boolean);
  if (kind === 'put') return setAt(state, base, data);
  return Object.entries(data || {}).reduce((now, [key, value]) =>
    setAt(now, [...base, ...key.split('/').filter(Boolean)], value), state);
}
function setAt(state, [key, ...rest], value) {
  if (key === undefined) return value;
  const copy = { ...state }; // Also turns a list into an object with number keys.
  copy[key] = setAt(copy[key], rest, value);
  if (copy[key] === null || copy[key] === undefined) delete copy[key];
  return copy;
}

// Turns the online copy back into a match, or null when it's missing or damaged.
function unpackMatch(state) {
  try {
    const match = JSON.parse(state.info);
    const keys = Object.keys(state.events || {}).map(Number).sort((a, b) => a - b);
    match.events = keys.map((key) => state.events[key]).filter(Boolean).map((text) => JSON.parse(text));
    return Array.isArray(match.teams) && match.teams.length === 2 ? match : null;
  } catch { return null; }
}

if (typeof module !== 'undefined') module.exports = { newCode, readCode, packMatch, packChanges, applyMessage, unpackMatch };
