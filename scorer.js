// Scoring screen. Uses $, store, and openFromHome from app.js, and the rules from score.js.
let matches = readMatches(store.get('matches'));
let match = matches.find((m) => m.id === store.get('open')) || null;

function readMatches(json) {
  try {
    const list = JSON.parse(json);
    return Array.isArray(list) ? list.filter((m) => {
      try { scoreInnings(m); return Boolean(m.id); } catch { return false; }
    }) : [];
  } catch { return []; }
}

function saveMatches() {
  $('score-warning').hidden = store.set('matches', JSON.stringify(matches));
}

function startMatch(details) {
  match = { id: Date.now().toString(36), startedAt: new Date().toISOString(), ...details, events: [] };
  matches.unshift(match);
  saveMatches();
  openMatch(match.id);
}

function openMatch(id) {
  match = matches.find((m) => m.id === id);
  store.set('open', id);
  openFromHome('score');
}

// Called once the scoring screen is showing, so a new match asks for its openers at once.
function askOpeners() {
  if (!match.events.length) askNext();
}

function addEvent(event) {
  match.events.push(event);
  saveMatches();
  showScore();
  askNext();
}

const player = (team, p) => match.teams[team].players[p].label;

function showScore() {
  if (!match) return false;
  const s = scoreInnings(match);
  const team = match.teams[s.batting].name;
  $('score-title').textContent = `${match.teams[0].name} vs ${match.teams[1].name}`;
  $('board-team').textContent = team;
  $('board-score').textContent = `${s.runs}/${s.wickets}`;
  $('board-overs').textContent = `${oversText(s.balls)} of ${match.overs} ${match.overs === 1 ? 'over' : 'overs'}`;
  $('board-rate').textContent = `Run rate ${runRate(s.runs, s.balls)}`;

  const rows = [s.striker, s.nonStriker].filter((p) => p !== null).sort((a, b) =>
    s.batters.findIndex((x) => x.player === a) - s.batters.findIndex((x) => x.player === b));
  $('batting').replaceChildren(...rows.map((p) => {
    const b = s.batters.find((x) => x.player === p);
    return row(player(s.batting, p), `${b.runs} (${b.balls})`, p === s.striker && !s.done);
  }));
  const bowler = s.bowlers.find((b) => b.player === (s.bowler ?? s.lastBowler));
  $('bowling').replaceChildren(...(bowler
    ? [row(player(s.bowling, bowler.player), `${bowler.wickets}/${bowler.runs} (${oversText(bowler.balls)})`)] : []));

  $('over-title').textContent = s.balls && s.balls % 6 === 0 ? 'Last over' : 'This over';
  $('over-balls').replaceChildren(...s.over.map((ball) => {
    const chip = document.createElement('li');
    chip.textContent = ball.wicket ? (ball.runs ? `${ball.runs}W` : 'W') : ball.runs;
    if (ball.wicket) chip.className = 'out';
    else if (ball.runs >= 4) chip.className = 'hit';
    return chip;
  }));
  $('over-row').hidden = !s.over.length;

  $('keys').hidden = Boolean(s.need || s.done);
  $('choose').hidden = !s.need;
  $('choose').textContent = question(s).button;
  $('innings-over').hidden = !s.done;
  if (s.done) {
    $('innings-title').textContent = `${team} ${s.runs}/${s.wickets}`;
    $('innings-text').textContent = `${s.done === 'all out' ? 'All out' : 'Innings complete'} in ${oversText(s.balls)} overs. ${match.teams[s.bowling].name} need ${s.runs + 1} to win.`;
  }
  const last = match.events.at(-1);
  $('undo').hidden = !last;
  if (last) $('undo').textContent = `Undo ${undoName(last)}`;
  return true;
}

function row(name, figures, facing = false) {
  const line = document.createElement('div');
  line.className = facing ? 'facing' : '';
  const label = document.createElement('span');
  label.textContent = name;
  if (facing) {
    const note = document.createElement('small');
    note.textContent = 'on strike';
    label.append(' ', note);
  }
  const value = document.createElement('b');
  value.textContent = figures;
  line.append(label, value);
  return line;
}

function undoName(event) {
  if (event.type !== 'ball') return `choice of ${event.type}`;
  if (event.wicket) return 'wicket';
  return event.runs === 0 ? 'dot ball' : event.runs === 1 ? '1 run' : `${event.runs} runs`;
}

// What the app needs to know before the next ball.
function question(s) {
  if (s.need === 'bowler') return { button: 'Choose the bowler', title: s.balls ? 'Who bowls the next over?' : 'Who bowls first?' };
  if (!s.batters.length) return { button: 'Choose the first batter', title: 'Who faces the first ball?' };
  if (s.batters.length === 1) return { button: 'Choose the other opener', title: 'Who bats at the other end?' };
  return { button: 'Choose the new batter', title: 'Who bats next?' };
}

function askNext() {
  const s = scoreInnings(match);
  if (!s.need) return;
  const batting = s.need === 'batter';
  $('pick-title').textContent = question(s).title;
  $('pick-list').replaceChildren(...(batting ? waitingBatters(s, match) : freeBowlers(s, match)).map((p) => {
    const button = document.createElement('button');
    button.type = 'button';
    const bowled = s.bowlers.find((b) => b.player === p);
    button.append(row(player(batting ? s.batting : s.bowling, p),
      bowled && !batting ? `${oversText(bowled.balls)} overs, ${bowled.wickets}/${bowled.runs}` : ''));
    button.addEventListener('click', () => {
      $('pick').close();
      addEvent({ type: s.need, player: p });
    });
    return button;
  }));
  $('pick').showModal();
  $('pick').scrollTop = 0;
}
$('choose').addEventListener('click', askNext);
$('pick-close').addEventListener('click', () => $('pick').close());

$('keys').addEventListener('click', ({ target }) => {
  const runs = target.closest('[data-runs]');
  if (runs) addEvent(makeBall(scoreInnings(match), Number(runs.dataset.runs)));
});

$('undo').addEventListener('click', () => {
  match.events.pop();
  saveMatches();
  showScore();
});

// Wicket
const wicketForm = $('wicket-form');
const answer = (name) => wicketForm.elements[name].value;

$('open-wicket').addEventListener('click', () => {
  const s = scoreInnings(match);
  wicketForm.reset();
  wicketForm.elements.out[0].value = s.striker;
  wicketForm.elements.out[1].value = s.nonStriker;
  $('out-striker').textContent = player(s.batting, s.striker);
  $('out-other').textContent = player(s.batting, s.nonStriker);
  $('fielder').replaceChildren(new Option('Not sure', ''), ...match.teams[s.bowling].players.map((p, i) => new Option(p.label, i)));
  showWicketForm();
  $('wicket').showModal();
  $('wicket').scrollTop = 0;
});

function showWicketForm() {
  const how = WICKETS[answer('how')];
  const runout = answer('how') === 'runout';
  const s = scoreInnings(match);
  $('fielder-row').hidden = !how?.fielder;
  if (how?.fielder) $('fielder-title').textContent = how.fielder;
  $('runout-rows').hidden = !runout;
  const out = answer('out');
  $('facing-row').hidden = !out || lastWicket(s, match);
  if (out) $('facing-stayed').textContent = player(s.batting, Number(out) === s.striker ? s.nonStriker : s.striker);
  $('wicket-error').hidden = true;
}
wicketForm.addEventListener('change', showWicketForm);

wicketForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const s = scoreInnings(match);
  const how = answer('how');
  const runout = how === 'runout';
  const problem = !how ? 'Choose how the batter got out.'
    : runout && !answer('out') ? 'Choose who was run out.'
    : runout && !lastWicket(s, match) && !answer('facing') ? 'Choose who faces the next ball.' : '';
  if (problem) {
    $('wicket-error').textContent = problem;
    $('wicket-error').hidden = false;
    $('wicket-error').scrollIntoView({ block: 'nearest' });
    return;
  }
  const fielder = WICKETS[how].fielder && $('fielder').value !== '' ? Number($('fielder').value) : null;
  $('wicket').close();
  addEvent(makeBall(s, runout ? Number(answer('ran')) : 0, {
    how,
    out: runout ? Number(answer('out')) : s.striker,
    fielder,
    facing: runout && !lastWicket(s, match) ? answer('facing') : null,
  }));
});
$('wicket-close').addEventListener('click', () => $('wicket').close());

// Matches on the dashboard, newest first.
function showRecent() {
  $('no-matches').hidden = matches.length > 0;
  $('recent').replaceChildren(...matches.slice(0, 5).map((m) => {
    const s = scoreInnings(m);
    const button = document.createElement('button');
    button.type = 'button';
    const line = row(`${m.teams[0].name} vs ${m.teams[1].name}`, `${s.runs}/${s.wickets}`);
    const note = document.createElement('small');
    note.textContent = s.done ? 'First innings complete'
      : `${m.teams[s.batting].name} batting, ${oversText(s.balls)} of ${m.overs} overs. Tap to continue.`;
    button.append(line, note);
    button.addEventListener('click', () => openMatch(m.id));
    return button;
  }));
}
