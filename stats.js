// Numbers behind the charts, with no screen code. Uses scoreMatch and runRate from score.js.
if (typeof module !== 'undefined') Object.assign(globalThis, require('./score.js'));

// Points for the best player. Shown on the charts screen, so keep the two in step.
const POINTS = { run: 1, four: 1, six: 2, wicket: 20, maiden: 10, fielding: 10 };

// Everyone who earned points, best first: { team, player, points, runs, balls, batted, wickets, conceded, bowled, fielding }
function bestPlayers(match) {
  const players = new Map();
  const get = (team, player) => {
    const key = `${team}-${player}`;
    if (!players.has(key)) players.set(key, { team, player, points: 0, runs: 0, balls: 0, batted: false, wickets: 0, conceded: 0, bowled: false, fielding: 0 });
    return players.get(key);
  };
  for (const s of scoreMatch(match).innings) {
    for (const b of s.batters) {
      const p = get(s.batting, b.player);
      p.batted = true;
      p.runs += b.runs;
      p.balls += b.balls;
      p.points += b.runs * POINTS.run + b.fours * POINTS.four + b.sixes * POINTS.six;
    }
    for (const b of s.bowlers) {
      const p = get(s.bowling, b.player);
      p.bowled = true;
      p.wickets += b.wickets;
      p.conceded += b.runs;
      p.points += b.wickets * POINTS.wicket + b.maidens * POINTS.maiden;
    }
    for (const { wicket } of s.log) {
      if (!wicket || wicket.fielder === null || wicket.fielder === undefined) continue;
      const p = get(s.bowling, wicket.fielder);
      p.fielding++;
      p.points += POINTS.fielding;
    }
  }
  return [...players.values()].filter((p) => p.points > 0).sort((a, b) => b.points - a.points);
}

// Overs grouped into blocks, so a long Test innings still fits on a phone.
const blockSize = (overs) => [1, 2, 5, 10, 20].find((size) => overs / size <= 50) || 50;
function overBlocks(overs, size) {
  const blocks = [];
  overs.forEach((over, i) => {
    if (i % size === 0) blocks.push({ from: i + 1, to: i + 1, runs: 0, wickets: 0 });
    const block = blocks.at(-1);
    block.to = i + 1;
    block.runs += over.runs;
    block.wickets += over.wickets;
  });
  return blocks;
}

// Round numbers for an axis, from 0 to at least max, in a few steps.
function ticks(max, most = 4) {
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((n) => max / n <= most) || max;
  return Array.from({ length: Math.max(1, Math.ceil(max / step)) + 1 }, (_, i) => i * step);
}

if (typeof module !== 'undefined') module.exports = { POINTS, bestPlayers, blockSize, overBlocks, ticks };
