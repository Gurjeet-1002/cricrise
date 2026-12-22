// Scoring rules with no screen code. A match keeps a list of events (batter in, bowler on,
// ball bowled, new innings, declaration, draw, and fixes like a change of strike), and the score
// is always worked out from that list. Undo removes the last event.
// Players are stored by their place in the team, so shared names never get mixed up.

const WICKETS = {
  bowled: { name: 'Bowled', bowler: true },
  caught: { name: 'Caught', bowler: true, fielder: 'Who took the catch?' },
  onetip: { name: 'One tip, one hand', bowler: true, fielder: 'Who took the catch?' }, // Gully rule.
  lbw: { name: 'LBW', bowler: true },
  runout: { name: 'Run out', bowler: false, fielder: 'Who made the run out?' },
  stumped: { name: 'Stumped', bowler: true, fielder: 'Who made the stumping?' },
  hitwicket: { name: 'Hit wicket', bowler: true },
};

const isTest = (match) => match.type === 'test';
const FOLLOW_ON = 75; // The smallest lead that allows a follow-on, in a one-day match.

// The whole match: every innings, the target, and the result once it's over.
// lead is how far the batting team is ahead (or behind, when negative) over all innings.
function scoreMatch(match) {
  const limit = isTest(match) ? 4 : 2;
  const parts = [{ events: [] }];
  for (const event of match.events) {
    if (event.type === 'innings') parts.push({ followOn: event.followOn, events: [] });
    else parts.at(-1).events.push(event);
  }
  const innings = [];
  const totals = [0, 0];
  const sizes = startSizes(match);
  for (const { followOn, events } of parts) {
    const last = innings.at(-1);
    const batting = !last ? match.battingFirst : followOn ? last.batting : last.bowling;
    const final = innings.length === limit - 1;
    const s = scoreInnings(match, events, batting, final ? totals[1 - batting] - totals[batting] + 1 : null, sizes);
    totals[batting] += s.runs;
    innings.push(s);
  }
  const current = innings.at(-1);
  const lead = totals[current.batting] - totals[current.bowling];
  const chasing = innings.length === limit;
  const finalNext = innings.length === limit - 1;
  const result = decide(match, { innings, current, lead, chasing });
  return {
    innings, current, lead, chasing, result,
    target: chasing ? current.target : finalNext ? lead + 1 : null,
    canFollowOn: isTest(match) && innings.length === 2 && Boolean(current.done) && !result && -lead >= FOLLOW_ON,
  };
}

function decide(match, { innings, current: s, lead, chasing }) {
  if (match.events.some((event) => event.type === 'draw')) return { winner: null, by: 'draw', margin: 0, ballsLeft: 0 };
  if (!s.done) return null;
  if (!chasing) {
    // Out twice and still behind, so the other team doesn't need to bat again.
    return isTest(match) && innings.length === 3 && lead < 0 ? { winner: s.bowling, by: 'innings', margin: -lead, ballsLeft: 0 } : null;
  }
  if (lead > 0) {
    const margin = wicketsLeft(s);
    return { winner: s.batting, by: 'wicket', margin, ballsLeft: match.overs ? match.overs * 6 - s.balls : 0 };
  }
  if (lead === 0) return { winner: null, by: 'tie', margin: 0, ballsLeft: 0 };
  return { winner: s.bowling, by: 'run', margin: -lead, ballsLeft: 0 };
}

// "1st innings" or "2nd innings" for the team batting in innings i.
const inningsName = (innings, i) =>
  (innings.slice(0, i).some((s) => s.batting === innings[i].batting) ? '2nd innings' : '1st innings');

// How many players each team began with. A late player is at the end of the team's list, and
// a 'join' event says when they came, so an innings that ended before that doesn't change.
const startSizes = (match) => match.teams.map((team, t) =>
  team.players.length - match.events.filter((event) => event.type === 'join' && event.team === t).length);

// A bowler event with fix: true corrects the last choice, along with the balls bowled since.
function fixBowlers(events) {
  const list = [];
  for (const event of events) {
    const at = event.type === 'bowler' && event.fix ? list.findLastIndex((e) => e.type === 'bowler') : -1;
    if (at < 0) {
      list.push(event);
      continue;
    }
    list[at] = { type: 'bowler', player: event.player };
    for (let i = at + 1; i < list.length; i++) {
      if (list[i].type === 'ball') list[i] = { ...list[i], bowler: event.player };
    }
  }
  return list;
}

// Wickets that end the innings. With last man batting, the last batter carries on alone.
const wicketsLeft = (s) => s.size - (s.lastMan ? 0 : 1) - s.wickets;

function scoreInnings(match, events = match.events, batting = match.battingFirst, target = null, sizes = startSizes(match)) {
  const s = {
    batting, bowling: 1 - batting, target,
    size: sizes[batting], bowlingSize: sizes[1 - batting], // Players in each team during this innings.
    rules: match.rules || {}, // Gully rules: { lastMan, oneTip, lbw }
    lastMan: Boolean(match.rules?.lastMan), alone: false, // Is the last batter in alone?
    runs: 0, wickets: 0, balls: 0,
    striker: null, nonStriker: null, bowler: null, lastBowler: null,
    resting: [], // Everyone who bowled in the last over.
    batters: [], bowlers: [],
    log: [], // Every ball of the innings.
    falls: [], // The score each time a wicket fell.
    extras: { wide: 0, noball: 0, bye: 0, legbye: 0 },
    freeHit: false, // Is the next ball a free hit?
    overs: [], // For the charts: { runs, wickets } in each over, and { total, down, balls } after it.
    over: [], overRuns: 0, overDone: true, // The current over, or the last one until the next ball.
    done: null, // 'chased', 'all out', 'overs', 'declared', 'closed', or 'drawn'
    need: null, // What must be chosen before the next ball: 'batter' or 'bowler'
  };
  for (const event of fixBowlers(events)) {
    if (event.type === 'batter') batterIn(s, event.player);
    else if (event.type === 'bowler') bowlerOn(s, event.player);
    else if (event.type === 'declare') s.done = 'declared';
    else if (event.type === 'draw') s.done ??= 'drawn';
    else if (event.type === 'swap') changeEnds(s);
    else if (event.type === 'retire') batterRetires(s, event);
    else if (event.type === 'close') { // Nobody else can bat.
      if (s.lastMan && (s.striker ?? s.nonStriker) !== null) s.alone = true;
      else s.done = 'closed';
    }
    else if (event.type === 'join') {
      sizes[event.team]++;
      if (!s.done) [s.size, s.bowlingSize] = [sizes[batting], sizes[1 - batting]];
    } else if (event.type === 'ball') ballBowled(s, event, match);
    settleLastMan(s);
    countOver(s);
  }
  if (!s.done) {
    if (s.striker === null || (s.nonStriker === null && !s.alone)) s.need = 'batter';
    else if (s.bowler === null) s.need = 'bowler';
  }
  return s;
}

// Adds whatever the last event changed to the over it happened in. A batter who retires out
// between overs is counted in the over before.
function countOver(s) {
  const over = s.overs.at(-1);
  if (!over) return;
  const before = s.overs.at(-2) || { total: 0, down: 0 };
  Object.assign(over, { runs: s.runs - before.total, wickets: s.wickets - before.down, total: s.runs, down: s.wickets, balls: s.balls });
}

// Works out if the last batter is alone. Alone, they face every ball.
function settleLastMan(s) {
  if (!s.lastMan) return;
  if (yetToBat(s).length) s.alone = false; // A late player has joined.
  else if ((s.striker === null) !== (s.nonStriker === null) && !waitingBatters(s).length) s.alone = true;
  if (s.alone && s.striker === null) changeEnds(s);
}

function batterIn(s, player) {
  const back = s.batters.find((b) => b.player === player);
  if (back) back.hurt = false; // Carries on with the runs they had.
  else s.batters.push({ player, runs: 0, balls: 0, fours: 0, sixes: 0, out: null });
  if (s.striker === null) s.striker = player;
  else s.nonStriker = player;
}

// Retired hurt can bat again. Retired out is a wicket, but not the bowler's.
function batterRetires(s, { player, out }) {
  const batter = s.batters.find((b) => b.player === player);
  if (out) {
    s.wickets++;
    batter.out = { how: 'retired', fielder: null, bowler: null };
    s.falls.push({ player, runs: s.runs, wickets: s.wickets, balls: s.balls });
  } else batter.hurt = true;
  if (s.striker === player) s.striker = null;
  else s.nonStriker = null;
  if (!wicketsLeft(s) || (out && s.alone)) s.done = 'all out';
  s.alone = false;
}

function bowlerOn(s, player) {
  s.bowler = player;
  if (!s.bowlers.some((b) => b.player === player)) s.bowlers.push({ player, balls: 0, runs: 0, wickets: 0, maidens: 0, wides: 0, noballs: 0 });
}

const changeEnds = (s) => { [s.striker, s.nonStriker] = [s.nonStriker, s.striker]; };

// extras: { type: 'wide' | 'noball' | 'bye' | 'legbye', ran }. ran is what the batters ran
// without hitting the ball. The match's own rules add the runs for a wide or no-ball.
function ballBowled(s, ball, match) {
  if (s.overDone) {
    s.over = [];
    s.overRuns = 0;
    s.overs.push({ runs: 0, wickets: 0 });
    s.overDone = false;
  }
  const batter = s.batters.find((b) => b.player === ball.striker);
  const bowler = s.bowlers.find((b) => b.player === ball.bowler);
  const type = ball.extras?.type;
  const ran = ball.extras?.ran || 0;
  const penalty = rule(match, type)?.runs || 0;
  const legal = isLegal(match, type);
  if (legal) {
    s.balls++;
    bowler.balls++;
  }
  if (type !== 'wide') batter.balls++;

  s.runs += ball.runs + penalty + ran;
  batter.runs += ball.runs;
  if (ball.runs === 4) batter.fours++;
  if (ball.runs === 6) batter.sixes++;
  if (type === 'wide') {
    s.extras.wide += penalty + ran;
    bowler.wides++;
  } else if (type === 'noball') {
    s.extras.noball += penalty;
    s.extras.bye += ran;
    bowler.noballs++;
  } else if (type) {
    s.extras[type] += ran;
  }
  // Byes and leg byes aren't the bowler's fault, but everything from a wide is.
  const conceded = ball.runs + penalty + (type === 'wide' ? ran : 0);
  bowler.runs += conceded;
  s.overRuns += conceded;
  s.over.push(ball);
  s.log.push(ball);
  if ((ball.runs + ran) % 2) changeEnds(s);

  const { wicket } = ball;
  if (wicket) {
    s.wickets++;
    s.batters.find((b) => b.player === wicket.out).out = { how: wicket.how, fielder: wicket.fielder, bowler: ball.bowler };
    s.falls.push({ player: wicket.out, runs: s.runs, wickets: s.wickets, balls: s.balls });
    if (WICKETS[wicket.how].bowler) bowler.wickets++;
    if (s.striker === wicket.out) s.striker = null;
    else s.nonStriker = null;
  }

  if (legal && s.balls % 6 === 0) {
    s.overDone = true;
    s.resting = [...new Set(s.over.map((b) => b.bowler))];
    if (s.overRuns === 0 && s.resting.length === 1) bowler.maidens++; // A shared over isn't a maiden.
    s.lastBowler = s.bowler;
    s.bowler = null;
    changeEnds(s);
  }
  // After a run out the batters may have crossed, so the scorer says who faces next.
  if (wicket?.facing) {
    const stayed = s.striker ?? s.nonStriker;
    [s.striker, s.nonStriker] = wicket.facing === 'new' ? [null, stayed] : [stayed, null];
  }

  if (type === 'noball') s.freeHit = Boolean(match.extras.freeHit);
  else if (type !== 'wide') s.freeHit = false; // A wide doesn't use up a free hit.

  if (s.target !== null && s.runs >= s.target) s.done = 'chased';
  else if (!wicketsLeft(s) || (wicket && s.alone)) s.done = 'all out';
  else if (match.overs && s.balls === match.overs * 6) s.done = 'overs';
}

// The match's rule for a wide or a no-ball. Other balls have none.
const rule = (match, type) => ({ wide: match.extras?.wide, noball: match.extras?.noBall })[type];
const isLegal = (match, type) => !rule(match, type)?.again;

// wicket: { how, out, fielder, facing }. facing is only for run outs: 'new' or 'stayed'.
const makeBall = (s, runs, wicket = null, extras = null) =>
  ({ type: 'ball', striker: s.striker, nonStriker: s.nonStriker, bowler: s.bowler, runs, extras, wicket });

// The ways a batter can be out on this kind of ball.
function possibleWickets(s, type) {
  if (s.freeHit || (type && type !== 'wide')) return ['runout'];
  if (type === 'wide') return ['runout', 'stumped', 'hitwicket'];
  return Object.keys(WICKETS).filter((how) => (how === 'onetip' ? s.rules.oneTip : how === 'lbw' ? s.rules.lbw !== false : true));
}

// Would a wicket on this ball leave no new batter to come in, or end the innings?
const lastWicket = (s, match, type) =>
  s.alone || s.wickets + 1 >= s.size - 1
  || (Boolean(match.overs) && isLegal(match, type) && s.balls + 1 === match.overs * 6);

const places = (size) => Array.from({ length: size }, (_, p) => p);
const yetToBat = (s) => places(s.size).filter((p) => !s.batters.some((b) => b.player === p));
// Players who are retired hurt can come back, after everyone who hasn't batted.
const waitingBatters = (s) => [...yetToBat(s), ...s.batters.filter((b) => b.hurt).map((b) => b.player)];

// Nobody can bowl any part of two overs in a row, unless the team is too small to avoid it.
function freeBowlers(s) {
  const rested = places(s.bowlingSize).filter((p) => p !== s.bowler && !s.resting.includes(p));
  return rested.length || s.bowler !== null ? rested : places(s.bowlingSize).filter((p) => p !== s.lastBowler);
}
// The balls the current bowler has bowled in this over.
const ballsThisOver = (s) => (s.overDone ? 0 : s.over.filter((ball) => ball.bowler === s.bowler).length);

const oversText = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
// "250/6", or "250/6 dec" after a declaration.
const scoreText = (s) => `${s.runs}/${s.wickets}${s.done === 'declared' ? ' dec' : ''}`;

function resultText(match, { winner, by, margin, ballsLeft }) {
  if (by === 'tie') return 'Match tied';
  if (by === 'draw') return 'Match drawn';
  if (by === 'innings') return `${match.teams[winner].name} won by an innings and ${count(margin, 'run')}`;
  const left = ballsLeft ? `, with ${count(ballsLeft, 'ball')} left` : '';
  return `${match.teams[winner].name} won by ${count(margin, by)}${left}`;
}
function needText(match, s) {
  const need = `${match.teams[s.batting].name} need ${count(s.target - s.runs, 'run')}`;
  return match.overs ? `${need} from ${count(match.overs * 6 - s.balls, 'ball')}` : `${need} to win`;
}
function leadText(match, { current, lead }) {
  if (!lead) return 'Scores are level';
  return `${match.teams[current.batting].name} ${lead > 0 ? 'lead' : 'trail'} by ${count(Math.abs(lead), 'run')}`;
}

const runRate = (runs, balls) => (balls ? (runs * 6 / balls).toFixed(2) : '0.00');

// Everything the scorecard shows for each innings, in words and numbers.
function scoreCard(match) {
  return scoreMatch(match).innings.map((s, i, all) => {
    const batter = (p) => match.teams[s.batting].players[p].label;
    const bowler = (p) => match.teams[s.bowling].players[p].label;
    const { wide, noball, bye, legbye } = s.extras;
    const parts = [[wide, 'wd'], [noball, 'nb'], [bye, 'b'], [legbye, 'lb']].filter(([n]) => n);
    return {
      team: match.teams[s.batting].name,
      which: isTest(match) ? inningsName(all, i) : '',
      score: scoreText(s),
      overs: oversText(s.balls),
      rate: runRate(s.runs, s.balls),
      batters: s.batters.map((b) => ({
        name: batter(b.player), how: b.out ? outText(b.out, bowler) : b.hurt ? 'retired hurt' : s.done ? 'not out' : 'batting', out: Boolean(b.out),
        runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes,
        strikeRate: b.balls ? (b.runs * 100 / b.balls).toFixed(1) : '-',
      })),
      waiting: yetToBat(s).map(batter),
      waitingTitle: s.done ? 'Did not bat' : 'Yet to bat',
      extras: wide + noball + bye + legbye,
      extrasText: parts.map(([n, name]) => `${name} ${n}`).join(', '),
      falls: s.falls.map((f) => `${f.runs}/${f.wickets} ${batter(f.player)} (${oversText(f.balls)})`),
      bowlers: s.bowlers.map((b) => ({
        name: bowler(b.player), overs: oversText(b.balls), maidens: b.maidens, runs: b.runs, wickets: b.wickets,
        economy: b.balls ? runRate(b.runs, b.balls) : '-',
      })),
    };
  });
}

// Who scored against whom: one line for each batter and bowler who met, most runs first.
// Byes and wides aren't the batter's runs, and a run out isn't the bowler's wicket.
function matchUps(s) {
  const pairs = new Map();
  for (const { striker, bowler, runs, extras, wicket } of s.log) {
    if (extras?.type === 'wide' && !wicket) continue;
    const key = `${striker}-${bowler}`;
    if (!pairs.has(key)) pairs.set(key, { batter: striker, bowler, runs: 0, balls: 0, fours: 0, sixes: 0, out: false });
    const pair = pairs.get(key);
    pair.runs += runs;
    if (extras?.type !== 'wide') pair.balls++;
    if (runs === 4) pair.fours++;
    if (runs === 6) pair.sixes++;
    if (wicket && WICKETS[wicket.how].bowler) pair.out = true;
  }
  return [...pairs.values()].sort((a, b) => b.runs - a.runs || a.balls - b.balls);
}

// The wagon wheel. The batter is in the middle, facing down, and the boundary is 100 away.
// The ground has eight equal regions, starting behind the batter and going round by the off
// side. Shots are saved as if everyone bats right-handed, so a region has one place for all.
const REGIONS = ['Third man', 'Point', 'Cover', 'Long off', 'Long on', 'Midwicket', 'Square leg', 'Fine leg'];

function regionAt([x, y]) {
  const turn = (Math.atan2(-x, -y) / (2 * Math.PI) + 1) % 1;
  return Math.floor(turn * REGIONS.length) % REGIONS.length;
}
// The point at a distance from the batter, part of the way (0 to 1) across a region.
function pointIn(region, distance, part = .5) {
  const angle = ((region + part) / REGIONS.length) * 2 * Math.PI;
  return [-Math.sin(angle) * distance, -Math.cos(angle) * distance];
}
// Fours and sixes always reach the boundary. Other shots stay inside it.
function placeShot(x, y, runs) {
  const distance = Math.hypot(x, y);
  const scale = (runs >= 4 ? 100 : Math.min(distance, 92)) / distance;
  return [Math.round(x * scale), Math.round(y * scale)];
}
// Where a ball went: { spot, region }, or null when it wasn't marked. The first version of
// the wheel saved no region and had the batter 15 higher up.
function shotOf({ shot, region, runs }) {
  if (!shot) return null;
  if (region !== undefined) return { spot: shot, region };
  const [x, y] = [shot[0], shot[1] + 15];
  if (!x && !y) return null;
  const spot = placeShot(x, y, runs);
  return { spot, region: regionAt(spot) };
}
// Runs and shots in each region, for the balls that were marked.
function regionTotals(balls) {
  const totals = REGIONS.map((name) => ({ name, runs: 0, shots: 0 }));
  for (const ball of balls) {
    const shot = shotOf(ball);
    if (!shot) continue;
    totals[shot.region].runs += ball.runs;
    totals[shot.region].shots++;
  }
  return totals;
}

// How a batter got out, the way scorecards write it: "c Raj b Vik".
function outText({ how, fielder, bowler }, name) {
  if (how === 'onetip') return `${outText({ how: 'caught', fielder, bowler }, name)} (one tip)`;
  if (how === 'retired') return 'retired out';
  const by = fielder === null || fielder === undefined ? null : name(fielder);
  const b = `b ${name(bowler)}`;
  if (how === 'bowled') return b;
  if (how === 'lbw') return `lbw ${b}`;
  if (how === 'hitwicket') return `hit wicket ${b}`;
  if (how === 'runout') return by ? `run out (${by})` : 'run out';
  if (how === 'stumped') return by ? `st ${by} ${b}` : `stumped ${b}`;
  if (fielder === bowler) return `c & ${b}`;
  return by ? `c ${by} ${b}` : `caught ${b}`;
}

// One line on where the match stands.
function statusText(match) {
  const score = scoreMatch(match);
  const { innings, current: s, target, chasing, result } = score;
  const team = match.teams[s.batting].name;
  if (result) return resultText(match, result);
  if (chasing) return needText(match, s);
  if (s.done && target !== null) return `${match.teams[s.bowling].name} need ${target} to win`;
  if (innings.length > 1) return leadText(match, score);
  return s.done ? `${team} made ${scoreText(s)}` : `${team} are batting`;
}

// The scorecard as a message. WhatsApp shows text between stars in bold.
function shareText(match) {
  const innings = scoreCard(match).map((n) => [
    `*${[n.team, n.which, n.score].filter(Boolean).join(' ')}* (${n.overs} overs)`,
    ...n.batters.map((b) => `${b.name} ${b.runs} (${b.balls}) ${b.how}`),
    `Extras ${n.extras}`,
    ...(n.bowlers.length ? ['_Bowling_', ...n.bowlers.map((b) => `${b.name} ${b.wickets}/${b.runs} (${b.overs})`)] : []),
  ].join('\n'));
  return [`*${match.teams[0].name} vs ${match.teams[1].name}*\n${statusText(match)}`, ...innings, 'Scored with CricRise'].join('\n\n');
}

if (typeof module !== 'undefined') {
  module.exports = { REGIONS, regionAt, pointIn, shotOf, regionTotals, matchUps, placeShot, scoreText, leadText, scoreCard, outText, statusText, shareText, scoreMatch, resultText, needText, scoreInnings, makeBall, possibleWickets, lastWicket, wicketsLeft, yetToBat, waitingBatters, freeBowlers, ballsThisOver, oversText, runRate };
}
