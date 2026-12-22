// Scoring screen. Uses $, store, and openFromHome from app.js, and the rules from score.js.
let matches = readMatches(store.get('matches'));
let match = matches.find((m) => m.id === store.get('open')) || null;

function readMatches(json) {
  try {
    const list = JSON.parse(json);
    return Array.isArray(list) ? list.filter((m) => {
      try { scoreMatch(m); return Boolean(m.id); } catch { return false; }
    }) : [];
  } catch { return []; }
}

function saveMatches() {
  $('score-warning').hidden = store.set('matches', JSON.stringify(matches));
  syncLive();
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
  syncLive(); // After a restart, sends anything the online copy missed.
  if (!match.events.length) askNext();
}

function addEvent(event) {
  match.events.push(event);
  saveMatches();
  showScore();
  callBall();
  if (match.wagon && event.type === 'ball' && event.runs && !event.wicket) askShot(event);
  else askNext();
}

const inningsNow = () => scoreMatch(match).current;
const player = (team, p) => match.teams[team].players[p].label;

function showScore() {
  if (!match) return false;
  const score = scoreMatch(match);
  const { innings, current: s, target, chasing, result } = score;
  const test = isTest(match);
  const team = match.teams[s.batting].name;
  $('score-title').textContent = `${match.teams[0].name} vs ${match.teams[1].name}`;
  showBoard(match);

  $('keys').hidden = Boolean(s.need || s.done);
  $('choose').hidden = !s.need;
  $('choose').textContent = question(s).button;
  $('innings-over').hidden = !s.done;
  $('start-second').hidden = chasing || !s.done || Boolean(result);
  $('start-second').textContent = `Start ${['', 'second', 'third', 'fourth'][innings.length]} innings`;
  $('follow-on').hidden = !score.canFollowOn;
  $('follow-on').textContent = `${team} follow on`;
  $('open-end').hidden = !test || Boolean(result) || !s.bowlers.length;
  $('full-card').hidden = !result;
  $('open-card').hidden = !innings[0].bowlers.length;
  if (result) {
    $('innings-title').textContent = resultText(match, result);
    $('innings-text').textContent = innings.map((n) =>
      `${match.teams[n.batting].name} ${scoreText(n)} (${oversText(n.balls)} overs)`).join('\n');
  } else if (s.done && target === null) {
    $('innings-title').textContent = statusText(match);
    $('innings-text').textContent = score.canFollowOn
      ? `${match.teams[s.bowling].name} can bat again, or make ${team} follow on. The lead needed is usually 200 in a five-day match, 150 in three or four days, 100 in two days, and 75 in one day.`
      : `${match.teams[s.bowling].name} bat next.`;
  } else if (s.done) {
    $('innings-title').textContent = `${match.teams[s.bowling].name} need ${target} to win`;
    $('innings-text').textContent = `${team} ${['all out', 'closed'].includes(s.done) ? 'were all out for' : 'made'} ${s.runs}/${s.wickets} in ${oversText(s.balls)} overs.`;
  }
  showLive();
  $('open-voice').classList.toggle('off', !match.voice);
  $('open-voice').setAttribute('aria-label', `Voice calls: ${match.voice ? LANGUAGES[match.voice] : 'off'}`);
  const last = match.events.at(-1);
  $('undo').hidden = !last;
  if (last) $('undo').textContent = `Undo ${undoName(last)}`;
  return true;
}

// The score, the batters and bowler, and the current over. The watch screen has its own
// copy of these boxes, with the same names after a prefix.
function showBoard(m, prefix = '') {
  const at = (id) => $(prefix + id);
  const score = scoreMatch(m);
  const { innings, current: s, target, chasing, result } = score;
  const test = isTest(m);
  const team = m.teams[s.batting].name;
  at('board-team').textContent = chasing && !result ? `${team} chasing ${target}`
    : test ? `${team}, ${inningsName(innings, innings.length - 1)}` : team;
  at('board-score').textContent = `${s.runs}/${s.wickets}`;
  at('board-overs').textContent = test ? `${oversText(s.balls)} overs` : `${oversText(s.balls)} of ${count(m.overs, 'over')}`;
  at('board-rate').textContent = `Run rate ${runRate(s.runs, s.balls)}`;
  const left = m.overs * 6 - s.balls;
  at('board-score').classList.toggle('long', at('board-score').textContent.length > 4);
  if (chasing && !result) at('board-rate').textContent = `Need ${target - s.runs} off ${left}`;
  at('board-extras').textContent = chasing && !result ? `Rate needed ${runRate(target - s.runs, left)}` : `Extras ${Object.values(s.extras).reduce((sum, n) => sum + n, 0)}`;
  if (test && !result && innings.length > 1) {
    const { lead } = score;
    if (chasing) at('board-extras').textContent = `${count(wicketsLeft(s), 'wicket')} left`;
    at('board-rate').textContent = chasing ? `Need ${target - s.runs} to win`
      : lead ? `${lead > 0 ? 'Lead' : 'Trail'} by ${Math.abs(lead)}` : 'Scores level';
  }
  at('free-hit').hidden = !s.freeHit || Boolean(s.done);

  const rows = [s.striker, s.nonStriker].filter((p) => p !== null).sort((a, b) =>
    s.batters.findIndex((x) => x.player === a) - s.batters.findIndex((x) => x.player === b));
  at('batting').replaceChildren(...rows.map((p) => {
    const b = s.batters.find((x) => x.player === p);
    return row(m.teams[s.batting].players[p].label, `${b.runs} (${b.balls})`, p === s.striker && !s.done, s.alone ? 'batting alone' : 'on strike');
  }));
  const bowler = s.bowlers.find((b) => b.player === (s.bowler ?? s.lastBowler));
  at('bowling').replaceChildren(...(bowler
    ? [row(m.teams[s.bowling].players[bowler.player].label, `${bowler.wickets}/${bowler.runs} (${oversText(bowler.balls)})`)] : []));

  at('over-title').textContent = s.overDone ? 'Last over' : 'This over';
  at('over-balls').replaceChildren(...s.over.map((ball) => {
    const chip = document.createElement('li');
    chip.textContent = ballText(ball);
    if (ball.wicket) chip.className = 'out';
    else if (ball.runs >= 4) chip.className = 'hit';
    return chip;
  }));
  at('over-row').hidden = !s.bowlers.length;
  // One line, so a long over never moves the buttons. Slide to the latest ball.
  requestAnimationFrame(() => { at('over-balls').scrollLeft = at('over-balls').scrollWidth; });
}

function row(name, figures, facing = false, badge = 'on strike') {
  const line = document.createElement('div');
  line.className = facing ? 'facing' : '';
  const label = document.createElement('span');
  label.textContent = name;
  if (facing) {
    const note = document.createElement('small');
    note.textContent = badge;
    label.append(' ', note);
  }
  const value = document.createElement('b');
  value.textContent = figures;
  line.append(label, value);
  return line;
}

// How a ball looks in the over: 4, W, 1W, Wd, Wd+1, Nb+4, 2b, 1lb.
function ballText({ runs, extras, wicket }) {
  const ran = extras?.ran || 0;
  const out = wicket ? 'W' : '';
  if (!extras) return out ? `${runs || ''}W` : String(runs);
  if (extras.type === 'bye' || extras.type === 'legbye') return `${ran}${extras.type === 'bye' ? 'b' : 'lb'}${out}`;
  const more = runs ? `+${runs}` : ran ? `+${ran}${extras.type === 'noball' ? 'b' : ''}` : '';
  return `${extras.type === 'wide' ? 'Wd' : 'Nb'}${more}${out && ` ${out}`}`;
}

const EXTRAS = {
  wide: { name: 'Wide', undo: 'wide' },
  noball: { name: 'No-ball', undo: 'no-ball' },
  bye: { name: 'Bye', undo: 'bye' },
  legbye: { name: 'Leg bye', undo: 'leg bye' },
};

function undoName(event) {
  if (event.type === 'innings') return event.followOn ? 'follow-on' : isTest(match) ? 'start of innings' : 'start of second innings';
  if (event.type === 'declare') return 'declaration';
  if (event.type === 'draw') return 'draw';
  if (event.type === 'swap') return 'change of strike';
  if (event.type === 'retire') return 'retirement';
  if (event.type === 'join') return 'late player';
  if (event.type === 'close') return inningsNow().alone ? 'last man batting' : 'end of innings';
  if (event.type === 'bowler' && event.fix) return 'correction of bowler';
  if (event.type !== 'ball') return `choice of ${event.type}`;
  if (event.wicket) return 'wicket';
  if (event.extras) return EXTRAS[event.extras.type].undo;
  const shot = shotOf(event);
  return (event.runs ? runs(event.runs) : 'dot ball') + (shot ? ` to ${REGIONS[shot.region].toLowerCase()}` : '');
}

// What the app needs to know before the next ball.
function question(s) {
  if (s.need === 'bowler') return { button: 'Choose the bowler', title: s.balls ? 'Who bowls the next over?' : 'Who bowls first?' };
  if (!s.batters.length) return { button: 'Choose the first batter', title: 'Who faces the first ball?' };
  if (s.batters.length === 1) return { button: 'Choose the other opener', title: 'Who bats at the other end?' };
  return { button: 'Choose the new batter', title: 'Who bats next?' };
}

function askNext() {
  const s = inningsNow();
  if (!s.need) return;
  const batting = s.need === 'batter';
  const options = (batting ? waitingBatters(s) : freeBowlers(s)).map((p) => ({
    name: player(batting ? s.batting : s.bowling, p),
    ...(batting ? hurtFigures(s, p) : bowlingFigures(s, p)),
    choose: () => addEvent({ type: s.need, player: p }),
  }));
  if (batting && !yetToBat(s).length) {
    const last = s.striker ?? s.nonStriker;
    const alone = s.lastMan && last !== null;
    options.push({
      name: alone ? 'Nobody else can bat' : 'Nobody can bat',
      note: alone ? `${player(s.batting, last)} bats alone` : 'Ends the innings',
      choose: () => addEvent({ type: 'close' }),
    });
  }
  pickFrom(question(s).title, options);
}

const bowlingFigures = (s, p) => {
  const b = s.bowlers.find((x) => x.player === p);
  return b ? { figures: `${oversText(b.balls)} overs, ${b.wickets}/${b.runs}` } : {};
};
const hurtFigures = (s, p) => {
  const b = s.batters.find((x) => x.player === p);
  return b ? { figures: `${b.runs} (${b.balls})`, note: 'Retired hurt, can carry on' } : {};
};

// A question with a list of answers: [{ name, figures, note, choose }]
function pickFrom(title, options) {
  $('pick-title').textContent = title;
  $('pick-list').replaceChildren(...options.map(({ name, figures = '', note = '', choose }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.append(row(name, figures));
    if (note) {
      const small = document.createElement('small');
      small.textContent = note;
      button.append(small);
    }
    button.addEventListener('click', () => {
      $('pick').close();
      choose();
    });
    return button;
  }));
  $('pick').showModal();
  $('pick').scrollTop = 0;
}
$('choose').addEventListener('click', askNext);
$('start-second').addEventListener('click', () => addEvent({ type: 'innings' }));
$('follow-on').addEventListener('click', () => addEvent({ type: 'innings', followOn: true }));

// Test matches can stop early: the batting team declares, or time runs out.
$('open-end').addEventListener('click', () => {
  const { current: s, chasing } = scoreMatch(match);
  $('declare').hidden = Boolean(s.done) || chasing;
  $('declare').textContent = `${match.teams[s.batting].name} declare at ${scoreText(s)}`;
  $('end').showModal();
});
$('declare').addEventListener('click', () => {
  $('end').close();
  addEvent({ type: 'declare' });
});
$('draw').addEventListener('click', () => {
  $('end').close();
  addEvent({ type: 'draw' });
});
$('end-close').addEventListener('click', () => $('end').close());
$('pick-close').addEventListener('click', () => $('pick').close());

$('keys').addEventListener('click', ({ target }) => {
  const runs = target.closest('[data-runs]');
  if (runs) addEvent(makeBall(inningsNow(), Number(runs.dataset.runs)));
  const extra = target.closest('[data-extra]');
  if (extra) openExtra(extra.dataset.extra);
});

// Extras: one more tap says how many runs came from the ball.
let extraType = null; // The extra being entered, also used by the wicket form.
function openExtra(type) {
  extraType = type;
  const added = rule(match, type);
  $('extra-title').textContent = EXTRAS[type].name;
  $('extra-text').textContent = added
    ? `${runs(added.runs)} added${added.again ? ', and the ball is bowled again' : '. The ball is not bowled again'}.` : '';
  const groups = {
    wide: [['Runs they ran as well', 'ran', [0, 1, 2, 3, 4]]],
    noball: [['Runs off the bat', 'runs', [0, 1, 2, 3, 4, 6]], ['Or byes', 'ran', [1, 2, 3, 4]]],
    bye: [['How many byes?', 'ran', [1, 2, 3, 4]]],
    legbye: [['How many leg byes?', 'ran', [1, 2, 3, 4]]],
  }[type];
  $('extra-runs').replaceChildren(...groups.flatMap(([title, kind, options]) => {
    const heading = document.createElement('p');
    heading.textContent = title;
    const buttons = document.createElement('div');
    buttons.className = 'extra-keys';
    buttons.style.setProperty('--columns', options.length === 6 ? 3 : options.length);
    buttons.append(...options.map((n) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = n;
      button.setAttribute('aria-label', `${title}: ${n}`);
      button.addEventListener('click', () => {
        $('extra').close();
        addEvent(makeBall(inningsNow(), kind === 'runs' ? n : 0, null, { type, ran: kind === 'ran' ? n : 0 }));
      });
      return button;
    }));
    return [heading, buttons];
  }));
  $('extra').showModal();
  $('extra').scrollTop = 0;
}
$('extra-close').addEventListener('click', () => $('extra').close());
$('extra-wicket').addEventListener('click', () => {
  $('extra').close();
  openWicket(extraType);
});

$('undo').addEventListener('click', () => {
  const last = match.events.pop();
  if (last.type === 'join') match.teams[last.team].players.pop(); // Always the last in the list.
  hush();
  saveMatches();
  showScore();
});

// Wicket
const wicketForm = $('wicket-form');
const answer = (name) => wicketForm.elements[name].value;

$('open-wicket').addEventListener('click', () => openWicket(null));

function openWicket(type) {
  extraType = type;
  const s = inningsNow();
  wicketForm.reset();
  const possible = possibleWickets(s, type);
  for (const radio of wicketForm.elements.how) {
    radio.parentElement.hidden = !possible.includes(radio.value);
    radio.checked = possible.length === 1 && radio.value === possible[0];
  }
  $('wicket-title').textContent = type ? `Wicket on a ${EXTRAS[type].undo}` : 'How did they get out?';
  $('wicket-note').hidden = possible.length > 1;
  $('wicket-note').textContent = `Only a run out is possible on a ${type ? EXTRAS[type].undo : 'free hit'}.`;
  $('ran-title').textContent = type === 'noball' ? 'Runs off the bat before the run out' : 'Runs completed before the run out';
  wicketForm.elements.out[0].value = s.striker;
  wicketForm.elements.out[1].value = s.nonStriker;
  $('out-striker').textContent = player(s.batting, s.striker);
  $('out-row').hidden = s.alone;
  wicketForm.elements.out[0].checked = s.alone;
  if (!s.alone) $('out-other').textContent = player(s.batting, s.nonStriker);
  $('fielder').replaceChildren(new Option('Not sure', ''), ...match.teams[s.bowling].players.map((p, i) => new Option(p.label, i)));
  showWicketForm();
  $('wicket').showModal();
  $('wicket').scrollTop = 0;
}

function showWicketForm() {
  const how = WICKETS[answer('how')];
  const runout = answer('how') === 'runout';
  const s = inningsNow();
  $('fielder-row').hidden = !how?.fielder;
  if (how?.fielder) $('fielder-title').textContent = how.fielder;
  $('runout-rows').hidden = !runout;
  const out = answer('out');
  $('facing-row').hidden = !out || lastWicket(s, match, extraType);
  if (out && !s.alone) $('facing-stayed').textContent = player(s.batting, Number(out) === s.striker ? s.nonStriker : s.striker);
  $('wicket-error').hidden = true;
}
wicketForm.addEventListener('change', showWicketForm);

wicketForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const s = inningsNow();
  const how = answer('how');
  const runout = how === 'runout';
  const problem = !how ? 'Choose how the batter got out.'
    : runout && !answer('out') ? 'Choose who was run out.'
    : runout && !lastWicket(s, match, extraType) && !answer('facing') ? 'Choose who faces the next ball.' : '';
  if (problem) {
    $('wicket-error').textContent = problem;
    $('wicket-error').hidden = false;
    $('wicket-error').scrollIntoView({ block: 'nearest' });
    return;
  }
  const fielder = WICKETS[how].fielder && $('fielder').value !== '' ? Number($('fielder').value) : null;
  $('wicket').close();
  const ran = runout ? Number(answer('ran')) : 0;
  const offBat = !extraType || extraType === 'noball';
  addEvent(makeBall(s, offBat ? ran : 0, {
    how,
    out: runout ? Number(answer('out')) : s.striker,
    fielder,
    facing: runout && !lastWicket(s, match, extraType) ? answer('facing') : null,
  }, extraType ? { type: extraType, ran: offBat ? 0 : ran } : null));
});
$('wicket-close').addEventListener('click', () => $('wicket').close());

// Matches on the dashboard, newest first.
// A match as a button with both scores, for the dashboard and My matches.
function matchButton(m, open) {
  const { innings, current: s, chasing, result } = scoreMatch(m);
  const button = document.createElement('button');
  button.type = 'button';
  const lines = m.teams.map((team, t) => {
    const scores = innings.filter((x) => x.batting === t).map(scoreText).join(' & ');
    const line = row(team.name, scores || 'Yet to bat');
    if (!scores) line.className = 'waiting';
    return line;
  });
  const note = document.createElement('small');
  note.textContent = result ? resultText(m, result)
    : isTest(m) ? `${statusText(m)}. Tap to continue.`
    : s.done ? 'Second innings next. Tap to continue.'
    : chasing ? `${needText(m, s)}. Tap to continue.`
    : `${oversText(s.balls)} of ${count(m.overs, 'over')}. Tap to continue.`;
  button.append(...lines, note);
  button.addEventListener('click', open);
  return button;
}

function showRecent() {
  $('no-matches').hidden = matches.length > 0;
  $('recent').replaceChildren(...matches.slice(0, 5).map((m) => matchButton(m, () => openMatch(m.id))));
}
