// My matches: every saved match. Uses matches and matchButton from scorer.js.
const matchName = (m) => `${m.teams[0].name} vs ${m.teams[1].name}`;
const matchDate = (m) => new Date(m.startedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

function showMatches() {
  const finished = (m) => Boolean(scoreMatch(m).result);
  const groups = { 'going-list': matches.filter((m) => !finished(m)), 'finished-list': matches.filter(finished) };
  for (const [id, list] of Object.entries(groups)) {
    $(id).parentElement.hidden = !list.length;
    $(id).replaceChildren(...list.map((m) => savedMatch(m, id === 'finished-list')));
  }
  $('none-saved').hidden = matches.length > 0;
}

function savedMatch(m, finished) {
  const item = document.createElement('article');
  const foot = document.createElement('p');
  const date = document.createElement('span');
  date.textContent = matchDate(m);
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'text-button';
  remove.textContent = 'Delete';
  remove.setAttribute('aria-label', `Delete ${matchName(m)}, ${matchDate(m)}`);
  remove.addEventListener('click', () => askDelete(m));
  foot.append(date, remove);
  item.append(matchButton(m, () => {
    match = m;
    store.set('open', m.id);
    go(finished ? 'card' : 'score');
  }), foot);
  return item;
}

let deleting = null; // The match waiting for a yes or no.
function askDelete(m) {
  deleting = m.id;
  $('delete-text').textContent = `${matchName(m)}, ${matchDate(m)}. The score and scorecard will be gone for good.${m.live ? ' It will also stop being shared live.' : ''}`;
  $('delete-match').showModal();
}
$('delete-no').addEventListener('click', () => $('delete-match').close());
$('delete-yes').addEventListener('click', async () => {
  const shared = matches.find((m) => m.id === deleting && m.live);
  if (shared && !(await removeLive(shared))) {
    $('delete-text').textContent = "This match is being shared live, and it couldn't be taken offline. Check your internet and sign-in, then try again.";
    return;
  }
  matches = matches.filter((m) => m.id !== deleting);
  if (match?.id === deleting) match = null;
  saveMatches();
  $('delete-match').close();
  showMatches();
  $('matches-title').focus({ preventScroll: true });
});

// The app can be open in two tabs. Pick up changes from the other one, so neither
// tab saves an old list over a newer one.
addEventListener('storage', ({ key, newValue }) => {
  if (key !== 'cricrise.matches') return;
  matches = readMatches(newValue);
  match = matches.find((m) => m.id === match?.id) || null;
  const busy = !splashDone || !$('tutorial').hidden || ['#setup', '#ready'].includes(location.hash);
  if (!busy) showCurrent();
});
