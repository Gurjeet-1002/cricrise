// Watch-only screen. Listens to one shared match and never changes it. No sign-in needed.
// Uses showBoard from scorer.js, inningsSections from card.js, and livedata.js.
const watching = { code: null, source: null, state: null, status: '' };

function showWatch() {
  const code = readCode(location.hash.startsWith('#watch=') ? location.hash : '');
  if (code !== watching.code) {
    stopWatching();
    watching.code = code;
  }
  $('watch-error').hidden = !location.hash.startsWith('#watch=') || Boolean(code);
  $('watch-error').textContent = 'That code or link is not right. A code has 6 letters and numbers.';
  if (code) listen();
  drawWatch();
}

function listen() {
  if (watching.source || !watching.code || document.hidden) return;
  watching.status = watching.state ? 'Reconnecting...' : 'Connecting...';
  const source = new EventSource(`${FIREBASE.databaseURL}/live/${watching.code}.json`);
  watching.source = source;
  for (const kind of ['put', 'patch']) {
    source.addEventListener(kind, ({ data }) => {
      try { watching.state = applyMessage(watching.state, kind, JSON.parse(data)); } catch { return; }
      watching.status = 'Live';
      drawWatch();
    });
  }
  source.addEventListener('error', () => {
    // It tries again by itself, unless the database refused.
    watching.status = source.readyState === EventSource.CLOSED ? "Couldn't open this match. Try again later."
      : watching.state ? 'No connection. Showing the last score.' : 'No connection. It will keep trying.';
    drawWatch();
  });
}
function stopListening() {
  watching.source?.close();
  watching.source = null;
}
function stopWatching() {
  stopListening();
  Object.assign(watching, { code: null, state: null, status: '' });
}
// A phone in a pocket doesn't need the score, and the free plan has a limit on connections.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopListening();
  else listen();
});

function drawWatch() {
  const { code, state, status } = watching;
  const connected = status === 'Live';
  $('watch-form').hidden = Boolean(code && state);
  let shown = null;
  if (state) {
    shown = unpackMatch(state);
    try {
      if (shown) {
        showBoard(shown, 'watch-');
        $('watch-innings').replaceChildren(...inningsSections(shown));
        $('watch-teams').textContent = `${shown.teams[0].name} vs ${shown.teams[1].name}`;
        $('watch-summary').textContent = statusText(shown);
      }
    } catch { shown = null; }
  }
  $('watch-match').hidden = !shown;
  const time = state?.updated ? new Date(state.updated).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';
  $('watch-status').hidden = !code;
  $('watch-status').classList.toggle('on', connected && Boolean(shown) && !scoreMatch(shown).result);
  $('watch-status').textContent = !connected ? status
    : !state ? `No match is being shared with the code ${code}. It may have stopped.`
    : !shown ? "This match can't be shown. Ask the scorer to share it again."
    : scoreMatch(shown).result ? 'Match over' : `Live, last updated ${time}`;
}

$('watch-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const code = readCode($('watch-code').value);
  $('watch-error').hidden = Boolean(code);
  $('watch-error').textContent = 'That code or link is not right. A code has 6 letters and numbers.';
  if (!code) return $('watch-code').focus();
  $('watch-code').blur();
  history.replaceState(history.state, '', `#watch=${code}`);
  showWatch();
});
