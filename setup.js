// Match setup screen. Uses $, store, and go from app.js, and the rules from match.js.
let draft = readDraft(store.get('draft'));
let cleared = null; // The draft before "Clear all", so it can be undone.
const form = $('setup-form');

for (const t of [0, 1]) {
  $('players' + t).innerHTML = Array.from({ length: MAX_PLAYERS }, (_, p) =>
    `<div class="player-row"><input id="player-${t}-${p}" data-team="${t}" data-player="${p}" maxlength="20" autocomplete="off" autocapitalize="words" enterkeyhint="next" placeholder="Player ${p + 1}" aria-label="Player ${p + 1}">`
    + `<input id="number-${t}-${p}" data-team="${t}" data-number="${p}" inputmode="numeric" maxlength="3" autocomplete="off" enterkeyhint="next" placeholder="No." aria-label="Number for player ${p + 1}" hidden></div>`).join('');
}

const runs = (n) => `${n} ${Number(n) === 1 ? 'run' : 'runs'}`;

// The gully rules in use, for match setup and the summary.
const gullyText = ({ lastMan, oneTip, lbw }) =>
  [lastMan && 'Last man batting', oneTip && 'One tip, one hand', !lbw && 'No LBW'].filter(Boolean).join('\n');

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
    const groups = sameNames(draft, t);
    const shared = new Set(groups.flatMap((group) => group.players));
    [...$('players' + t).children].forEach((row, p) => {
      row.hidden = p >= draft.size;
      row.lastElementChild.hidden = !shared.has(p);
    });
    $('same-names' + t).hidden = !groups.length;
    $('same-names' + t).textContent = groups.map(({ name, players }) =>
      `${teamName(draft, t)} has ${players.length} players called ${name}.`).join(' ')
      + ' Give each one a number, like their shirt number, so their runs and wickets don\'t get mixed up.';
  }
  $('overs').hidden = $('free-hit-rule').hidden = draft.type === 'test';
  $('extras-summary').textContent = `Wide: ${runs(draft.wideRuns)}\nNo-ball: ${runs(draft.noBallRuns)}`;
  $('gully-summary').textContent = gullyText({ lastMan: draft.lastMan === 'yes', oneTip: draft.oneTip === 'yes', lbw: draft.lbw === 'yes' }) || 'None';
  $('custom-overs-row').hidden = draft.overs !== 'custom';
  $('decision').hidden = draft.tossWinner === null;
  if (draft.tossWinner !== null) $('decision-title').textContent = `${teamName(draft, draft.tossWinner)} chose to`;
  if (typeof showTeamButtons === 'function') showTeamButtons(); // teams.js loads after this file.
  $('clear').textContent = cleared ? 'Undo clear' : 'Clear all';
}

// Copies the whole draft into the fields.
function fill() {
  for (const t of [0, 1]) {
    $('team' + t).value = draft.teams[t].name;
    draft.teams[t].players.forEach((name, p) => {
      $(`player-${t}-${p}`).value = name;
      $(`number-${t}-${p}`).value = draft.teams[t].numbers[p];
    });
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
  if (target.dataset.number) {
    draft.teams[target.dataset.team].numbers[target.dataset.number] = target.value;
    clearError('players' + target.dataset.team);
  } else if (target.dataset.player) {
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
  } else if (target.name in CHOICES) {
    draft[target.name] = target.value;
    if (target.name === 'type') clearError('overs');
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
const FLIGHT = 1500; // Milliseconds in the air, then two bounces, then a wobble.
const BOUNCED = 2150;
const SETTLED = 2900;
let spin = 0; // The running animation frame, or 0.
const picked = (name) => document.querySelector(`[name=${name}]:checked`).value;

$('coin-edge').innerHTML = Array.from({ length: 48 }, (_, i) =>
  `<i style="transform:rotateZ(${i * 7.5}deg) translateY(-64px) rotateX(90deg)"></i>`).join('');

// Draws the coin at a moment of the flip. Heads needs whole turns, and tails half a turn more.
function poseCoin(ms, side) {
  const hop = (from, to, height) => {
    const p = (ms - from) / (to - from);
    return p > 0 && p < 1 ? 4 * height * p * (1 - p) : 0;
  };
  const height = hop(0, FLIGHT, 112) + hop(FLIGHT, 1920, 30) + hop(1920, BOUNCED, 8);
  const turned = 1 - (1 - Math.min(ms / BOUNCED, 1)) ** 1.5;
  const angle = turned * (side === 'heads' ? 2160 : 2340);
  const air = Math.sin(Math.PI * Math.min(ms / BOUNCED, 1));
  const left = Math.max(0, 1 - Math.max(0, ms - BOUNCED) / (SETTLED - BOUNCED));
  const wobble = ms > BOUNCED ? 15 * left ** 2 : 0;
  const phase = (ms - BOUNCED) / 58;
  const tilt = 20 + wobble * Math.sin(phase);

  $('coin').style.transform = `translate3d(0, ${-height}px, ${height * .5}px) rotateX(${tilt}deg)`
    + ` rotateY(${air * 24 + wobble * (1 - Math.cos(phase)) * .6}deg) rotateZ(${air * -16}deg) rotateX(${angle}deg)`;
  const facing = Math.cos((angle + tilt) * Math.PI / 180);
  $('coin').style.setProperty('--dark', (.6 * (1 - Math.abs(facing))).toFixed(3));
  $('coin').style.setProperty('--glint', `${(Math.sin((angle + tilt * 3) * Math.PI / 180) * 110 - 40).toFixed(1)}%`);
  $('coin-shadow').style.transform = `scale(${1 - height / 260})`;
  $('coin-shadow').style.opacity = .75 - height / 260;
}

function showSound() {
  $('mute').classList.toggle('off', !sound.on);
  $('mute').setAttribute('aria-label', sound.on ? 'Turn sound off' : 'Turn sound on');
}
$('mute').addEventListener('click', () => {
  sound.set(!sound.on);
  showSound();
});
showSound();

function burst() {
  if (reducedMotion.matches) return;
  for (let i = 0; i < 28; i++) {
    const bit = document.createElement('i');
    bit.className = 'bit';
    bit.style.background = ['#ffd75e', '#ffffff', '#d13438', '#b7f34a'][i % 4];
    $('coin').parentElement.append(bit);
    const angle = (i / 28) * 2 * Math.PI;
    const far = 80 + (i * 37) % 70;
    const x = Math.cos(angle) * far;
    const y = Math.sin(angle) * far * .8 - 40;
    bit.animate([
      { transform: 'translate(0, 0) scale(.4)', opacity: 1 },
      { transform: `translate(${x}px, ${y}px) rotate(${i * 50}deg)`, opacity: 1, offset: .5, easing: 'ease-in' },
      { transform: `translate(${x * 1.15}px, ${y + 90}px) rotate(${i * 110}deg)`, opacity: 0 },
    ], { duration: 1100, easing: 'cubic-bezier(.1, .8, .3, 1)' }).onfinish = () => bit.remove();
  }
}

$('open-coin').addEventListener('click', () => {
  for (const t of [0, 1]) $('coin-name' + t).textContent = teamName(draft, t);
  $('coin-options').hidden = $('coin-cancel').hidden = $('flip').hidden = false;
  $('coin-choice').hidden = true;
  $('coin-side').textContent = $('coin-result').textContent = '';
  poseCoin(0, 'heads');
  $('coin-toss').showModal();
});

$('flip').addEventListener('click', () => {
  const caller = Number(picked('coinCaller'));
  const call = picked('coinCall');
  const side = flipCoin();
  $('coin-options').hidden = $('coin-cancel').hidden = $('flip').hidden = true;
  $('coin-result').textContent = `${teamName(draft, caller)} called ${call}`;

  sound.unlock();
  // When the coin rings: as it's flicked, then each time it hits the ground.
  const tings = [[0, .7, 1.12], [FLIGHT, 1, 1], [1920, .6, 1.03], [BOUNCED, .35, 1.06]];
  let start = null;
  const frame = (now) => {
    start ??= now;
    const ms = reducedMotion.matches ? SETTLED : Math.min(now - start, SETTLED);
    poseCoin(ms, side);
    while (tings.length && ms >= tings[0][0]) {
      const [, loudness, pitch] = tings.shift();
      if (!reducedMotion.matches || !tings.length) sound.ting(loudness, pitch);
    }
    if (ms < SETTLED) spin = requestAnimationFrame(frame);
    else land(caller, call, side);
  };
  spin = requestAnimationFrame(frame);
});

function land(caller, call, side) {
  spin = 0;
  draft.tossWinner = coinWinner(caller, call, side);
  draft.decision = null;
  changed();
  fill();
  $('coin-side').textContent = side === 'heads' ? 'Heads!' : 'Tails!';
  $('coin-result').textContent = `${teamName(draft, draft.tossWinner)} won the toss`;
  sound.say(`${teamName(draft, draft.tossWinner)} won the toss`);
  $('coin-choice').hidden = false;
  navigator.vibrate?.(60);
  burst();
}

for (const button of $('coin-choice').children) {
  button.addEventListener('click', () => {
    draft.decision = button.value;
    changed();
    fill();
    $('coin-toss').close();
  });
}
$('coin-cancel').addEventListener('click', () => $('coin-toss').close());
$('coin-toss').addEventListener('close', () => {
  if ($('coin-toss').open) return; // Already reopened.
  cancelAnimationFrame(spin); // Closed before landing, so there is no result.
  if (!spin && $('coin-options').hidden) $('decision').scrollIntoView({ block: 'center' });
  spin = 0;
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
  const length = match.type === 'test' ? 'Test match, two innings each' : `${match.overs} ${match.overs === 1 ? 'over' : 'overs'} each`;
  $('ready-format').textContent = `${length}, ${draft.size} players a side`;
  const rule = ({ runs: n, again }) => `${runs(n)}, ${again ? 'bowled again' : 'not bowled again'}`;
  $('ready-extras').textContent = `Wide: ${rule(match.extras.wide)}\nNo-ball: ${rule(match.extras.noBall)}${match.extras.freeHit ? ', then a free hit' : ''}`;
  $('ready-rules').textContent = gullyText(match.rules);
  $('ready-rules').hidden = !gullyText(match.rules);
  [batting, bowling].forEach((team, i) => {
    $('ready-name' + i).textContent = team.name;
    $('ready-list' + i).replaceChildren(...team.players.map(({ label }) => {
      const item = document.createElement('li');
      item.textContent = label;
      return item;
    }));
  });
  return true;
}

// The last two questions before the first ball: the wagon wheel, then voice calls.
$('start-scoring').addEventListener('click', () => $('wagon-ask').showModal());
for (const [id, wagon] of [['wagon-yes', true], ['wagon-no', false]]) {
  $(id).addEventListener('click', () => {
    $('wagon-ask').close();
    askVoice(null, (voice) => begin({ wagon, voice }));
  });
}
$('wagon-cancel').addEventListener('click', () => $('wagon-ask').close());

function begin(choices) {
  const { match } = checkDraft(draft);
  // Keep the teams for next time, but every match needs its own toss.
  draft.tossWinner = draft.decision = null;
  changed();
  fill();
  startMatch({ ...match, ...choices });
}

fill();
