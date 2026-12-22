// Match rules with no screen code, so they can be tested on their own.
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 11;
const MAX_OVERS = 50;

// Choices with a fixed set of answers. The first answer is the default.
const CHOICES = {
  type: ['white', 'test'],
  wideRuns: ['1', '0', '2'],
  wideAgain: ['yes', 'no'],
  noBallRuns: ['1', '0', '2'],
  noBallAgain: ['yes', 'no'],
  freeHit: ['no', 'yes'],
  lastMan: ['no', 'yes'],
  oneTip: ['no', 'yes'],
  lbw: ['yes', 'no'],
};

function newDraft() {
  const blank = () => Array(MAX_PLAYERS).fill('');
  const team = () => ({ name: '', players: blank(), numbers: blank() });
  const choices = Object.fromEntries(Object.entries(CHOICES).map(([key, answers]) => [key, answers[0]]));
  return { ...choices, teams: [team(), team()], size: MAX_PLAYERS, overs: '10', customOvers: '', tossWinner: null, decision: null };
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
    team.numbers = team.numbers.map((_, p) => text(saved.teams?.[t]?.numbers?.[p]).slice(0, 3));
  });
  if (Number.isInteger(saved.size) && saved.size >= MIN_PLAYERS && saved.size <= MAX_PLAYERS) draft.size = saved.size;
  if (['5', '10', '20', 'custom'].includes(saved.overs)) draft.overs = saved.overs;
  draft.customOvers = text(saved.customOvers);
  for (const [key, answers] of Object.entries(CHOICES)) if (answers.includes(saved[key])) draft[key] = saved[key];
  if (saved.tossWinner === 0 || saved.tossWinner === 1) draft.tossWinner = saved.tossWinner;
  if (saved.decision === 'bat' || saved.decision === 'bowl') draft.decision = saved.decision;
  return draft;
}

const tidy = (name) => name.trim().replace(/\s+/g, ' ');
const teamName = (draft, t) => tidy(draft.teams[t].name) || ['Team A', 'Team B'][t];

const playerNames = (draft, t) =>
  draft.teams[t].players.slice(0, draft.teams[t].size ?? draft.size).map((name, p) => tidy(name) || `Player ${p + 1}`);

// Groups of teammates who share a name, ignoring capitals: [{ name, players: [0, 4] }]
function sameNames(draft, t) {
  const groups = new Map();
  playerNames(draft, t).forEach((name, p) => {
    const key = name.toLowerCase();
    if (!groups.has(key)) groups.set(key, { name, players: [] });
    groups.get(key).players.push(p);
  });
  return [...groups.values()].filter((group) => group.players.length > 1);
}

// Saved teams: [{ name, players, numbers }], in alphabetical order. A name is used only once.
function readTeams(json) {
  let list;
  try { list = JSON.parse(json); } catch { return []; }
  if (!Array.isArray(list)) return [];
  const text = (value, length) => (typeof value === 'string' ? value.slice(0, length) : '');
  return list.filter((team) => team && text(team.name, 20).trim()).map((team) => ({
    name: tidy(text(team.name, 20)),
    players: Array.from({ length: MAX_PLAYERS }, (_, p) => text(team.players?.[p], 20)),
    numbers: Array.from({ length: MAX_PLAYERS }, (_, p) => text(team.numbers?.[p], 3)),
  }));
}
const sameTeam = (a, b) => tidy(a).toLowerCase() === tidy(b).toLowerCase();
const findTeam = (teams, name) => teams.find((team) => sameTeam(team.name, name)) || null;

// Adds a team, or replaces the one with the same name. oldName is for a team being renamed.
function putTeam(teams, team, oldName = team.name) {
  const saved = { name: tidy(team.name), players: team.players.map(tidy), numbers: team.numbers.map((n) => n.trim()) };
  return [...teams.filter((other) => !sameTeam(other.name, saved.name) && !sameTeam(other.name, oldName)), saved]
    .sort((a, b) => a.name.localeCompare(b.name));
}
const isSaved = (teams, team) => {
  const saved = findTeam(teams, team.name);
  return Boolean(saved) && JSON.stringify(putTeam([], team)[0]) === JSON.stringify(putTeam([], saved)[0]);
};
const namedPlayers = (team) => team.players.filter((name) => name.trim()).length;

// The teams need different names, and teammates who share a name need different numbers.
function checkNames(draft, names, errors) {
  if (names[0].toLowerCase() === names[1].toLowerCase()) errors.teams = 'Give the two teams different names.';
  for (const t of [0, 1]) {
    for (const { name, players } of sameNames(draft, t)) {
      const numbers = players.map((p) => draft.teams[t].numbers[p].trim());
      if (numbers.some((number) => !/^\d+$/.test(number))) {
        errors['players' + t] ??= `Give each ${name} in ${names[t]} a number.`;
      } else if (new Set(numbers.map(Number)).size < numbers.length) {
        errors['players' + t] ??= `Each ${name} in ${names[t]} needs a different number.`;
      }
    }
  }
}

// Changing names in a match that has started. Players keep their places, so the score isn't
// touched. A list that is one longer adds a late player.
const typedNames = (players) => players.map((player, p) => (player.name === `Player ${p + 1}` ? '' : player.name));
function renameTeam(match, t, { name, players, numbers }) {
  const draft = { teams: match.teams.map((team) => ({
    name: team.name, players: typedNames(team.players), numbers: team.players.map((p) => p.number || ''), size: team.players.length,
  })) };
  draft.teams[t] = { name: tidy(name) || match.teams[t].name, players, numbers, size: players.length };
  const errors = {};
  checkNames(draft, draft.teams.map((team) => team.name), errors);
  const [error] = Object.values(errors);
  if (error) return { error };
  return { teams: match.teams.map((team, i) => ({
    ...team,
    name: tidy(draft.teams[i].name),
    players: listPlayers(draft, i).map((player, p) => ({ ...team.players[p], ...player })),
  })) };
}

// Returns { errors } when something needs fixing, or { match } when it's ready.
function checkDraft(draft) {
  const errors = {};
  const names = [teamName(draft, 0), teamName(draft, 1)];
  checkNames(draft, names, errors);

  const typed = draft.overs === 'custom' ? draft.customOvers.trim() : draft.overs;
  const test = draft.type === 'test';
  const overs = /^\d+$/.test(typed) ? Number(typed) : 0;
  if (!test && (overs < 1 || overs > MAX_OVERS)) errors.overs = `Enter a whole number of overs from 1 to ${MAX_OVERS}.`;

  if (draft.tossWinner === null) errors.toss = 'Choose who won the toss.';
  else if (!draft.decision) errors.toss = `Choose whether ${names[draft.tossWinner]} will bat or bowl.`;

  if (Object.keys(errors).length) return { errors };
  return {
    match: {
      type: draft.type,
      innings: test ? 2 : 1, // For each team.
      overs: test ? null : overs, // For each innings. A Test has no limit.
      extras: {
        wide: { runs: Number(draft.wideRuns), again: draft.wideAgain === 'yes' },
        noBall: { runs: Number(draft.noBallRuns), again: draft.noBallAgain === 'yes' },
        freeHit: !test && draft.freeHit === 'yes',
      },
      rules: { lastMan: draft.lastMan === 'yes', oneTip: draft.oneTip === 'yes', lbw: draft.lbw === 'yes' },
      teams: names.map((name, t) => ({ name, players: listPlayers(draft, t) })),
      toss: { winner: draft.tossWinner, decision: draft.decision },
      battingFirst: draft.decision === 'bat' ? draft.tossWinner : 1 - draft.tossWinner,
    },
  };
}

// Each player gets a label that can't be confused with anyone else in the match:
// a number when a teammate shares the name, and the team when an opponent does.
function listPlayers(draft, t) {
  const shared = new Set(sameNames(draft, t).flatMap((group) => group.players));
  const opponents = new Set(playerNames(draft, 1 - t).map((name) => name.toLowerCase()));
  return playerNames(draft, t).map((name, p) => {
    const number = shared.has(p) ? draft.teams[t].numbers[p].trim() : null;
    // "Player 1" and so on are in every unnamed team, so they stay short.
    const typed = tidy(draft.teams[t].players[p]) !== '';
    const team = typed && opponents.has(name.toLowerCase()) ? teamName(draft, t) : null;
    const extra = [team, number].filter(Boolean).join(', ');
    return { name, number, label: extra ? `${name} (${extra})` : name };
  });
}

// The browser's secure random numbers, so nobody can guess or steer the result.
const flipCoin = () => (crypto.getRandomValues(new Uint8Array(1))[0] % 2 ? 'heads' : 'tails');
const coinWinner = (caller, call, side) => (call === side ? caller : 1 - caller);

if (typeof module !== 'undefined') module.exports = { MAX_PLAYERS, typedNames, renameTeam, readTeams, putTeam, findTeam, isSaved, namedPlayers, newDraft, readDraft, sameNames, checkDraft, flipCoin, coinWinner };
