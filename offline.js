// Saves the app on the phone with sw.js, so it works without internet.
async function startOffline() {
  const ready = () => { $('offline-ready').hidden = false; };
  try {
    const registration = await navigator.serviceWorker.register('sw.js');
    // This page has already loaded, so a newer version can take over for the next time it opens.
    const update = () => registration.waiting?.postMessage('update');
    const follow = (worker) => worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed') update();
    });
    registration.addEventListener('updatefound', () => follow(registration.installing));
    follow(registration.installing);
    update();
    await navigator.serviceWorker.ready;
    ready();
    // An app left open for days still looks for a new version.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) registration.update().catch(() => {});
    });
  } catch {} // Not supported, or the first visit lost its connection. The app still works online.
}

// Not while developing, where a saved copy would hide the latest changes.
if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  if (document.readyState === 'complete') startOffline();
  else addEventListener('load', startOffline);
}

// Back online: send or fetch the live score at once, instead of at the next ball.
addEventListener('online', () => {
  syncLive();
  if (watching.source?.readyState === EventSource.CLOSED) stopListening();
  listen();
});
