// Wagon wheel: marking shots while scoring, and the details screen that shows them.
// Uses match and askNext from scorer.js, table and element from card.js, and score.js.

// The ground from above. The batter is near the middle, facing down towards the bowler.
const GROUND = `<circle class="grass" r="100"/><circle class="ring" r="55"/><rect class="pitch" x="-5" y="-19" width="10" height="38" rx="1"/>
  <text y="-82">Behind batter</text><text y="90">Straight</text>`;

$('shot-ground').innerHTML = `${GROUND}<circle class="batter" cx="${BATTER[0]}" cy="${BATTER[1]}" r="4"/>`;

let shotBall = null; // The ball being marked. It's already saved, so skipping is always safe.
function askShot(ball) {
  shotBall = ball;
  $('shot-text').textContent = `${runs(ball.runs)}. Tap the place on the ground.`;
  $('shot').showModal();
}
$('shot-ground').addEventListener('click', ({ clientX, clientY }) => {
  if (!shotBall) return;
  const box = $('shot-ground').getBoundingClientRect();
  const x = ((clientX - box.left) / box.width) * 210 - 105;
  const y = ((clientY - box.top) / box.height) * 210 - 105;
  shotBall.shot = placeShot(x, y, shotBall.runs);
  saveMatches();
  finishShot();
});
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
  const marked = scoring.filter((ball) => ball.shot);
  const svg = (tag, attributes) => {
    const made = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value);
    return made;
  };
  const kind = (ball) => SHOTS.find((shot) => shot.has(ball.runs));
  $('wheel-ground').innerHTML = GROUND;
  // Boundaries go on top, so they aren't hidden under the singles.
  for (const ball of [...marked].sort((a, b) => a.runs - b.runs)) {
    const [x, y] = ball.shot;
    const ends = { x1: BATTER[0], y1: BATTER[1], x2: x, y2: y };
    const shot = svg('g', { class: `shot ${kind(ball).className}` });
    shot.append(svg('line', ends), svg('circle', { cx: x, cy: y, r: 2.6 }), svg('line', { ...ends, class: 'touch' }));
    shot.addEventListener('click', () => {
      $('wheel-note').textContent = `${player(s.batting, ball.striker)}: ${runs(ball.runs)} off ${player(s.bowling, ball.bowler)}`;
    });
    $('wheel-ground').append(shot);
  }
  $('wheel-ground').append(svg('circle', { class: 'batter', cx: BATTER[0], cy: BATTER[1], r: 3 }));
  $('wheel-ground').setAttribute('aria-label', `Wagon wheel with ${count(marked.length, 'shot')}`);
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
