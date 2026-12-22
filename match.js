// Match rules with no screen code, so they can be tested on their own.
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 11;
const MAX_OVERS = 50;

function newDraft() {
  const team = () => ({ name: '', players: Array(MAX_PLAYERS).fill('') });
  return { teams: [team(), team()], size: MAX_PLAYERS, overs: '10', customOvers: '', tossWinner: null, decision: null };
}

// Rebuilds a saved draft, dropping anything damaged or out of range.
function readDraft(json) {
  const draft = newDraft();
  let saved;
  try { saved = JSON.parse(json); } catch { return draft; }
  if (!saved || typeof saved !== 'object') return draft;
  const text = (value) => (typeof value === 'string' ? value.slice(0, 20) : '');
  draft.teams.forEach((team, t) => {
    team.name = text(saved.teams?.[t]?.name);
    team.players = team.players.map((_, p) => text(saved.teams?.[t]?.players?.[p]));
  });
  if (Number.isInteger(saved.size) && saved.size >= MIN_PLAYERS && saved.size <= MAX_PLAYERS) draft.size = saved.size;
  if (['5', '10', '20', 'custom'].includes(saved.overs)) draft.overs = saved.overs;
  draft.customOvers = text(saved.customOvers);
  if (saved.tossWinner === 0 || saved.tossWinner === 1) draft.tossWinner = saved.tossWinner;
  if (saved.decision === 'bat' || saved.decision === 'bowl') draft.decision = saved.decision;
  return draft;
}

const tidy = (name) => name.trim().replace(/\s+/g, ' ');
const teamName = (draft, t) => tidy(draft.teams[t].name) || ['Team A', 'Team B'][t];

// Returns { errors } when something needs fixing, or { match } when it's ready.
function checkDraft(draft) {
  const errors = {};
  const names = [teamName(draft, 0), teamName(draft, 1)];
  if (names[0].toLowerCase() === names[1].toLowerCase()) errors.teams = 'Give the two teams different names.';

  const players = draft.teams.map((team) =>
    team.players.slice(0, draft.size).map((name, p) => tidy(name) || `Player ${p + 1}`));
  players.forEach((list, t) => {
    const seen = new Set();
    for (const name of list) {
      if (seen.has(name.toLowerCase())) {
        errors['players' + t] = `${names[t]} has two players called ${name}. Change one of them.`;
        break;
      }
      seen.add(name.toLowerCase());
    }
  });

  const typed = draft.overs === 'custom' ? draft.customOvers.trim() : draft.overs;
  const overs = /^\d+$/.test(typed) ? Number(typed) : 0;
  if (overs < 1 || overs > MAX_OVERS) errors.overs = `Enter a whole number of overs from 1 to ${MAX_OVERS}.`;

  if (draft.tossWinner === null) errors.toss = 'Choose who won the toss.';
  else if (!draft.decision) errors.toss = `Choose whether ${names[draft.tossWinner]} will bat or bowl.`;

  if (Object.keys(errors).length) return { errors };
  return {
    match: {
      overs,
      teams: names.map((name, t) => ({ name, players: players[t] })),
      toss: { winner: draft.tossWinner, decision: draft.decision },
      battingFirst: draft.decision === 'bat' ? draft.tossWinner : 1 - draft.tossWinner,
    },
  };
}

// The browser's secure random numbers, so nobody can guess or steer the result.
const flipCoin = () => (crypto.getRandomValues(new Uint8Array(1))[0] % 2 ? 'heads' : 'tails');
const coinWinner = (caller, call, side) => (call === side ? caller : 1 - caller);

if (typeof module !== 'undefined') module.exports = { newDraft, readDraft, checkDraft, flipCoin, coinWinner };
