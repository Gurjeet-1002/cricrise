<img src="logo.svg" width="96" alt="CricRise logo: three rising stumps with a red ball">

# CricRise

A free, fast mobile app for scoring gully and local cricket. It is being built for Android and iPhone, to install from a link and work offline.

See [ROADMAP.md](ROADMAP.md) for all planned features and [CHANGELOG.md](CHANGELOG.md) for what has changed.

**Open the app:** https://gurjeet-1002.github.io/cricrise/

## Status

The first six steps are done. You can set up a white-ball or Test match and score all of it, from the first ball to the result, share the full scorecard, see wagon wheels and batter v bowler figures, and open or delete saved matches. Every push to `main` updates the live app.

## Plan

- [x] 1. Match setup: teams, players, overs, and toss
- [x] 2. Ball-by-ball scoring: runs, wickets, and automatic strike changes
- [x] 3. Extras and undo: wides, no-balls, byes, and fixing mistakes
- [x] 4. Second innings: target, runs needed, and the result
- [x] 5. Full scorecard, with WhatsApp sharing
- [x] 6. Saved matches

## Tests

The match rules have automatic tests. Run them with `node --test`.

## Colors

The app has a day mode (light) and a night mode (dark). It follows the phone's setting until the user picks a mode. All colors are in [theme.css](theme.css).
