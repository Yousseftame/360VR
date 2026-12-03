/**
 * VIDEO SCENE — plays a real 360° video inside a normal tour viewpoint.
 * ---------------------------------------------------------------------------
 * A viewpoint with a `video` entry (src/site.js) is an ordinary tour node: it has a
 * still panorama, floor rings, info points, a mini-map pin and a gallery thumbnail,
 * so every existing feature keeps working. When the visitor arrives there, the video
 * is drawn into the SAME sphere the still was on:
 *
 *   video frame (YouTube 3x2 equi-angular cubemap, "EAC")
 *     -> GPU pass into an equirectangular render target (same layout as the still)
 *     -> becomes the sphere's texture, cross-fading from the still
 *
 * Leaving the viewpoint stops the video and frees everything. A small control bar
 * (play / pause, seek, sound, credit) sits above the dock while the scene is open.
 */
import * as THREE from 'three';

const RT_WIDTH = 2560; // 3 cube faces of 640 px across 270° -> ~2560 px for the full 360°
const FADE_MS = 700;

// Cube face cells in the 3x2 EAC frame + how each stored face is turned
// (measured on this video: bottom row = down, back, up, each rotated a quarter turn)
const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D video;
  uniform sampler2D poster;
  uniform float mixV;
  uniform vec2 cellInset; // half a texel of a cell, so filtering never bleeds into the neighbour
  varying vec2 vUv;
  const float PI = 3.141592653589793;

  vec2 orient(vec2 st, int rot) {
    if (rot == 1) return vec2(st.y, 1.0 - st.x);
    if (rot == 3) return vec2(1.0 - st.y, st.x);
    return st;
  }

  vec2 eacLookup(vec3 d) {
    vec3 a = abs(d);
    float u; float v; int face; int rot = 0;
    if (a.z >= a.x && a.z >= a.y) {
      if (d.z > 0.0) { face = 1; u = d.x / a.z; v = d.y / a.z; }            // front
      else { face = 4; u = -d.x / a.z; v = d.y / a.z; rot = 3; }            // back
    } else if (a.x >= a.y) {
      if (d.x > 0.0) { face = 2; u = -d.z / a.x; v = d.y / a.x; }           // right
      else { face = 0; u = d.z / a.x; v = d.y / a.x; }                      // left
    } else {
      if (d.y > 0.0) { face = 5; u = d.x / a.y; v = -d.z / a.y; rot = 1; }  // up
      else { face = 3; u = d.x / a.y; v = d.z / a.y; rot = 1; }             // down
    }
    // equi-angular: the face coordinate is proportional to the angle, not its tangent
    u = atan(u) / (PI * 0.25);
    v = atan(v) / (PI * 0.25);
    vec2 st = orient(vec2((u + 1.0) * 0.5, (1.0 - v) * 0.5), rot);
    st = clamp(st, cellInset, 1.0 - cellInset);
    vec2 cell = face == 0 ? vec2(0.0, 0.0) : face == 1 ? vec2(1.0, 0.0) : face == 2 ? vec2(2.0, 0.0)
              : face == 3 ? vec2(0.0, 1.0) : face == 4 ? vec2(1.0, 1.0) : vec2(2.0, 1.0);
    vec2 img = vec2((cell.x + st.x) / 3.0, (cell.y + st.y) / 2.0); // top-left origin
    return vec2(img.x, 1.0 - img.y);
  }

  void main() {
    float lon = (vUv.x - 0.5) * 2.0 * PI;
    float lat = (vUv.y - 0.5) * PI;
    vec3 d = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon));
    vec4 still = texture2D(poster, vUv);
    vec4 frame = texture2D(video, eacLookup(d));
    gl_FragColor = vec4(mix(still.rgb, frame.rgb, mixV), 1.0);
  }
`;
const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const ICONS = {
  play: `<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>`,
  pause: `<path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor" stroke="none"/>`,
  replay: `<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4h4"/>`,
  soundOn: `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>`,
  soundOff: `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"/><path d="M22 9l-6 6M16 9l6 6"/>`,
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clock = (s) => {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};
const DEG = Math.PI / 180;
const wrapRad = (r) => Math.atan2(Math.sin(r), Math.cos(r));

export function createVideoScene({ viewer, tour, nodes, onChange = () => {}, onSound = () => {} }) {
  const byId = new Map(nodes.filter((n) => n.video).map((n) => [n.id, n]));

  // ------------------------------------------------------------------ control bar
  const bar = document.createElement('div');
  bar.className = 'vscene';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', '360° video controls');
  bar.innerHTML = `
    <button class="vscene__btn vscene__play" type="button" aria-label="Play video"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS.play}</svg></button>
    <div class="vscene__main">
      <div class="vscene__top">
        <span class="vscene__badge"><span class="vscene__dot"></span>360° video</span>
        <span class="vscene__title"></span>
        <span class="vscene__time">0:00 / 0:00</span>
      </div>
      <input class="vscene__seek" type="range" min="0" max="1000" step="1" value="0" aria-label="Seek video" />
      <a class="vscene__credit" target="_blank" rel="noopener noreferrer"></a>
    </div>
    <button class="vscene__btn vscene__sound" type="button" aria-label="Mute video"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS.soundOn}</svg><span class="vscene__hint">Tap for sound</span></button>`;
  document.body.appendChild(bar);
  const q = (s) => bar.querySelector(s);
  const ui = {
    play: q('.vscene__play'),
    sound: q('.vscene__sound'),
    title: q('.vscene__title'),
    time: q('.vscene__time'),
    seek: q('.vscene__seek'),
    credit: q('.vscene__credit'),
  };

  // ------------------------------------------------------------------ state
  let current = null; // { node, video, texture, target, material, mesh, still, ... }
  let userMuted = false; // the visitor's own choice, kept for the whole visit
  let seeking = false;

  const pass = {
    scene: new THREE.Scene(),
    camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    quad: null,
  };

  const isPlaying = () => !!current && !current.video.paused && !current.video.ended;
  const soundOn = () => isPlaying() && !current.video.muted;

  function setIcon(btn, icon) {
    btn.querySelector('svg').innerHTML = icon;
  }

  function syncUi() {
    if (!current) return;
    const v = current.video;
    const ended = v.ended || current.finished;
    setIcon(ui.play, ended ? ICONS.replay : v.paused ? ICONS.play : ICONS.pause);
    ui.play.setAttribute('aria-label', ended ? 'Replay video' : v.paused ? 'Play video' : 'Pause video');
    setIcon(ui.sound, v.muted ? ICONS.soundOff : ICONS.soundOn);
    ui.sound.setAttribute('aria-label', v.muted ? 'Unmute video' : 'Mute video');
    bar.classList.toggle('is-playing', !v.paused && !ended);
    bar.classList.toggle('needs-sound', v.muted && !userMuted && !v.paused);
    syncTime();
    onSound(soundOn());
    onChange();
  }

  function syncTime() {
    if (!current) return;
    const v = current.video;
    const start = current.node.video.startAt || 0;
    const dur = Math.max(0, (v.duration || 0) - start);
    const t = Math.min(dur, Math.max(0, v.currentTime - start));
    ui.time.textContent = `${clock(t)} / ${clock(dur)}`;
    if (!seeking) ui.seek.value = String(dur ? Math.round((t / dur) * 1000) : 0);
    bar.style.setProperty('--p', `${dur ? (t / dur) * 100 : 0}%`);
  }

  // ------------------------------------------------------------------ GPU pass
  function setupPass(c) {
    const v = c.video;
    const texture = new THREE.VideoTexture(v);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    const target = new THREE.WebGLRenderTarget(RT_WIDTH, RT_WIDTH / 2, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      depthBuffer: false,
    });
    const material = new THREE.ShaderMaterial({
      uniforms: {
        video: { value: texture },
        poster: { value: c.still },
        mixV: { value: 0 },
        cellInset: { value: new THREE.Vector2(0.5 / (v.videoWidth / 3), 0.5 / (v.videoHeight / 2)) },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    if (!pass.quad) {
      pass.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
      pass.scene.add(pass.quad);
    } else {
      pass.quad.material = material;
    }
    Object.assign(c, { texture, target, material });
  }

  /** Renders the current video frame into the equirectangular target */
  function drawFrame() {
    const c = current;
    if (!c?.target) return;
    const r = viewer.renderer.renderer;
    const prev = r.getRenderTarget();
    r.setRenderTarget(c.target);
    r.render(pass.scene, pass.camera);
    r.setRenderTarget(prev);
    viewer.needsUpdate();
  }

  function showOnSphere(c) {
    const mesh = viewer.renderer.mesh;
    if (!mesh?.material || mesh.material.map !== c.still) return false;
    c.mesh = mesh;
    mesh.material.map = c.target.texture;
    mesh.material.needsUpdate = true;
    return true;
  }

  function fadeTo(c, to, ms = FADE_MS) {
    cancelAnimationFrame(c.fadeRaf);
    const from = c.material.uniforms.mixV.value;
    const t0 = performance.now();
    return new Promise((resolve) => {
      const step = (now) => {
        if (current !== c) return resolve();
        const k = Math.min(1, (now - t0) / ms);
        const e = k * k * (3 - 2 * k);
        c.material.uniforms.mixV.value = from + (to - from) * e;
        c.dirty = true;
        if (k < 1) c.fadeRaf = requestAnimationFrame(step);
        else resolve();
      };
      c.fadeRaf = requestAnimationFrame(step);
    });
  }

  // a new video frame (or a fade step) -> redraw once, right before the viewer renders
  viewer.addEventListener('before-render', () => {
    const c = current;
    if (!c?.target || !c.onSphere) return;
    const v = c.video;
    if (c.dirty || (!c.hasRvfc && !v.paused)) {
      c.dirty = false;
      drawFrame();
    }
  });

  function watchFrames(c) {
    const v = c.video;
    c.hasRvfc = typeof v.requestVideoFrameCallback === 'function';
    if (!c.hasRvfc) return;
    const onFrame = () => {
      if (current !== c) return;
      c.dirty = true;
      viewer.needsUpdate();
      v.requestVideoFrameCallback(onFrame);
    };
    v.requestVideoFrameCallback(onFrame);
  }

  // ------------------------------------------------------------------ playback
  async function play(c, { fromStart = false } = {}) {
    const v = c.video;
    if (fromStart) {
      c.finished = false;
      v.currentTime = c.node.video.startAt || 0;
    }
    v.muted = userMuted;
    try {
      await v.play();
    } catch (err) {
      if (current !== c) return;
      if (err?.name === 'NotAllowedError' && !v.muted) {
        // sound needs a click on this browser: play silently, the bar asks for a tap
        v.muted = true;
        try {
          await v.play();
        } catch {}
      }
    }
    syncUi();
  }

  function pause() {
    if (!current) return;
    current.video.pause();
    syncUi();
  }

  function lookAtPresenter(node) {
    // narrow views (phones held upright) can't fit both people: face the speaker instead
    const narrow = viewer.state.hFov < 75 && node.video.lookAtNarrow;
    const look = narrow ? node.video.lookAtNarrow : node.video.lookAt;
    if (!look) return;
    const yaw = wrapRad((look.yaw + node.pan) * DEG);
    const pos = viewer.getPosition();
    if (Math.abs(wrapRad(yaw - pos.yaw)) < 10 * DEG && Math.abs(pos.pitch) < 0.35) return;
    // PSV's animation is a thenable (no .catch): wrap it, the visitor may interrupt it
    Promise.resolve(viewer.animate({ yaw, pitch: (look.pitch || 0) * DEG, speed: '3rpm', easing: 'inOutCubic' })).catch(() => {});
  }

  function enter(node) {
    const still = viewer.renderer.mesh?.material?.map;
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous';
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', '');
    v.preload = 'auto';
    v.muted = userMuted;
    v.src = node.video.src;
    const c = { node, video: v, still, dirty: false, onSphere: false, finished: false, fadeRaf: 0 };
    current = c;

    ui.title.textContent = node.video.title || node.name;
    ui.credit.innerHTML = `${esc(node.video.credit)} · <span>${esc(node.video.license)}</span>`;
    ui.credit.href = node.video.sourceUrl || node.video.licenseUrl || '#';
    bar.classList.remove('is-playing', 'needs-sound', 'has-error');
    bar.classList.add('is-loading', 'is-visible');
    document.body.classList.add('has-video-scene');
    ui.seek.value = '0';
    bar.style.setProperty('--p', '0%');
    ui.time.textContent = '0:00 / 0:00';

    v.addEventListener('loadedmetadata', () => {
      if (current !== c) return;
      v.currentTime = node.video.startAt || 0;
      syncTime();
    }, { once: true });

    // first decoded frame at the start point -> put the video on the sphere and fade in
    v.addEventListener('canplay', () => {
      if (current !== c || c.target) return;
      setupPass(c);
      watchFrames(c);
      c.onSphere = showOnSphere(c);
      bar.classList.remove('is-loading');
      if (c.onSphere) {
        c.dirty = true;
        fadeTo(c, 1);
      }
      play(c);
    }, { once: true });

    v.addEventListener('timeupdate', syncTime);
    v.addEventListener('play', syncUi);
    v.addEventListener('pause', syncUi);
    v.addEventListener('volumechange', syncUi);
    v.addEventListener('waiting', () => current === c && bar.classList.add('is-loading'));
    v.addEventListener('playing', () => current === c && bar.classList.remove('is-loading'));
    v.addEventListener('ended', () => {
      if (current !== c) return;
      c.finished = true;
      syncUi();
      if (c.onSphere) fadeTo(c, 0, 1200); // settle back on the still of the room
    });
    v.addEventListener('error', () => {
      if (current !== c) return;
      // e.g. a browser without WebM support: the still panorama stays, the bar explains
      bar.classList.remove('is-loading', 'is-playing');
      bar.classList.add('has-error');
      ui.title.textContent = 'This browser cannot play the 360° video';
      onSound(false);
      onChange();
    });

    lookAtPresenter(node);
    onChange();
  }

  function leave() {
    const c = current;
    if (!c) return;
    current = null;
    cancelAnimationFrame(c.fadeRaf);
    c.video.pause();
    c.video.removeAttribute('src');
    c.video.load();
    // the still goes back on the sphere if it is still the one on screen
    if (c.mesh && c.mesh.material && c.mesh.material.map === c.target?.texture) {
      c.mesh.material.map = c.still;
      c.mesh.material.needsUpdate = true;
      viewer.needsUpdate();
    }
    c.texture?.dispose();
    c.target?.dispose();
    c.material?.dispose();
    bar.classList.remove('is-visible', 'is-playing', 'is-loading', 'needs-sound', 'has-error');
    document.body.classList.remove('has-video-scene');
    onSound(false);
    onChange();
  }

  // ------------------------------------------------------------------ wiring
  tour.addEventListener('node-changed', ({ node }) => {
    if (current?.node.id === node.id) return;
    leave();
    const n = byId.get(node.id);
    if (n) enter(n);
  });

  ui.play.addEventListener('click', () => {
    if (!current) return;
    const v = current.video;
    if (v.ended || current.finished) {
      play(current, { fromStart: true });
      if (current.onSphere) fadeTo(current, 1);
    } else if (v.paused) play(current);
    else pause();
  });

  ui.sound.addEventListener('click', () => {
    if (!current) return;
    const v = current.video;
    v.muted = !v.muted;
    userMuted = v.muted;
    if (!v.muted && v.paused && !current.finished) play(current);
    syncUi();
  });

  ui.seek.addEventListener('input', () => {
    if (!current) return;
    seeking = true;
    const v = current.video;
    const start = current.node.video.startAt || 0;
    const dur = Math.max(0, (v.duration || 0) - start);
    const t = (Number(ui.seek.value) / 1000) * dur;
    bar.style.setProperty('--p', `${(t / (dur || 1)) * 100}%`);
    ui.time.textContent = `${clock(t)} / ${clock(dur)}`;
    v.currentTime = start + t;
    if (current.finished) {
      current.finished = false;
      if (current.onSphere) fadeTo(current, 1, 300);
    }
    current.dirty = true;
  });
  ui.seek.addEventListener('change', () => {
    seeking = false;
    syncUi();
  });

  // tab in the background: pause, and carry on when the visitor comes back
  let resumeOnShow = false;
  document.addEventListener('visibilitychange', () => {
    if (!current) return;
    if (document.hidden) {
      resumeOnShow = isPlaying();
      if (resumeOnShow) pause();
    } else if (resumeOnShow) {
      resumeOnShow = false;
      play(current);
    }
  });

  // K toggles the video (like most video players)
  window.addEventListener('keydown', (e) => {
    if (!current || e.target.closest?.('input, textarea')) return;
    if (e.key === 'k' || e.key === 'K') ui.play.click();
  });

  return {
    isActive: () => !!current,
    isPlaying,
    /** pause from outside (e.g. the cinematic tour starts) */
    pause,
  };
}
