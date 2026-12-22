// Live score. The scorer signs in with Google and sends each ball to Firebase. Anyone with
// the link or code can watch, without signing in. match.live is the code while it's shared.
// These settings are public by design. The database rules decide who can change a match.
const FIREBASE = {
  apiKey: 'AIzaSyDjlGMu1-cOtixWrHQLy5nvzxfAvVm2M0k',
  authDomain: 'cricrise-229f6.firebaseapp.com',
  databaseURL: 'https://cricrise-229f6-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'cricrise-229f6',
  appId: '1:995343014425:web:fd88d8ae3c9df75d736888',
};

// Firebase is only downloaded when someone shares a match. Resolves to the few things we use.
let connect = async () => {
  const from = (part) => import(`https://www.gstatic.com/firebasejs/12.8.0/firebase-${part}.js`);
  const [app, auth, db] = await Promise.all([from('app'), from('auth'), from('database')]);
  const firebase = app.initializeApp(FIREBASE);
  const login = auth.getAuth(firebase);
  const data = db.getDatabase(firebase);
  const at = (code) => db.ref(data, `live/${code}`);
  return {
    signIn: () => auth.signInWithPopup(login, new auth.GoogleAuthProvider()),
    signOut: () => auth.signOut(login),
    onUser: (tell) => auth.onAuthStateChanged(login, tell),
    onOnline: (tell) => db.onValue(db.ref(data, '.info/connected'), (value) => tell(value.val())),
    save: (code, value) => db.set(at(code), { ...value, updated: db.serverTimestamp() }),
    change: (code, changes) => db.update(at(code), { ...changes, updated: db.serverTimestamp() }),
    remove: (code) => db.remove(at(code)),
  };
};

const live = { service: null, user: null, online: false, sent: null, problem: '' };
let connecting = null;
function startLive() {
  connecting ??= connect().then((service) => new Promise((ready) => {
    live.service = service;
    service.onOnline((online) => { live.online = online; showLive(); });
    service.onUser((user) => {
      live.user = user;
      live.sent = null;
      syncLive();
      showLive();
      ready();
    });
  })).catch((error) => {
    connecting = null; // Try again next time.
    throw error;
  });
  return connecting;
}

// Sends whatever changed since the last time. Called after every save.
function syncLive() {
  if (!match?.live) return;
  if (!live.service) return void startLive().catch(() => showLive());
  if (!live.user) return showLive();
  const { live: code, id } = match;
  const now = packMatch(match);
  const first = live.sent?.id !== id;
  const changes = first ? null : packChanges(live.sent, now);
  live.sent = { id, ...now };
  if (changes && !Object.keys(changes).length) return;
  const sending = first
    ? live.service.save(code, { owner: live.user.uid, info: now.info, events: Object.assign({}, now.events) })
    : live.service.change(code, changes);
  sending.then(() => { live.problem = ''; }, () => {
    live.sent = null; // Send everything again next time.
    live.problem = 'The live score was refused. Sign in with the account that shared this match.';
  }).then(showLive);
}

const liveLink = (code) => `${location.origin}${location.pathname}#watch=${code}`;

// The button on the scoring screen and the sheet it opens
function showLive() {
  if (!match) return;
  const code = match.live;
  const state = !code ? '' : live.problem || (!live.service || !live.online ? 'Waiting for internet. The score will catch up.'
    : !live.user ? 'Sign in again to keep sharing.' : 'Live now');
  $('open-live').textContent = !code ? 'Share live score' : `Live score: ${state === 'Live now' ? code : 'needs attention'}`;
  $('live-off').hidden = Boolean(code);
  $('live-on').hidden = !code;
  $('live-code').textContent = code || '';
  $('live-state').textContent = state;
  $('live-again').hidden = !code || !live.service || Boolean(live.user && !live.problem);
  $('live-user').hidden = !live.user;
  $('live-user').textContent = live.user ? `Signed in as ${live.user.email}` : '';
  $('live-sign-out').hidden = !live.user || Boolean(code);
  $('go-live').textContent = !live.service ? 'Connecting...' : live.user ? 'Go live' : 'Sign in with Google and go live';
  $('go-live').disabled = !live.service;
}
function liveError(text) {
  $('live-error').textContent = text;
  $('live-error').hidden = !text;
}

$('open-live').addEventListener('click', () => {
  liveError('');
  $('live-copy').textContent = 'Copy link';
  showLive();
  $('live').showModal();
  // Loaded before the tap on "Sign in", because phones block a sign-in window that opens late.
  startLive().then(showLive, () => {
    if (!match?.live) liveError("Couldn't connect. Check your internet, then open this again.");
    $('go-live').textContent = 'No connection';
  });
});
$('live-close').addEventListener('click', () => $('live').close());

async function signIn() {
  liveError('');
  try {
    await live.service.signIn();
    return true;
  } catch ({ code = '' }) {
    if (/popup-closed|cancelled-popup/.test(code)) return false;
    liveError(/popup-blocked/.test(code) ? 'Your browser blocked the sign-in window. Allow pop-ups for this page, then try again.'
      : /network/.test(code) ? "Couldn't sign in. Check your internet and try again."
      : /configuration|not-allowed|unauthorized-domain/.test(code) ? "Sign-in isn't switched on for CricRise yet."
      : "Couldn't sign in. Please try again.");
    return false;
  }
}

$('go-live').addEventListener('click', async () => {
  const sharing = match;
  liveError('');
  if (!live.user && !(await signIn())) return;
  if (!live.online) return liveError("There's no internet right now. Try again when you're connected.");
  $('go-live').disabled = true;
  const code = newCode();
  const now = packMatch(sharing);
  try {
    // The user can be a moment behind the sign-in window.
    for (let tries = 0; !live.user && tries < 40; tries++) await new Promise((done) => setTimeout(done, 50));
    await live.service.save(code, { owner: live.user.uid, info: now.info, events: Object.assign({}, now.events) });
    sharing.live = code;
    live.problem = '';
    live.sent = { id: sharing.id, ...now };
    saveMatches();
  } catch {
    liveError("Firebase refused the match. The database's security rules may not be set yet.");
  }
  showLive();
});
$('live-again').addEventListener('click', async () => {
  if (await signIn()) {
    live.sent = null;
    live.problem = '';
    syncLive();
    showLive();
  }
});
$('live-sign-out').addEventListener('click', () => live.service.signOut());

$('live-send').addEventListener('click', async () => {
  const text = `Watch ${match.teams[0].name} vs ${match.teams[1].name} live on CricRise. Code: ${match.live}`;
  const url = liveLink(match.live);
  if (!navigator.share) return void window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, '_blank', 'noopener');
  try { await navigator.share({ text, url }); } catch {} // Closing the share sheet isn't a problem.
});
$('live-copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(liveLink(match.live));
    $('live-copy').textContent = 'Link copied';
  } catch { $('live-copy').textContent = "Couldn't copy. Share the code instead"; }
});
$('live-stop').addEventListener('click', async () => {
  const stopping = match;
  liveError('');
  if (!(await removeLive(stopping))) return liveError("Couldn't stop sharing. Check your internet and sign-in, then try again.");
  delete stopping.live;
  live.sent = null;
  saveMatches();
  showLive();
});

// Takes the online copy down. Resolves to false if that didn't work.
async function removeLive(m) {
  try {
    await startLive();
    if (!live.user || !live.online) return false;
    await live.service.remove(m.live);
    return true;
  } catch { return false; }
}
