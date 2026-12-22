// Saved teams: the Teams screen, and choosing or saving a team during match setup.
// Uses $, store, and go from app.js, draft from setup.js, and the rules from match.js.
let teams = readTeams(store.get('teams'));
const playersText = (team) => {
  const n = namedPlayers(team);
  return n ? `${n} ${n === 1 ? 'player' : 'players'}` : 'No players named';
};

function saveTeams(list) {
  teams = list;
  $('teams-warning').hidden = store.set('teams', JSON.stringify(teams));
}

function teamButton(team, open) {
  const button = document.createElement('button');
  button.type = 'button';
  const name = document.createElement('span');
  name.textContent = team.name;
  const note = document.createElement('small');
  note.textContent = playersText(team);
  button.append(name, note);
  button.addEventListener('click', open);
  return button;
}

function showTeams() {
  $('no-teams').hidden = teams.length > 0;
  $('team-list').replaceChildren(...teams.map((team) => teamButton(team, () => editTeam(team))));
}

// Adding and editing, in one sheet
const playerRows = (places) => [...places].map((p) =>
  `<div class="player-row"><input data-name="${p}" maxlength="20" autocomplete="off" autocapitalize="words" enterkeyhint="next" placeholder="Player ${p + 1}" aria-label="Player ${p + 1}">`
  + `<input data-shirt="${p}" inputmode="numeric" maxlength="3" autocomplete="off" enterkeyhint="next" placeholder="No." aria-label="Number for player ${p + 1}"></div>`).join('');
$('team-players').innerHTML = playerRows(Array(MAX_PLAYERS).keys());

let editing = null; // The saved team being changed, or null for a new one.
function editTeam(team) {
  editing = team;
  $('team-title').textContent = team ? 'Edit team' : 'New team';
  $('team-name').value = team?.name || '';
  for (const input of $('team-players').querySelectorAll('input')) {
    input.value = team ? (input.dataset.name ? team.players[input.dataset.name] : team.numbers[input.dataset.shirt]) : '';
  }
  $('team-error').hidden = true;
  $('team-delete').hidden = !team;
  $('team-delete').textContent = 'Delete team';
  $('team-edit').showModal();
  $('team-edit').scrollTop = 0;
}
$('add-team').addEventListener('click', () => editTeam(null));
$('team-name').addEventListener('input', () => { $('team-error').hidden = true; });
$('team-close').addEventListener('click', () => $('team-edit').close());

$('team-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const name = tidy($('team-name').value);
  const taken = findTeam(teams, name);
  const problem = !name ? 'Give the team a name.' : taken && taken !== editing ? `You already have a team called ${taken.name}.` : '';
  $('team-error').textContent = problem;
  $('team-error').hidden = !problem;
  if (problem) return $('team-name').focus();
  const values = (key) => [...$('team-players').querySelectorAll(`[data-${key}]`)].map((input) => input.value);
  saveTeams(putTeam(teams, { name, players: values('name'), numbers: values('shirt') }, editing?.name));
  $('team-edit').close();
  showTeams();
});

// The second tap deletes, so one slip can't lose a team.
$('team-delete').addEventListener('click', () => {
  if ($('team-delete').textContent === 'Delete team') {
    $('team-delete').textContent = 'Tap again to delete for good';
    return;
  }
  saveTeams(teams.filter((team) => team !== editing));
  $('team-edit').close();
  showTeams();
});

// Match setup
function showTeamButtons() {
  for (const t of [0, 1]) {
    const team = draft.teams[t];
    const known = findTeam(teams, team.name);
    $('choose-team' + t).hidden = !teams.length;
    $('save-team' + t).hidden = !tidy(team.name) && !namedPlayers(team);
    $('save-team' + t).disabled = isSaved(teams, team);
    $('save-team' + t).textContent = isSaved(teams, team) ? 'Team saved' : known ? 'Update saved team' : 'Save this team';
  }
}
for (const t of [0, 1]) {
  $('save-team' + t).addEventListener('click', () => {
    if (!tidy(draft.teams[t].name)) {
      showErrors({ teams: 'Give the team a name before you save it.' });
      return $('team' + t).focus();
    }
    saveTeams(putTeam(teams, draft.teams[t]));
    showTeamButtons();
  });
  $('choose-team' + t).addEventListener('click', () => {
    $('choose-title').textContent = t ? 'Choose the second team' : 'Choose the first team';
    const other = tidy(draft.teams[1 - t].name);
    const list = teams.filter((team) => !other || findTeam([team], other) === null);
    $('choose-none').hidden = list.length > 0;
    $('choose-list').replaceChildren(...list.map((team) => teamButton(team, () => {
      draft.teams[t] = { name: team.name, players: [...team.players], numbers: [...team.numbers] };
      $('choose-team').close();
      changed();
      fill();
    })));
    $('choose-team').showModal();
  });
}
$('choose-close').addEventListener('click', () => $('choose-team').close());
showTeamButtons();

// Keep in step with the app in another tab.
addEventListener('storage', ({ key, newValue }) => {
  if (key !== 'cricrise.teams') return;
  teams = readTeams(newValue);
  showTeams();
  showTeamButtons();
});
