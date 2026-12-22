// "Fix something" on the scoring screen: names, late players, strike, bowler, and batters who
// retire. Uses pickFrom, addEvent, and player from scorer.js, and the rules from score.js and match.js.
$('open-fixes').addEventListener('click', () => {
  const { current: s, result } = scoreMatch(match);
  const batters = !s.done && s.striker !== null && s.nonStriker !== null;
  const options = [];
  if (batters) {
    options.push({ name: 'Swap the strike', note: `${player(s.batting, s.nonStriker)} will face the next ball`, choose: () => addEvent({ type: 'swap' }) });
  }
  if (!s.done && s.bowler !== null && freeBowlers(s).length) {
    options.push({ name: 'Change the bowler', note: `${player(s.bowling, s.bowler)} is bowling now`, choose: changeBowler });
  }
  if (batters || (s.alone && !s.done)) options.push({ name: 'Batter retires', note: 'Hurt, or out', choose: retireBatter });
  if (!result) options.push({ name: 'Add a late player', note: 'They can bat, bowl, and field from now on', choose: () => pickTeam('Who do they play for?', addPlayer) });
  options.push({ name: 'Correct names', note: 'Teams and players. The score stays the same', choose: () => pickTeam('Which team?', editNames) });
  pickFrom('Fix something', options);
});

function changeBowler() {
  const { current: s } = scoreMatch(match);
  const bowled = ballsThisOver(s);
  const old = player(s.bowling, s.bowler);
  pickFrom('Who should be bowling?', freeBowlers(s).map((p) => {
    const name = player(s.bowling, p);
    const change = (fix) => addEvent({ type: 'bowler', player: p, ...(fix && { fix }) });
    return {
      name,
      ...bowlingFigures(s, p),
      choose: () => {
        if (!bowled) return change(true);
        pickFrom(`Who bowled the ${bowled === 1 ? 'ball' : `${bowled} balls`} so far?`, [
          { name, note: `${old} was chosen by mistake`, choose: () => change(true) },
          { name: old, note: `${name} takes over from the next ball`, choose: () => change(false) },
        ]);
      },
    };
  }));
}

function retireBatter() {
  const { current: s } = scoreMatch(match);
  pickFrom('Who is retiring?', [s.striker, s.nonStriker].filter((p) => p !== null).map((p) => {
    const b = s.batters.find((x) => x.player === p);
    const name = player(s.batting, p);
    const retire = (out) => addEvent({ type: 'retire', player: p, out });
    return {
      name,
      figures: `${b.runs} (${b.balls})`,
      choose: () => pickFrom(`Why is ${name} retiring?`, [
        { name: 'Retired hurt', note: 'Not a wicket. They can bat again later', choose: () => retire(false) },
        { name: 'Retired out', note: "Counts as a wicket. They can't bat again", choose: () => retire(true) },
      ]),
    };
  }));
}

const pickTeam = (title, choose) =>
  pickFrom(title, match.teams.map((team, t) => ({ name: team.name, note: count(team.players.length, 'player'), choose: () => choose(t) })));

// One sheet for correcting a team's names and for adding a late player.
const naming = { team: 0, adding: false };
function openNames(t, adding) {
  const { name, players } = match.teams[t];
  const full = adding && players.length >= MAX_PLAYERS;
  Object.assign(naming, { team: t, adding });
  $('names-title').textContent = adding ? `Late player for ${name}` : 'Correct names';
  $('names-team-row').hidden = adding;
  $('names-team').value = name;
  const typed = typedNames(players);
  const rows = adding ? [players.length] : players.keys();
  $('names-players').innerHTML = full ? '' : playerRows(rows);
  if (!adding) {
    for (const input of $('names-players').querySelectorAll('input')) {
      input.value = input.dataset.name ? typed[input.dataset.name] : players[input.dataset.shirt].number || '';
    }
  }
  $('names-note').textContent = full
    ? `${name} already has ${MAX_PLAYERS} players, which is the most a team can have. If someone hasn't come, use Correct names to put the late player in their place.`
    : 'Numbers are only needed for teammates who share a name.';
  $('names-error').hidden = true;
  $('names-heading').hidden = full;
  $('names-heading').textContent = adding ? 'Name and shirt number' : 'Players and shirt numbers';
  $('names-save').hidden = full;
  $('names-save').textContent = adding ? 'Add player' : 'Save names';
  $('names').showModal();
  $('names').scrollTop = 0;
}
const editNames = (t) => openNames(t, false);
const addPlayer = (t) => openNames(t, true);

$('names-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if ($('names-save').hidden) return;
  const { team: t, adding } = naming;
  const { players } = match.teams[t];
  const typed = (key) => [...$('names-players').querySelectorAll(`[data-${key}]`)].map((input) => input.value);
  const { teams, error } = renameTeam(match, t, {
    name: $('names-team').value,
    players: [...(adding ? typedNames(players) : []), ...typed('name')],
    numbers: [...(adding ? players.map((p) => p.number || '') : []), ...typed('shirt')],
  });
  $('names-error').textContent = error || '';
  $('names-error').hidden = !error;
  if (error) return $('names-error').scrollIntoView({ block: 'nearest' });
  $('names').close();
  match.teams = teams;
  if (adding) return addEvent({ type: 'join', team: t, player: players.length });
  saveMatches();
  showScore();
});
$('names-close').addEventListener('click', () => $('names').close());
