// Charts screen: Manhattan, Worm, run rate, and best player. Uses match and pickFrom from
// scorer.js, element and table from card.js, and the numbers from stats.js.
// A team keeps its color in every chart: the first team is blue, and the second is orange.
const CHART = { width: 300, height: 190, left: 36, right: 12, top: 12, bottom: 24 };
const plot = { right: CHART.width - CHART.right, bottom: CHART.height - CHART.bottom };

const inningsLabel = (all, i) => [match.teams[all[i].batting].name, isTest(match) && inningsName(all, i)].filter(Boolean).join(', ');
// The chart's frame: lines across with numbers on the left, and overs along the bottom.
function frame(x, y, xTicks, yTicks, marks) {
  return yTicks.map((n) => `<line class="grid" x1="${CHART.left}" x2="${plot.right}" y1="${y(n)}" y2="${y(n)}"/><text x="${CHART.left - 6}" y="${y(n) + 4}" text-anchor="end">${n}</text>`).join('')
    + xTicks.map((n) => `<text x="${x(n)}" y="${CHART.height - 6}" text-anchor="middle">${n}</text>`).join('')
    + marks;
}

// Builds one chart with its title, key, and a line of text that follows the finger.
// spots: [{ x, text }], one for each place that can be tapped.
function chartBox({ label, inside, spots, hint }) {
  const box = element('div', '', 'chart');
  const note = element('p', hint, 'chart-note');
  note.setAttribute('role', 'status');
  const holder = element('div');
  holder.innerHTML = `<svg viewBox="0 0 ${CHART.width} ${CHART.height}" role="img" tabindex="0">${inside}<line class="cross" y1="${CHART.top}" y2="${plot.bottom}" visibility="hidden"/></svg>`;
  const svg = holder.firstChild;
  svg.setAttribute('aria-label', `${label}. Use the left and right arrow keys to hear each over.`);
  let at = -1;
  const pick = (i) => {
    at = Math.max(0, Math.min(spots.length - 1, i));
    const cross = svg.querySelector('.cross');
    cross.setAttribute('x1', spots[at].x);
    cross.setAttribute('x2', spots[at].x);
    cross.setAttribute('visibility', 'visible');
    note.textContent = spots[at].text;
  };
  const point = ({ clientX }) => {
    const area = svg.getBoundingClientRect();
    const x = ((clientX - area.left) / area.width) * CHART.width;
    pick(spots.reduce((best, spot, i) => (Math.abs(spot.x - x) < Math.abs(spots[best].x - x) ? i : best), 0));
  };
  svg.addEventListener('pointerdown', point);
  svg.addEventListener('pointermove', point);
  svg.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    pick(at + step);
  });
  box.append(note, svg);
  return box;
}

const key = (items) => {
  const list = element('ul', '', 'chart-key');
  list.append(...items.map(({ name, className }) => {
    const item = element('li');
    item.append(element('i', '', className), name);
    return item;
  }));
  return list;
};
const WICKET_KEY = { name: 'Wicket', className: 'dot' };

// Runs in each over, one chart for each innings, all on the same scale.
function manhattan(innings) {
  const size = blockSize(Math.max(match.overs || 0, ...innings.map((s) => s.overs.length)));
  $('manhattan-about').textContent = size === 1 ? 'Runs in each over.' : `Runs in every ${size} overs.`;
  const blocks = innings.map((s) => overBlocks(s.overs, size));
  const most = Math.max(...blocks.flat().map((b) => b.runs), 1);
  const yTicks = ticks(most, 5);
  const slots = Math.ceil(Math.max(match.overs || 0, ...innings.map((s) => s.overs.length)) / size);
  const slot = (plot.right - CHART.left) / slots;
  const wide = Math.min(24, Math.max(1.5, slot - 2));
  // Room for the wickets above a tall bar.
  const room = (b) => (1 - b.runs / yTicks.at(-1)) * (plot.bottom - CHART.top);
  const top = CHART.top + Math.max(0, ...blocks.flat().filter((b) => b.wickets).map((b) => Math.min(b.wickets, 5) * 9 - 6 - room(b)));
  const y = (n) => plot.bottom - (n / yTicks.at(-1)) * (plot.bottom - top);
  const x = (i) => CHART.left + (i + .5) * slot;
  const r = Math.min(3.5, Math.max(1.5, slot / 2 - .5));
  return blocks.flatMap((list, i) => {
    const team = innings[i].batting;
    const name = inningsLabel(innings, i);
    const bars = list.map((b, n) => {
      const [left, height] = [x(n) - wide / 2, plot.bottom - y(b.runs)];
      const round = Math.min(4, wide / 2, height);
      const bar = b.runs ? `<path class="bar" d="M${left} ${plot.bottom}v${-(height - round)}q0 ${-round} ${round} ${-round}h${wide - 2 * round}q${round} 0 ${round} ${round}v${height - round}z"/>` : '';
      const dots = Array.from({ length: Math.min(b.wickets, 5) }, (_, w) => `<circle class="dot" cx="${x(n)}" cy="${y(b.runs) - 7 - w * 9}" r="${r}"/>`).join('');
      return bar + dots;
    }).join('');
    const xTicks = ticks(slots, 5).slice(1).filter((n) => n <= slots);
    const spots = list.map((b, n) => ({
      x: x(n),
      text: `${b.from === b.to ? `Over ${b.from}` : `Overs ${b.from} to ${b.to}`}: ${count(b.runs, 'run')}${b.wickets ? `, ${count(b.wickets, 'wicket')}` : ''}`,
    }));
    const best = list.reduce((a, b) => (b.runs > a.runs ? b : a));
    const inside = `<g class="team${team}">${frame((n) => x(n - 1), y, [], yTicks, bars)}</g>`
      + xTicks.map((n) => `<text x="${x(n - 1)}" y="${CHART.height - 6}" text-anchor="middle">${n * size}</text>`).join('');
    return [
      element('h3', name),
      chartBox({ label: `${$('manhattan-about').textContent} ${name}`, inside, spots, hint: `Most: ${count(best.runs, 'run')} in ${best.from === best.to ? `over ${best.from}` : `overs ${best.from} to ${best.to}`}` }),
    ];
  });
}

// One line for each innings. value turns an over into a number, or null to leave it out.
function lines(innings, { label, value, show, start, wickets }) {
  const longest = Math.max(match.overs || 0, ...innings.map((s) => s.overs.length));
  const series = innings.map((s, i) => ({
    name: inningsLabel(innings, i),
    className: `team${s.batting}${isTest(match) && inningsName(innings, i) === '2nd innings' ? ' second' : ''}`,
    points: s.overs.map((over) => [over.balls / 6, value(over)]).filter(([balls]) => balls),
    falls: wickets ? s.falls.map((fall) => [fall.balls / 6, fall.runs]) : [],
    overs: s.overs,
  }));
  const yTicks = ticks(Math.max(...series.flatMap((s) => s.points.map((p) => p[1])), 1), 5);
  const x = (n) => CHART.left + (n / longest) * (plot.right - CHART.left);
  const y = (n) => plot.bottom - (n / yTicks.at(-1)) * (plot.bottom - CHART.top);
  const xTicks = ticks(longest, 5).filter((n) => n <= longest);
  const marks = series.map((s) => {
    const points = start ? [[0, 0], ...s.points] : s.points;
    if (!points.length) return '';
    const last = points.at(-1);
    return `<g class="${s.className}"><polyline class="line" points="${points.map((p) => `${x(p[0])},${y(p[1])}`).join(' ')}"/>`
      + (wickets ? s.falls : [last]).map((p) => `<circle class="dot" cx="${x(p[0])}" cy="${y(p[1])}" r="4"/>`).join('') + '</g>';
  }).join('');
  const overs = Math.max(...series.map((s) => s.overs.length));
  const spots = Array.from({ length: overs }, (_, i) => ({
    x: x(Math.min(i + 1, longest)),
    text: `Over ${i + 1}: ${series.filter((s) => s.overs[i]).map((s) => `${s.name} ${show(s.overs[i])}`).join(', ')}`,
  }));
  return [
    key([...series, ...(wickets ? [WICKET_KEY] : [])]),
    chartBox({ label, inside: frame(x, y, xTicks, yTicks, marks), spots, hint: 'Slide along to see each over.' }),
  ];
}

function bestPlayerList() {
  const top = bestPlayers(match).slice(0, 5);
  if (!top.length) return [element('p', 'No points yet.')];
  const list = element('ol', '', 'best');
  list.append(...top.map((p) => {
    const item = element('li', '', `team${p.team}`);
    const did = [
      p.batted && `${p.runs} (${p.balls})`,
      p.bowled && `${p.wickets}/${p.conceded}`,
      p.fielding && `${p.fielding} in the field`,
    ].filter(Boolean).join(', ');
    const name = element('div');
    name.append(element('span', player(p.team, p.player)), element('b', p.points));
    const bar = element('i');
    bar.style.width = `${(p.points / top[0].points) * 100}%`;
    item.append(name, bar, element('small', `${match.teams[p.team].name}: ${did}`));
    return item;
  }));
  return [list];
}

function numbers(innings) {
  return innings.flatMap((s, i) => [element('h3', inningsLabel(innings, i)), table('Over', [['R', 'Runs'], ['W', 'Wickets'], ['Total', 'Total'], ['Rate', 'Run rate']],
    s.overs.map((over, n) => ({ name: String(n + 1), cells: [over.runs, over.wickets, `${over.total}/${over.down}`, runRate(over.total, over.balls)] })))]);
}

function showCharts() {
  if (!match) return false;
  const score = scoreMatch(match);
  const innings = score.innings.filter((s) => s.overs.length);
  if (!innings.length) return false;
  $('charts-teams').textContent = `${match.teams[0].name} vs ${match.teams[1].name}`;
  $('charts-status').textContent = statusText(match);
  const best = bestPlayers(match);
  const tied = best.filter((p) => p.points === best[0].points);
  $('best-title').textContent = score.result ? 'Best player' : 'Best player so far';
  $('best-name').textContent = tied.map((p) => player(p.team, p.player)).join(' and ');
  $('best-name').hidden = !best.length || tied.length > 3;
  $('best-list').replaceChildren(...bestPlayerList());
  $('manhattan').replaceChildren(key([WICKET_KEY]), ...manhattan(innings));
  $('worm').replaceChildren(...lines(innings, { label: 'Total runs after each over', value: (over) => over.total, show: (over) => `${over.total}/${over.down}`, start: true, wickets: true }));
  $('rates').replaceChildren(...lines(innings, { label: 'Run rate after each over', value: (over) => Number(runRate(over.total, over.balls)), show: (over) => runRate(over.total, over.balls) }));
  $('chart-numbers').replaceChildren(...numbers(innings));
  return true;
}

$('open-charts').addEventListener('click', () => go('charts'));

// From the dashboard: straight to the charts, or a choice when there's more than one match.
function openCharts() {
  const list = matches.filter((m) => m.events.some((event) => event.type === 'ball'));
  const open = (m) => {
    match = m;
    store.set('open', m.id);
    go('charts');
  };
  if (!list.length) return false;
  if (list.length === 1) open(list[0]);
  else pickFrom('Charts for which match?', list.map((m) => ({ name: matchName(m), note: `${matchDate(m)}. ${statusText(m)}`, choose: () => open(m) })));
  return true;
}
