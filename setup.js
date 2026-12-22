// Match setup screen. Uses $, store, and go from app.js, and the rules from match.js.
let draft = readDraft(store.get('draft'));
let cleared = null; // The draft before "Clear all", so it can be undone.
const form = $('setup-form');

for (const t of [0, 1]) {
  $('players' + t).innerHTML = Array.from({ length: MAX_PLAYERS }, (_, p) =>
    `<input id="player-${t}-${p}" data-team="${t}" data-player="${p}" maxlength="20" autocomplete="off" autocapitalize="words" enterkeyhint="next" placeholder="Player ${p + 1}" aria-label="Player ${p + 1}">`).join('');
}

// Labels and counts that depend on other fields.
function refresh() {
  $('size').textContent = draft.size;
  $('fewer').disabled = draft.size === MIN_PLAYERS;
  $('more').disabled = draft.size === MAX_PLAYERS;
  for (const t of [0, 1]) {
    $('toss-name' + t).textContent = teamName(draft, t);
    $('players-title' + t).textContent = `${teamName(draft, t)} players`;
    const named = draft.teams[t].players.slice(0, draft.size).filter((name) => name.trim()).length;
    $('players-count' + t).textContent = named ? `${named} of ${draft.size} named` : 'Optional';
    [...$('players' + t).children].forEach((input, p) => { input.hidden = p >= draft.size; });
  }
  $('custom-overs-row').hidden = draft.overs !== 'custom';
  $('decision').hidden = draft.tossWinner === null;
  if (draft.tossWinner !== null) $('decision-title').textContent = `${teamName(draft, draft.tossWinner)} chose to`;
  $('clear').textContent = cleared ? 'Undo clear' : 'Clear all';
}

// Copies the whole draft into the fields.
function fill() {
  for (const t of [0, 1]) {
    $('team' + t).value = draft.teams[t].name;
    draft.teams[t].players.forEach((name, p) => { $(`player-${t}-${p}`).value = name; });
  }
  $('custom-overs').value = draft.customOvers;
  for (const radio of form.querySelectorAll('[type=radio]')) radio.checked = String(draft[radio.name]) === radio.value;
  showErrors({});
  refresh();
}

function changed() {
  cleared = null;
  store.set('draft', JSON.stringify(draft));
  refresh();
}

function showErrors(errors) {
  for (const box of form.querySelectorAll('.error')) {
    box.textContent = errors[box.id.slice(6)] || '';
    box.hidden = !box.textContent;
  }
}
const clearError = (key) => { $('error-' + key).hidden = true; };

form.addEventListener('input', ({ target }) => {
  if (target.dataset.player) {
    draft.teams[target.dataset.team].players[target.dataset.player] = target.value;
    clearError('players' + target.dataset.team);
  } else if (target.dataset.team) {
    draft.teams[target.dataset.team].name = target.value;
    clearError('teams');
  } else if (target.name === 'overs') {
    draft.overs = target.value;
    clearError('overs');
  } else if (target.id === 'custom-overs') {
    draft.customOvers = target.value;
    clearError('overs');
  } else if (target.name === 'tossWinner') {
    draft.tossWinner = Number(target.value);
    clearError('toss');
  } else if (target.name === 'decision') {
    draft.decision = target.value;
    clearError('toss');
  }
  changed();
});

for (const [id, step] of [['fewer', -1], ['more', 1]]) {
  $(id).addEventListener('click', () => {
    draft.size = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, draft.size + step));
    clearError('players0');
    clearError('players1');
    changed();
  });
}

$('clear').addEventListener('click', () => {
  const before = cleared ? null : draft;
  draft = cleared || newDraft();
  store.set('draft', JSON.stringify(draft));
  cleared = before;
  fill();
});

// The keyboard's Next key moves to the next field instead of submitting.
form.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || !event.target.matches('input:not([type=radio])')) return;
  event.preventDefault();
  const fields = [...form.querySelectorAll('input:not([type=radio])')].filter((input) => input.offsetParent);
  const next = fields[fields.indexOf(event.target) + 1];
  if (next) next.focus();
  else event.target.blur();
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const { errors, match } = checkDraft(draft);
  showErrors(errors || {});
  if (match) return go('ready');
  for (const t of [0, 1]) if (errors['players' + t]) $('players' + t).parentElement.open = true;
  const first = form.querySelector('.error:not([hidden])');
  first.scrollIntoView({ block: 'center' });
  first.focus({ preventScroll: true });
});

// Coin toss. The result goes into the draft when the coin lands.
let spin = null;
const picked = (name) => document.querySelector(`[name=${name}]:checked`).value;

$('open-coin').addEventListener('click', () => {
  for (const t of [0, 1]) $('coin-name' + t).textContent = teamName(draft, t);
  $('coin').style.transform = '';
  $('coin-options').hidden = $('coin-cancel').hidden = $('flip').hidden = false;
  $('coin-result').textContent = '';
  $('flip').textContent = 'Flip';
  $('coin-toss').showModal();
});

$('flip').addEventListener('click', () => {
  if ($('coin-options').hidden) return $('coin-toss').close();
  const caller = Number(picked('coinCaller'));
  const call = picked('coinCall');
  const side = flipCoin();
  const end = `rotateX(${side === 'heads' ? 1800 : 1980}deg)`;
  $('coin-options').hidden = $('coin-cancel').hidden = $('flip').hidden = true;
  $('coin-result').textContent = `${teamName(draft, caller)} called ${call}…`;

  spin = $('coin').animate([
    { transform: 'translateY(0) rotateX(0)', easing: 'cubic-bezier(.2, .6, .4, 1)' },
    { transform: 'translateY(-110px) rotateX(1000deg)', easing: 'cubic-bezier(.6, 0, .8, .4)' },
    { transform: `translateY(0) ${end}` },
  ], reducedMotion.matches ? 1 : 1900);
  spin.onfinish = () => {
    spin = null;
    $('coin').style.transform = end;
    draft.tossWinner = coinWinner(caller, call, side);
    draft.decision = null;
    clearError('toss');
    changed();
    fill();
    $('coin-result').textContent = `It's ${side}. ${teamName(draft, draft.tossWinner)} won the toss.`;
    $('flip').textContent = 'Choose bat or bowl';
    $('flip').hidden = false;
    $('flip').focus();
  };
});
$('coin-cancel').addEventListener('click', () => $('coin-toss').close());
$('coin-toss').addEventListener('close', () => {
  if (spin) spin.cancel(); // Closed before landing, so there is no result.
  else if ($('coin-options').hidden) $('decision').scrollIntoView({ block: 'center' });
  spin = null;
});

// Summary before scoring starts. Returns false when the setup isn't complete.
function showReady() {
  const { match } = checkDraft(draft);
  if (!match) return false;
  const batting = match.teams[match.battingFirst];
  const bowling = match.teams[1 - match.battingFirst];
  $('ready-teams').textContent = `${match.teams[0].name} vs ${match.teams[1].name}`;
  $('ready-first').textContent = `${batting.name} will bat first`;
  $('ready-toss').textContent = `${match.teams[match.toss.winner].name} won the toss and chose to ${match.toss.decision}.`;
  $('ready-format').textContent = `${match.overs} ${match.overs === 1 ? 'over' : 'overs'} each, ${draft.size} players a side`;
  [batting, bowling].forEach((team, i) => {
    $('ready-name' + i).textContent = team.name;
    $('ready-list' + i).replaceChildren(...team.players.map((name) => {
      const item = document.createElement('li');
      item.textContent = name;
      return item;
    }));
  });
  return true;
}

fill();
