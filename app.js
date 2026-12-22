const $ = (id) => document.getElementById(id);

// Saving can fail (for example in private browsing). The app still works without it.
const store = {
  get(key) { try { return localStorage.getItem('cricrise.' + key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem('cricrise.' + key, value); return true; } catch { return false; } },
};

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Day and night modes
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;
const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : systemDark.matches);

function showMode() {
  root.classList.toggle('is-dark', isDark());
  $('mode').setAttribute('aria-label', isDark() ? 'Switch to day mode' : 'Switch to night mode');
  // Colors the phone's status bar to match the top of the current screen.
  const bar = !$('splash').hidden ? '#10151f'
    : getComputedStyle(root).getPropertyValue($('tutorial').hidden ? '--header' : '--bg').trim();
  document.querySelector('meta[name="theme-color"]').content = bar;
}
$('mode').addEventListener('click', () => {
  root.dataset.theme = isDark() ? 'light' : 'dark';
  store.set('theme', root.dataset.theme);
  showMode();
});
systemDark.addEventListener('change', showMode);

// Screens
function show(screen) {
  for (const id of ['tutorial', 'dashboard', 'setup', 'ready', 'score', 'card', 'matches', 'details', 'charts', 'teams', 'watch']) $(id).hidden = id !== screen;
  if (screen === 'tutorial') {
    $('slides').scrollLeft = 0;
    showSlide();
  }
  showMode();
}

// Screens opened from the dashboard have their own address, so the phone's back button works.
// history.state.depth counts how many screens we are from the dashboard.
function showCurrent() {
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  let screen = { '#setup': 'setup', '#ready': 'ready', '#score': 'score', '#card': 'card', '#matches': 'matches', '#details': 'details', '#charts': 'charts', '#teams': 'teams', '#watch': 'watch' }[location.hash.split('=')[0]] || 'dashboard';
  if (screen === 'ready' && !showReady()) screen = 'setup';
  if (screen === 'score' && !showScore()) screen = 'dashboard';
  if (screen === 'card' && !showCard()) screen = 'dashboard';
  if (screen === 'details' && !showDetails()) screen = 'dashboard';
  if (screen === 'charts' && !showCharts()) screen = 'dashboard';
  if (screen === 'watch') showWatch();
  else stopWatching();
  if (screen === 'teams') showTeams();
  if (screen === 'dashboard') showRecent();
  if (screen === 'matches') showMatches();
  show(screen);
  scrollTo(0, 0);
  $({ setup: 'setup-title', ready: 'ready-title', score: 'score-title', card: 'card-title', matches: 'matches-title', details: 'details-title', charts: 'charts-title', teams: 'teams-title', watch: 'watch-title', dashboard: 'home-title' }[screen]).focus({ preventScroll: true });
  if (screen === 'score') askOpeners();
}
const depth = () => history.state?.depth || 0;
function go(screen) {
  history.pushState({ depth: depth() + 1 }, '', '#' + screen);
  showCurrent();
}
function goBack() {
  if (depth()) return history.back();
  // Opened straight on this screen, so there is nothing to go back to.
  history.replaceState(null, '', { '#ready': '#setup', '#card': '#score', '#details': '#card', '#charts': '#card' }[location.hash] || location.pathname);
  showCurrent();
}
// Opens a screen so that going back from it leads to the dashboard.
let nextScreen = null;
function openFromHome(screen) {
  if (!depth()) {
    history.replaceState(null, '', location.pathname);
    return go(screen);
  }
  nextScreen = screen;
  history.go(-depth());
}
addEventListener('popstate', () => {
  if (!splashDone) return;
  const screen = nextScreen;
  nextScreen = null;
  if (screen) go(screen);
  else showCurrent();
});
for (const button of document.querySelectorAll('[data-back]')) button.addEventListener('click', goBack);
$('new-match').addEventListener('click', () => go('setup'));

// 3D logo: plays when the app opens, and a tap skips it.
let splashDone = false;
function endSplash() {
  if (splashDone) return;
  splashDone = true;
  // Someone who opened a live link wants the score, not the tutorial.
  if (store.get('tutorialSeen') || location.hash.startsWith('#watch=')) showCurrent();
  else show('tutorial');
  $('splash').classList.add('leaving');
  setTimeout(() => {
    $('splash').hidden = true;
    showMode();
  }, 300);
}
$('splash').addEventListener('click', endSplash);
setTimeout(endSplash, reducedMotion.matches ? 900 : 2300);

// Tutorial
const slideCount = $('slides').children.length;
const currentSlide = () => Math.round($('slides').scrollLeft / ($('slides').clientWidth || 1));

function showSlide() {
  const now = currentSlide();
  [...$('dots').children].forEach((dot, i) => dot.classList.toggle('on', i === now));
  $('next').textContent = now === slideCount - 1 ? 'Get started' : 'Next';
}
function endTutorial() {
  store.set('tutorialSeen', '1');
  showCurrent();
}
$('slides').addEventListener('scroll', showSlide, { passive: true });
$('skip').addEventListener('click', endTutorial);
$('next').addEventListener('click', () => {
  const now = currentSlide();
  if (now === slideCount - 1) return endTutorial();
  $('slides').scrollTo({
    left: (now + 1) * $('slides').clientWidth,
    behavior: reducedMotion.matches ? 'auto' : 'smooth',
  });
});
$('help').addEventListener('click', () => show('tutorial'));

// Dashboard. Features that aren't built yet are marked "Soon" and explain themselves.
const features = {
  matches: { name: 'My matches', screen: 'matches', text: 'Every match you score, with full scorecards you can open again.', icon: '<path d="M5 3h14v18H5zM9 8h6M9 12h6M9 16h3"/>' },
  teams: { name: 'Teams', screen: 'teams', text: 'Save your regular teams, so you never have to type the names again.', icon: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 8M19 15c2 1 3 3 3 6"/>' },
  live: { name: 'Watch live', screen: 'watch', text: 'Enter a match code or open a link to follow the score from another phone.', icon: '<circle cx="12" cy="12" r="2"/><path d="M8 8a6 6 0 0 0 0 8M16 8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>' },
  voice: { name: 'Voice calls', ready: true, text: 'Hear every ball called in Punjabi, Hindi, or English. The app asks when you start a match, and you can change it any time with the speaker button on the scoring screen.', icon: '<path d="M4 9v6h4l6 5V4L8 9zM18 9a4 4 0 0 1 0 6"/>' },
  tournaments: { name: 'Tournaments', text: 'Run a tournament with fixtures, a points table, net run rate, and leaderboards.', icon: '<path d="M7 3h10v6a5 5 0 0 1-10 0zM7 5H3c0 4 2 5 4 5M17 5h4c0 4-2 5-4 5M12 14v4M8 21h8"/>' },
  stats: { name: 'Stats and charts', ready: true, open: () => openCharts(), text: 'The Manhattan, Worm, run rate, and best player for each match. Score a match first, and its charts will be here.', icon: '<path d="M4 21v-7M12 21V9M20 21V3"/>' },
  players: { name: 'Players', text: 'Player profiles with career stats, awards, and comparisons.', icon: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3-6 8-6s8 2 8 6"/>' },
  community: { name: 'Community', text: 'Follow teams and players, and find people for your next match.', icon: '<path d="M4 4h16v12H10l-5 4v-4H4z"/>' },
};

$('tiles').innerHTML = Object.entries(features)
  .map(([id, { name, icon, screen, ready }]) =>
    `<button class="tile" type="button" data-feature="${id}"><span><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${screen || ready ? '' : '<small>Soon</small>'}</span>${name}</button>`)
  .join('');

$('dashboard').addEventListener('click', (event) => {
  const button = event.target.closest('[data-feature]');
  if (!button) return;
  const { name, text, screen, ready, open } = features[button.dataset.feature];
  if (open?.()) return;
  if (screen) return go(screen);
  $('info-title').textContent = name;
  $('info-text').textContent = ready ? text : `Coming soon. ${text}`;
  $('info').showModal();
});

showMode();
