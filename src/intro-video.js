/**
 * Intro video — between the Quip splash and the Little Planet intro.
 *
 * Sequence:
 *  1. The video is preloaded while the splash is showing.
 *  2. The splash's circle-close reveals the video's first frame (paused) with a
 *     "Start the tour" button.
 *  3. Clicking the button plays the video (muted; the tour's piano music starts instead).
 *  4. On the last frame the video dissolves (fade + gentle push-in) straight into
 *     the Little Planet, which starts moving during the dissolve.
 *
 * Never blocks the tour: if the video can't load or stalls, the button still
 * starts the tour (going straight to the planet).
 */
import videoUrl from './intro-video.mp4';

const STALL_TIMEOUT_MS = 1500; // a mid-play buffering pause longer than this ends the video
const PLAY_READY_TIMEOUT_MS = 2500; // after the click, max wait for enough data to play
const FADE_MS = 1300; // must match .intro-video transition in index.html
const PLAYBACK_RATE = 0.85; // a touch slower and calmer (pitch is preserved by the browser)
const DISSOLVE_LEAD_S = 0.7; // start the dissolve this many seconds (video time) before the end,
//                              so the video is still moving while it fades into the tour

/**
 * @param {{ enabled: boolean, onSplashDone: (cb: () => void) => void }} opts
 * @returns {{ ended: Promise<void>, fadeOut: () => Promise<void> }}
 *   ended   resolves when the video has finished (or could not play)
 *   fadeOut dissolves the overlay away and removes it
 */
export function createIntroVideo({ enabled, onSplashDone }) {
  const root = document.getElementById('intro-video');
  const video = document.getElementById('intro-video-el');
  const startBtn = document.getElementById('intro-video-start');

  let resolveEnded;
  const ended = new Promise((r) => (resolveEnded = r));
  let finished = false;
  let clicked = false;
  const timers = [];

  const removeOverlay = () => {
    timers.forEach(clearTimeout);
    video?.pause();
    video?.removeAttribute('src');
    video?.load();
    root?.remove();
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    timers.forEach(clearTimeout);
    resolveEnded();
  };

  if (!enabled || !root || !video) {
    root?.classList.add('is-skipped');
    removeOverlay();
    finish();
    return { ended, fadeOut: () => Promise.resolve() };
  }

  video.src = videoUrl;
  video.load();
  // Hand over to the tour just before the end, while the video is still in motion
  // ('ended' is the fallback if the near-end moment is missed)
  video.addEventListener('ended', finish);
  const watchEnd = () => {
    if (finished || !clicked) return;
    const d = video.duration;
    if (Number.isFinite(d) && video.currentTime >= d - DISSOLVE_LEAD_S) {
      finish();
      return;
    }
    requestAnimationFrame(watchEnd);
  };
  video.addEventListener('error', () => {
    if (clicked) finish(); // before the click the button still starts the tour
  });

  let stallTimer = null;
  video.addEventListener('waiting', () => {
    if (!clicked) return;
    clearTimeout(stallTimer);
    stallTimer = setTimeout(finish, STALL_TIMEOUT_MS);
    timers.push(stallTimer);
  });
  video.addEventListener('playing', () => clearTimeout(stallTimer));

  const waitForData = () =>
    new Promise((resolve) => {
      if (video.readyState >= 3) return resolve(true);
      const onCanPlay = () => {
        video.removeEventListener('canplay', onCanPlay);
        resolve(true);
      };
      video.addEventListener('canplay', onCanPlay);
      timers.push(setTimeout(() => resolve(video.readyState >= 3), PLAY_READY_TIMEOUT_MS));
    });

  async function play() {
    if (clicked || finished) return;
    clicked = true;
    startBtn.disabled = true;
    if (video.error || !(await waitForData())) {
      finish(); // can't play -> go straight to the planet
      return;
    }
    video.playbackRate = PLAYBACK_RATE;
    video.preservesPitch = true;
    video.muted = true; // the video's own soundtrack is off: the tour's piano music plays instead
    try {
      await video.play();
    } catch {
      finish();
      return;
    }
    root.classList.add('is-playing');
    requestAnimationFrame(watchEnd);
    const total = ((Number.isFinite(video.duration) ? video.duration : 10) / PLAYBACK_RATE) * 1000;
    timers.push(setTimeout(finish, total + 2500)); // safety net
  }
  startBtn?.addEventListener('click', play);

  // Show the button as the splash closes (falls back to when the splash is done)
  const arm = () => {
    if (root.classList.contains('is-armed')) return;
    root.classList.add('is-armed');
    // keyboard users can press Enter once the button has faded in
    setTimeout(() => startBtn?.focus({ preventScroll: true, focusVisible: false }), 2100);
  };
  const splash = document.getElementById('splash');
  if (splash) {
    const observer = new MutationObserver(() => {
      if (splash.classList.contains('is-closing')) {
        observer.disconnect();
        arm();
      }
    });
    observer.observe(splash, { attributes: true, attributeFilter: ['class'] });
    if (splash.classList.contains('is-closing')) arm();
  }
  onSplashDone(arm);

  function fadeOut() {
    return new Promise((resolve) => {
      if (!root.isConnected) {
        resolve();
        return;
      }
      root.classList.add('is-leaving');
      if (!video.muted) {
        const v0 = video.volume;
        const t0 = performance.now();
        const step = (now) => {
          const k = Math.min(1, Math.max(0, (now - t0) / FADE_MS));
          video.volume = Math.min(1, Math.max(0, v0 * (1 - k)));
          if (k < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }
      setTimeout(() => {
        removeOverlay();
        resolve();
      }, FADE_MS + 50);
    });
  }

  return { ended, fadeOut };
}
