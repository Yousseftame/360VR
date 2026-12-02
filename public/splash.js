/**
 * Quip splash screen — exact port of the main website's splash
 * (QUIP/src/components/splash/SplashScreen.tsx + src/index.css, framer-motion -> CSS transitions)
 * ---------------------------------------------------------------------------
 * Timeline (normal motion):
 *   280 ms   logo reveals: opacity 0->1, y 14->0, blur 8->0, scale 0.98->1
 *            (850 ms, cubic-bezier(0.22, 1, 0.36, 1))
 *   1600 ms  "hold" phase
 *   2300 ms  closing: screen clips into a circle that closes to the centre
 *            circle(150%) -> circle(0%) (850 ms, cubic-bezier(0.77, 0, 0.175, 1));
 *            logo: opacity -> 0, y -> 10, blur -> 6, scale -> 1.03
 *   3200 ms  onComplete(), splash removed
 * Reduced motion: reveal 60 ms, close 500 ms (opacity fade 350 ms), done 780 ms.
 *
 * A tiny classic script (not bundled) so it starts as soon as the page is parsed.
 * Other code: window.QuipSplash.useSplashDone() / .onSplashDone(cb), or the
 * `splash:done` window event.
 */
(function () {
  'use strict';

  var OPEN_MS = 1600;
  var HOLD_MS = 700;
  var CLOSE_MS = 900;

  function SplashScreen(props) {
    var el = document.getElementById('splash');
    if (!el) return { unmount: function () {} };

    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var openHold = reduced ? 350 : OPEN_MS;
    var hold = reduced ? 150 : HOLD_MS;
    var closeDuration = reduced ? 280 : CLOSE_MS;
    var revealDelay = reduced ? 60 : 280;

    if (reduced) el.classList.add('splash-screen--reduced');
    document.body.classList.add('splash-active');

    var timers = [];
    var completed = false;
    var started = false;

    function unmount() {
      timers.forEach(clearTimeout);
      document.body.classList.remove('splash-active');
      if (el.parentNode) el.parentNode.removeChild(el);
    }

    function startSequence() {
      if (started) return;
      started = true;
      requestAnimationFrame(function () {
        timers.push(setTimeout(function () { el.classList.add('is-revealed'); }, revealDelay));
        timers.push(setTimeout(function () { el.classList.add('is-hold'); }, openHold));
        timers.push(setTimeout(function () {
          el.classList.add('is-closing');
          el.setAttribute('aria-hidden', 'true');
        }, openHold + hold));
        timers.push(setTimeout(function () {
          if (completed) return;
          completed = true;
          unmount();
          props.onComplete();
        }, openHold + hold + closeDuration));
      });
    }

    var img = el.querySelector('.splash-screen__logo');
    if (img && typeof img.decode === 'function') {
      // Wait for the logo to decode so the first frame is crisp (capped so it never stalls)
      var fallback = setTimeout(startSequence, 250);
      img.decode().then(function () {
        clearTimeout(fallback);
        startSequence();
      }, function () {
        clearTimeout(fallback);
        startSequence();
      });
      timers.push(fallback);
    } else {
      startSequence();
    }

    return { unmount: unmount };
  }

  // SplashProvider equivalent: exposes whether the splash has finished
  var splashDone = false;
  var listeners = [];

  window.QuipSplash = {
    SplashScreen: SplashScreen,
    useSplashDone: function () { return splashDone; },
    onSplashDone: function (cb) { if (splashDone) cb(); else listeners.push(cb); },
  };

  SplashScreen({
    onComplete: function () {
      splashDone = true;
      listeners.splice(0).forEach(function (cb) { cb(); });
      window.dispatchEvent(new Event('splash:done'));
    },
  });
})();
