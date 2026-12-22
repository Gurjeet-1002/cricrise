# Change log

Every change to the app is listed here, newest first.

## 2026-12-23

### Added
- Charts for every match: Manhattan, Worm, and run rate. Slide along a chart to see each over, or open the table of all the numbers.
- Best player, from points for runs, wickets, maidens, catches, stumpings, and run outs.
- Gully rules, each switched on or off in match setup: last man batting, one-tip-one-hand catches, and no LBW.
- Fix something, on the scoring screen: swap the strike, change or correct the bowler, retire a batter hurt or out, add a late player, and correct team and player names. Undo works on everything except names, which can be corrected again.

## 2026-12-22

### Added
- Offline support: after one visit with internet, CricRise opens and scores without it. New versions download in the background and show the next time the app opens.
- Live score on other phones: the scorer signs in with Google and shares a link or a 6-character code. Anyone with it can watch the score and scorecard change ball by ball, without signing in. It needs Google sign-in and the database rules switched on in Firebase first.
- CricRise is online at https://gurjeet-1002.github.io/cricrise/, hosted free on GitHub Pages.
- Saved teams: add, edit, and delete teams on the Teams screen, or save one while setting up a match. Choose a saved team to fill in its name and players.
- Voice calls in Punjabi, Hindi, and English for every ball, the score after each over, and the result. The app asks at the start of a match, and the speaker button on the scoring screen changes the language or turns them off.
- Wagon wheel for each batter and the whole team. The app asks about it when a match starts. After each scoring shot, you tap one of eight regions, such as cover or midwicket, and the app adds up the runs in each. It works for left-handed batters too.
- Batter v bowler: runs, balls, fours, sixes, and strike rate for each batter against each bowler. It works for every match, with or without the wagon wheel.
- Test match scoring: two innings each, declarations, the follow-on, leads and trails, wins by an innings, and draws.
- My matches: every saved match, in progress or finished. Continue one, open its scorecard, or delete it.
- A way to go back from a finished scorecard and fix a mistake.
- Matches stay in step when the app is open in two tabs.
- Full scorecard for both innings, during or after a match: batting, how each batter got out, extras, fall of wickets, and bowling.
- Share the scorecard on WhatsApp, or copy it as text.
- The second innings: the target, runs needed, balls left, and the rate needed.
- The result: who won and by how much, or a tie. Undo can reopen a finished match.
- Recent matches on the dashboard show both teams' scores and the result.
- Extras: wides, no-balls, byes, and leg byes, using the rules chosen for the match. Wickets on extras are limited to the ones that are allowed.
- An optional free hit after a no-ball.
- Ball-by-ball scoring for the first innings of a white-ball match: runs, six kinds of wicket, automatic strike changes, and a new bowler each over.
- Undo, one step at a time, for balls, wickets, and choices of batter or bowler.
- Matches save after every ball, and the dashboard lists recent ones to continue.
- Automatic tests for the scoring rules.
- Match type: white ball (limited overs, one innings each) or Test (two innings each, no over limit).
- Wide and no-ball rules: the teams choose 0, 1, or 2 runs for each, and whether the ball is bowled again.
- Players who share a name: teammates each get a number, with the reason explained, and opponents get their team name added automatically, like "Aman (Tigers)".
- Coin toss sound: the coin rings when it's flipped and at each bounce, and the app says who won. A sound button turns both off, and the app remembers the choice.
- Coin toss: one team calls, a 3D coin flips, and the winner is filled in for you. You can still enter a real toss by hand.
- A more realistic coin, with a ridged edge, raised designs, moving light, a shadow, and a landing that bounces and wobbles. The result is larger, and the winner chooses to bat or bowl right there.
- Match setup: team names, 2 to 11 players a side with optional names, 1 to 50 overs, and the toss. It saves as you type and explains anything that needs fixing.
- A "Match ready" screen that shows who bats first and both line-ups.
- Automatic tests for the match setup rules.
- The opening screens: a 3D logo, a three-step tutorial for new users, and a dashboard with every planned feature. Features that aren't built yet are marked "Soon".
- A day and night button that remembers your choice.
- App icons for Android and iPhone home screens.
- The app logo, rising stumps with a red ball, in `logo.svg`.
- More features in the roadmap: gully rules, resuming a match, mid-match fixes, rain and super overs, saved teams, toss coin, milestone calls, app languages, result images, backup, and a list for later.
- A roadmap of all planned features in `ROADMAP.md`.
- This change log.
- Project started, with a README that lists the six build steps.
- Day and night colors in `theme.css`: a light green theme for daytime and a dark theme for evening matches.

### Decided
- Name the app CricRise, and rename the GitHub project to `cricrise` to match.
- Design every screen for phones first, on Android and iPhone.
- Leave out live streaming, video highlights, and commentary.
- Add voice calls in Punjabi, Hindi, and English instead of commentary.
- Let other phones watch the live score by link or code, to help prevent cheating.
- Build a free web app that works in a phone's browser, one step at a time.
- Follow the phone's day or night setting at first, with a button to switch.
- Save matches on the phone to begin with. Live online scores come in phase 2.
