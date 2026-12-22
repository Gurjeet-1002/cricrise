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
    over: [], overRuns: 0, // The current over, or the last one until the next ball.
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
  if (!s.bowlers.some((b) => b.player === player)) s.bowlers.push({ player, balls: 0, runs: 0, wickets: 0, maidens: 0 });
}

const changeEnds = (s) => { [s.striker, s.nonStriker] = [s.nonStriker, s.striker]; };

function ballBowled(s, ball, match) {
  if (s.balls % 6 === 0) {
    s.over = [];
    s.overRuns = 0;
  }
  const batter = s.batters.find((b) => b.player === ball.striker);
  const bowler = s.bowlers.find((b) => b.player === ball.bowler);
  s.balls++;
  batter.balls++;
  bowler.balls++;
  s.runs += ball.runs;
  s.overRuns += ball.runs;
  batter.runs += ball.runs;
  bowler.runs += ball.runs;
  if (ball.runs === 4) batter.fours++;
  if (ball.runs === 6) batter.sixes++;
  s.over.push(ball);
  if (ball.runs % 2) changeEnds(s);

  const { wicket } = ball;
  if (wicket) {
    s.wickets++;
    s.batters.find((b) => b.player === wicket.out).out = { how: wicket.how, fielder: wicket.fielder, bowler: ball.bowler };
    if (WICKETS[wicket.how].bowler) bowler.wickets++;
    if (s.striker === wicket.out) s.striker = null;
    else s.nonStriker = null;
  }

  if (s.balls % 6 === 0) {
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

  if (s.wickets === match.teams[s.batting].players.length - 1) s.done = 'all out';
  else if (s.balls === match.overs * 6) s.done = 'overs';
}

// wicket: { how, out, fielder, facing }. facing is only for run outs: 'new' or 'stayed'.
const makeBall = (s, runs, wicket = null) =>
  ({ type: 'ball', striker: s.striker, nonStriker: s.nonStriker, bowler: s.bowler, runs, extras: null, wicket });

// Would a wicket on the next ball end the innings?
const lastWicket = (s, match) =>
  s.wickets + 1 === match.teams[s.batting].players.length - 1 || s.balls + 1 === match.overs * 6;

const waitingBatters = (s, match) =>
  match.teams[s.batting].players.map((_, p) => p).filter((p) => !s.batters.some((b) => b.player === p));

// Nobody can bowl two overs in a row.
const freeBowlers = (s, match) =>
  match.teams[s.bowling].players.map((_, p) => p).filter((p) => p !== s.lastBowler);

const oversText = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;
const runRate = (runs, balls) => (balls ? (runs * 6 / balls).toFixed(2) : '0.00');

if (typeof module !== 'undefined') {
  module.exports = { scoreInnings, makeBall, lastWicket, waitingBatters, freeBowlers, oversText, runRate };
}
