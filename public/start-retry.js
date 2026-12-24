/*
 * Starts the app again when its files did not arrive. For about a minute after a deploy the site can serve
 * the new index.html while a new /assets/ file still answers with that same page (wrangler.jsonc,
 * "single-page-application"): the browser refuses it as a script, the app never starts, and the page stayed
 * blank until the person reloaded. This reloads for them, first after 1 second and then every 5, for a
 * minute at most; then it says what to do. The count is in the tab's session storage, and a start that
 * works clears it. With no session storage it never reloads, since it could not tell when to stop.
 *
 * A plain file with a name that stays the same from build to build, so it is there during a deploy, and not
 * inline, which the Content-Security-Policy (public/_headers) refuses. index.html loads it before the app's
 * script, whose failure it has to hear. A page's own lazy file is src/utils/lazyPage.js's to retry.
 */
(function () {
  'use strict';

  var KEY = 'cpwtcv_start_retries';
  var MAX = 12;
  var failed = false;

  function say(text) {
    var root = document.getElementById('root');
    if (!root) return;
    root.style.cssText = 'padding:3rem 1rem;text-align:center;font-family:system-ui,sans-serif';
    root.textContent = text;
  }

  function onError(event) {
    var el = event.target;
    // The build's own files only: on the dev server a mistake in the code is no late file.
    if (failed || !el || el.tagName !== 'SCRIPT' || el.src.indexOf('/assets/') < 0) return;
    failed = true;
    var tries = MAX;
    try {
      tries = Number(sessionStorage.getItem(KEY)) || 0;
      if (tries < MAX) sessionStorage.setItem(KEY, String(tries + 1));
      else sessionStorage.removeItem(KEY); // a reload by hand tries afresh
    } catch (e) {
      tries = MAX;
    }
    if (tries >= MAX) {
      say('The page could not load. Check your connection, then reload the page.');
      return;
    }
    say('Loading the latest version…');
    setTimeout(function () { location.reload(); }, tries ? 5000 : 1000);
  }

  // A script's error event does not bubble: heard on its way down.
  addEventListener('error', onError, true);
  addEventListener('load', function () {
    removeEventListener('error', onError, true); // started, or failed for good: later files are lazyPage.js's
    if (failed) return;
    try { sessionStorage.removeItem(KEY); } catch (e) { /* no storage: nothing to clear */ }
  });
})();
