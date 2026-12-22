// Wagon wheel: marking shots while scoring, and the details screen that shows them.
// Uses match and askNext from scorer.js, table and element from card.js, and score.js.

// The ground from above, cut into regions. The batter is in the middle, facing down.
// For a left-hander everything is flipped, so third man is on the other side.
function drawGround(left, runsIn = null) {
  const flip = ([x, y]) => `${(left ? -x : x).toFixed(1)} ${y.toFixed(1)}`;
  const slices = REGIONS.map((name, i) =>
    `<path class="slice" data-region="${i}" d="M0 0L${flip(pointIn(i, 100, 0))}A100 100 0 0 ${left ? 1 : 0} ${flip(pointIn(i, 100, 1))}Z"/>`);
  return `${slices.join('')}<circle class="ring" r="50"/><rect class="pitch" x="-4" y="0" width="8" height="30" rx="1"/>
    <g class="shots"></g><circle class="batter" r="4"/>${REGIONS.map((name, i) => {
    const [x, y] = flip(pointIn(i, 70)).split(' ');
    return `<text x="${x}" y="${runsIn ? y - 3 : Number(y) + 3}">${name}</text>${runsIn ? `<text class="total" x="${x}" y="${Number(y) + 9}">${runsIn[i]}</text>` : ''}`;
  }).join('')}`;
}

let shotBall = null; // The ball being marked. It's already saved, so skipping is always safe.
let shotBatter = null;
function askShot(ball) {
  shotBall = ball;
  shotBatter = match.teams[inningsNow().batting].players[ball.striker];
  $('shot-text').textContent = `${runs(ball.runs)}. Tap the region.`;
  $('hand-title').textContent = `${shotBatter.label} bats`;
  for (const radio of document.querySelectorAll('[name=hand]')) radio.checked = (radio.value === 'left') === Boolean(shotBatter.left);
  drawShotGround();
  $('shot').showModal();
}
function drawShotGround() {
  $('shot-ground').innerHTML = drawGround(shotBatter.left);
  for (const slice of $('shot-ground').querySelectorAll('.slice')) {
    slice.setAttribute('role', 'button');
    slice.setAttribute('tabindex', '0');
    slice.setAttribute('aria-label', REGIONS[slice.dataset.region]);
  }
}
for (const radio of document.querySelectorAll('[name=hand]')) {
  radio.addEventListener('change', () => {
    shotBatter.left = radio.value === 'left';
    saveMatches();
    drawShotGround();
  });
}
// The slice that was tapped decides the region. The exact spot is only for drawing the line.
$('shot-ground').addEventListener('click', ({ target, clientX, clientY }) => {
  const slice = target.closest('.slice');
  if (!slice || !shotBall) return;
  const box = $('shot-ground').getBoundingClientRect();
  const x = ((clientX - box.left) / box.width) * 206 - 103;
  const y = ((clientY - box.top) / box.height) * 206 - 103;
  markShot(Number(slice.dataset.region), [shotBatter.left ? -x : x, y]);
});
$('shot-ground').addEventListener('keydown', (event) => {
  const slice = event.target.closest('.slice');
  if (!slice || !shotBall || (event.key !== 'Enter' && event.key !== ' ')) return;
  event.preventDefault();
  const region = Number(slice.dataset.region);
  markShot(region, pointIn(region, 60));
});
function markShot(region, [x, y]) {
  shotBall.region = region;
  shotBall.shot = placeShot(x, y, shotBall.runs);
  saveMatches();
  showScore();
  finishShot();
}
$('shot-skip').addEventListener('click', finishShot);

function finishShot() {
  if (!shotBall) return;
  shotBall = null;
  $('shot').close();
  if (match && !$('score').hidden) askNext();
}
// Closed with the Escape key or the phone's back button. This event can arrive late, so
// it's ignored when the next ball's question is already open.
$('shot').addEventListener('close', () => { if (!$('shot').open) finishShot(); });

// Details screen
let chosen = { innings: null, batter: '' }; // An empty batter means the whole team.

const SHOTS = [
  { name: '1s, 2s, 3s', className: 'ran', has: (n) => n < 4 },
  { name: '4s', className: 'four', has: (n) => n === 4 },
  { name: '6s', className: 'six', has: (n) => n === 6 },
];

function showDetails() {
  if (!match) return false;
  const { innings } = scoreMatch(match);
  chosen.innings = Math.min(chosen.innings ?? innings.length - 1, innings.length - 1);
  const s = innings[chosen.innings];
  if (!s.batters.some((b) => String(b.player) === chosen.batter)) chosen.batter = '';

  const option = (value, text) => new Option(text, value);
  $('pick-innings').replaceChildren(...innings.map((n, i) =>
    option(i, [match.teams[n.batting].name, isTest(match) && inningsName(innings, i)].filter(Boolean).join(', '))));
  $('pick-innings').value = chosen.innings;
  $('pick-batter').replaceChildren(option('', 'Whole team'), ...s.batters.map((b) => option(b.player, player(s.batting, b.player))));
  $('pick-batter').value = chosen.batter;

  const mine = (p) => chosen.batter === '' || String(p) === chosen.batter;
  showWheel(s, s.log.filter((ball) => ball.runs && mine(ball.striker)));

  const pairs = matchUps(s).filter((pair) => mine(pair.batter));
  $('versus').replaceChildren(...(pairs.length ? [table(chosen.batter === '' ? 'Batter' : 'Bowler',
    [['R', 'Runs'], ['B', 'Balls'], ['4s', 'Fours'], ['6s', 'Sixes'], ['SR', 'Strike rate']],
    pairs.map((p) => {
      const bowler = player(s.bowling, p.bowler);
      const cells = [p.runs, p.balls, p.fours, p.sixes, p.balls ? (p.runs * 100 / p.balls).toFixed(1) : '-'];
      return chosen.batter === ''
        ? { name: player(s.batting, p.batter), note: `against ${bowler}${p.out ? ', out' : ''}`, cells }
        : { name: bowler, note: p.out ? 'Took the wicket' : '', cells };
    }))] : [element('p', 'No balls faced yet.')]));
  return true;
}

function showWheel(s, scoring) {
  $('wheel-off').hidden = Boolean(match.wagon);
  $('wheel').hidden = !match.wagon;
  if (!match.wagon) return;
  const marked = scoring.filter(shotOf);
  const svg = (tag, attributes) => {
    const made = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value);
    return made;
  };
  const kind = (ball) => SHOTS.find((shot) => shot.has(ball.runs));
  const isLeft = (p) => Boolean(match.teams[s.batting].players[p].left);
  const left = chosen.batter !== '' && isLeft(chosen.batter);
  const totals = regionTotals(marked);
  $('wheel-ground').innerHTML = drawGround(left, totals.map((region) => region.runs));
  // Boundaries go on top, so they aren't hidden under the singles.
  for (const ball of [...marked].sort((a, b) => a.runs - b.runs)) {
    const { spot, region } = shotOf(ball);
    const [x, y] = [left ? -spot[0] : spot[0], spot[1]];
    const ends = { x1: 0, y1: 0, x2: x, y2: y };
    const shot = svg('g', { class: `shot ${kind(ball).className}` });
    shot.append(svg('line', ends), svg('circle', { cx: x, cy: y, r: 2.6 }), svg('line', { ...ends, class: 'touch' }));
    shot.addEventListener('click', () => {
      $('wheel-note').textContent = `${player(s.batting, ball.striker)}: ${runs(ball.runs)} to ${REGIONS[region].toLowerCase()}, off ${player(s.bowling, ball.bowler)}`;
    });
    $('wheel-ground').querySelector('.shots').append(shot);
  }
  $('wheel-ground').setAttribute('aria-label', `Wagon wheel with ${count(marked.length, 'shot')}`);
  const all = totals.reduce((sum, region) => sum + region.runs, 0);
  $('regions').replaceChildren(...(all ? [table('Region', [['Runs', 'Runs'], ['Shots', 'Shots'], ['Share', 'Share of runs']],
    totals.filter((region) => region.shots).sort((a, b) => b.runs - a.runs)
      .map((region) => ({ name: region.name, cells: [region.runs, region.shots, `${Math.round(region.runs * 100 / all)}%`] })))] : []));
  if (chosen.batter === '' && marked.some((ball) => isLeft(ball.striker))) {
    $('regions').append(element('p', 'Shots by left-handed batters are flipped, so the region names match.'));
  }
  $('wheel-key').replaceChildren(...SHOTS.map((shot) => {
    const item = element('li', '', shot.className);
    item.append(element('i'), `${shot.name}: ${scoring.filter((ball) => shot.has(ball.runs)).length}`);
    return item;
  }));
  const missing = scoring.length - marked.length;
  $('wheel-note').textContent = !scoring.length ? 'No runs off the bat yet.'
    : missing ? `${count(missing, 'scoring shot')} not marked on the ground.`
    : 'Tap a line to see the shot.';
}

$('pick-innings').addEventListener('change', ({ target }) => {
  chosen = { innings: Number(target.value), batter: '' };
  showDetails();
});
$('pick-batter').addEventListener('change', ({ target }) => {
  chosen.batter = target.value;
  showDetails();
});
