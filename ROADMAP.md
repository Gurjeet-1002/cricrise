# CricRise roadmap

What we plan to build, in order. Each phase should work well before the next one starts.

## Mobile first

This is a mobile app. Every screen is designed for a phone before anything else.

- Works on Android and iPhone, held upright in one hand
- Installs from a link to the home screen and opens full screen, like any other app
- Large buttons that are easy to tap and read in sunlight
- Scoring works without internet (done)
- The screen stays on while scoring, on phones that allow it
- Later: Google Play Store, then Apple App Store (both charge a fee)

## 1. Scoring

### Core
- The six steps in [README.md](README.md): match setup, ball-by-ball scoring, extras and undo, second innings, scorecard, and saved matches (done)
- Resume a match from the same ball if the app closes or the phone dies
- Toss coin (done)
- Match type: white ball or Test, with two innings each in a Test (done)
- Saved teams, so regular players don't have to be typed again (done)
- Day and night modes, then custom color themes

### Gully rules
Each rule can be switched on or off for a match.
- Last man batting (done)
- One-tip-one-hand catches (done)
- No LBW (done)
- Wides and no-balls: 0, 1, or 2 runs, bowled again or not, with an optional free hit (done)

### During the match
- Add a late player, correct a name, swap the strike, or change the bowler (done)
- Retired hurt and retired out (done)
- Substitute fielders
- Rain and short matches: reduce the overs, edit the target, or end early (no official DLS calculation at first)
- Super over for tied matches

### Voice calls
- The app says each result aloud ("single", "four", "six", "wicket") in Punjabi, Hindi, or English, with a mute button (done)
- Milestones: fifties, hundreds, hat-tricks, and runs needed near the end

### Results
- Wagon wheel and batter v bowler figures (done)
- Charts: Manhattan, Worm, run rate, and best player (done)
- Result image to share on WhatsApp and Instagram
- Backup of matches to a file, and restore from it

### Language
- Buttons and menus in Punjabi, Hindi, and English

## 2. Live score on other phones

- Open a match with a link or short match code, to watch but not change the score (built, waiting for Firebase to be switched on)
- QR code for the link
- Fair play: undone and edited balls stay visible to viewers, the other team can flag a ball, and both teams confirm the final result
- Change of scorer: pass scoring to another phone during a match
- Logins and player profiles with career stats, awards, and badges

## 3. Tournaments

- Tournament page, fixtures, points table, and net run rate (NRR) calculator
- Leaderboards for batting, bowling, fielding, and MVP, plus a boundary tracker
- Tournament PDFs

## 4. Insights

- Team, player, and tournament analytics
- Player comparison, last five matches, and toss insights
- Wicket types, and pace against spin
- City, state, and country filters

## 5. Community

- Follow teams and players
- "Looking for" posts to find players, teams, and opponents

## Later

- Match reminders
- Ground booking
- Umpire and scorer profiles
- Splitting match fees between players

## Not planned

- Live streaming
- Video highlights
- Commentary (voice calls replace it)

## Data to record from the start

Every ball stores the batter, non-striker, bowler, runs, extras, wicket type, and fielder. Shot direction and pace or spin are optional. Later stats depend on this, and missing details can't be recovered.
