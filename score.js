// Scoring rules with no screen code. A match keeps a list of events (batter in, bowler on,
// ball bowled), and the score is always worked out from that list. Undo removes the last event.
// Players are stored by their place in the team, so shared names never get mixed up.

const WICKETS = {
  bowled: { name: 'Bowled', bowler: true },
  caught: { name: 'Caught', bowler: true, fielder: 'Who took the catch?' },
  lbw: { name: 'LBW', bowler: true },
  runout: { name: 'Run out', bowler: false, fielder: 'Who made the run out?' },
  stumped: { name: 'Stumped', bowler: true, fielder: 'Who made the stumping?' },
  hitwicket: { name: 'Hit wicket', bowler: true },
};

function scoreInnings(match) {
  const s = {
    batting: match.battingFirst, bowling: 1 - match.battingFirst,
    runs: 0, wickets: 0, balls: 0,
    striker: null, nonStriker: null, bowler: null, lastBowler: null,
    batters: [], bowlers: [],
    extras: { wide: 0, noball: 0, bye: 0, legbye: 0 },
    freeHit: false, // Is the next ball a free hit?
    over: [], overRuns: 0, overDone: true, // The current over, or the last one until the next ball.
    done: null, // 'all out' or 'overs'
    need: null, // What must be chosen before the next ball: 'batter' or 'bowler'
  };
  for (const event of match.events) {
    if (event.type === 'batter') batterIn(s, event.player);
    else if (event.type === 'bowler') bowlerOn(s, event.player);
    else ballBowled(s, event, match);
  }
  if (!s.done) {
    if (s.striker === null || s.nonStriker === null) s.need = 'batter';
    else if (s.bowler === null) s.need = 'bowler';
  }
  return s;
}

function batterIn(s, player) {
  s.batters.push({ player, runs: 0, balls: 0, fours: 0, sixes: 0, out: null });
  if (s.striker === null) s.striker = player;
  else s.nonStriker = player;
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
  if ((ball.runs + ran) % 2) changeEnds(s);

  const { wicket } = ball;
  if (wicket) {
    s.wickets++;
    s.batters.find((b) => b.player === wicket.out).out = { how: wicket.how, fielder: wicket.fielder, bowler: ball.bowler };
    if (WICKETS[wicket.how].bowler) bowler.wickets++;
    if (s.striker === wicket.out) s.striker = null;
    else s.nonStriker = null;
  }

  if (legal && s.balls % 6 === 0) {
    s.overDone = true;
    if (s.overRuns === 0) bowler.maidens++;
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

  if (s.wickets === match.teams[s.batting].players.length - 1) s.done = 'all out';
  else if (s.balls === match.overs * 6) s.done = 'overs';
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
  return Object.keys(WICKETS);
}

// Would a wicket on this ball end the innings?
const lastWicket = (s, match, type) =>
  s.wickets + 1 === match.teams[s.batting].players.length - 1
  || (isLegal(match, type) && s.balls + 1 === match.overs * 6);

const waitingBatters = (s, match) =>
  match.teams[s.batting].players.map((_, p) => p).filter((p) => !s.batters.some((b) => b.player === p));

// Nobody can bowl two overs in a row.
const freeBowlers = (s, match) =>
  match.teams[s.bowling].players.map((_, p) => p).filter((p) => p !== s.lastBowler);

const oversText = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;
const runRate = (runs, balls) => (balls ? (runs * 6 / balls).toFixed(2) : '0.00');

if (typeof module !== 'undefined') {
  module.exports = { scoreInnings, makeBall, possibleWickets, lastWicket, waitingBatters, freeBowlers, oversText, runRate };
}
