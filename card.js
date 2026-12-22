// Scorecard screen. Uses $ and go from app.js, match from scorer.js, and the words from score.js.
function element(tag, text = '', className = '') {
  const made = document.createElement(tag);
  made.textContent = text;
  if (className) made.className = className;
  return made;
}

// columns: [heading, spoken heading]. rows: { name, note, cells }.
function table(title, columns, rows) {
  const made = element('table');
  const head = made.createTHead().insertRow();
  head.append(element('th', title));
  for (const [short, full] of columns) {
    const th = element('th', short);
    th.setAttribute('aria-label', full);
    head.append(th);
  }
  for (const th of head.cells) th.scope = 'col';
  const body = made.createTBody();
  for (const { name, note, cells } of rows) {
    const line = body.insertRow();
    const th = element('th', name);
    th.scope = 'row';
    if (note) th.append(element('small', note));
    line.append(th, ...cells.map((cell) => element('td', cell)));
  }
  return made;
}

// Both teams' batting and bowling, for the scorecard and the watch screen.
function inningsSections(m) {
  return scoreCard(m).map((n) => {
    const section = element('section', '', 'innings');
    const title = element('h2');
    title.append(element('span', [n.team, n.which].filter(Boolean).join(', ')), element('b', n.score));
    section.append(title, element('p', `${n.overs} overs, run rate ${n.rate}`));
    if (n.batters.length) {
      section.append(table('Batting', [['R', 'Runs'], ['B', 'Balls'], ['4s', 'Fours'], ['6s', 'Sixes'], ['SR', 'Strike rate']],
        n.batters.map((b) => ({ name: b.name, note: b.how, cells: [b.runs, b.balls, b.fours, b.sixes, b.strikeRate] }))));
    }
    const facts = [
      ['Extras', n.extras + (n.extrasText ? ` (${n.extrasText})` : '')],
      [n.waitingTitle, n.waiting.join(', ')],
      ['Fall of wickets', n.falls.join(', ')],
    ].filter(([, text]) => text);
    section.append(...facts.map(([name, text]) => {
      const line = element('p');
      line.append(element('b', name), ` ${text}`);
      return line;
    }));
    if (n.bowlers.length) {
      section.append(table('Bowling', [['O', 'Overs'], ['M', 'Maidens'], ['R', 'Runs'], ['W', 'Wickets'], ['Econ', 'Economy']],
        n.bowlers.map((b) => ({ name: b.name, cells: [b.overs, b.maidens, b.runs, b.wickets, b.economy] }))));
    }
    return section;
  });
}

function showCard() {
  if (!match) return false;
  $('card-teams').textContent = `${match.teams[0].name} vs ${match.teams[1].name}`;
  $('card-status').textContent = statusText(match);
  const { winner, decision } = match.toss;
  $('card-about').textContent = `${matchDate(match)}. ${match.teams[winner].name} won the toss and chose to ${decision}.`;
  $('card-innings').replaceChildren(...inningsSections(match));
  $('share').href = `https://wa.me/?text=${encodeURIComponent(shareText(match))}`;
  $('copy').textContent = 'Copy scorecard';
  $('open-details').textContent = match.wagon ? 'Wagon wheels and batter v bowler' : 'Batter v bowler';
  $('open-details').hidden = !match.events.some((event) => event.type === 'ball');
  $('open-charts').hidden = $('open-details').hidden;
  $('fix').hidden = !scoreMatch(match).result;
  return true;
}

$('open-details').addEventListener('click', () => {
  chosen = { innings: null, batter: '' };
  go('details');
});
$('fix').addEventListener('click', () => go('score'));
for (const id of ['open-card', 'full-card']) $(id).addEventListener('click', () => go('card'));
$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(shareText(match));
    $('copy').textContent = 'Copied';
  } catch {
    $('copy').textContent = "Couldn't copy. Try WhatsApp instead";
  }
});
