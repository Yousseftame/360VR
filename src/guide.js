/**
 * TOUR GUIDE — chat panel (bottom-right).
 * Answers come from src/guide-brain.js, which runs in the browser:
 * free, instant, works offline. When an answer has an `action`
 * ({ node, feature }) the visitor is walked there and turned to face the feature.
 */
import { createBrain } from './guide-brain.js';
import quipMark from './quip-mark.png';
import quipLogo from './quip-logo.png';

// Both cut out of public/og-image.png (white + turquoise dot, transparent background)
/** House mark only: for the round launcher button */
const LOGO = `<img class="quip-mark" src="${quipMark}" alt="" width="192" height="192" draggable="false" decoding="async" />`;
/** Full logo (mark + QUIP. + tagline): for the chat header */
const LOGO_FULL = `<img class="ai-guide__logo" src="${quipLogo}" alt="QUIP — Innovation &amp; General Contracting" width="689" height="128" draggable="false" decoding="async" />`;
const CLOSE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
const SEND = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>`;
const PIN = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.8" r="2.3"/></svg>`;

const PLAY = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>`;
const HERO_CHIP = 'Surprise me'; // starts the cinematic tour: styled to stand out

const SUGGESTIONS = [
  HERO_CHIP,
  'Take me to the grand staircase',
  'Show me the most impressive ceiling',
  'Give me a quick history',
];
const THINK_MS = 420; // short pause so the answer feels natural

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** Plain text with **bold** and line breaks */
const formatReply = (s) => escapeHtml(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');

const chipHtml = (s) =>
  s === HERO_CHIP
    ? `<button type="button" class="ai-chip ai-chip--hero" data-ask="${escapeHtml(s)}"><span class="ai-chip__play">${PLAY}</span>${escapeHtml(s)}<span class="ai-chip__tag">Cinematic tour</span></button>`
    : `<button type="button" class="ai-chip" data-ask="${escapeHtml(s)}">${escapeHtml(s)}</button>`;
// the hero chip always comes first
const chipsHtml = (list) =>
  `<div class="ai-guide__chips">${[...list].sort((a, b) => (b === HERO_CHIP) - (a === HERO_CHIP)).map(chipHtml).join('')}</div>`;

export function createGuide({ getCurrentNodeId, nodeName, featureName, navigate, onOpenChange }) {
  const brain = createBrain();
  let open = false;
  let busy = false;

  // ------------------------------------------------------------------ markup
  const launcher = document.createElement('button');
  launcher.type = 'button';
  launcher.className = 'ai-launcher';
  launcher.setAttribute('aria-label', 'Ask the tour guide');
  launcher.setAttribute('aria-expanded', 'false');
  launcher.setAttribute('aria-controls', 'ai-guide');
  launcher.dataset.aos = 'fade-left';
  launcher.dataset.aosDuration = '750';
  // wide screens: full QUIP logo | "Ask the guide"; smaller screens: round house icon only
  launcher.innerHTML = `
    <span class="ai-launcher__icon">${LOGO}</span>
    <img class="ai-launcher__logo" src="${quipLogo}" alt="" width="689" height="128" draggable="false" decoding="async" />
    <span class="ai-launcher__sep" aria-hidden="true"></span>
    <span class="ai-launcher__label">Ask the guide</span>`;

  const panel = document.createElement('section');
  panel.className = 'ai-guide';
  panel.id = 'ai-guide';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Tour guide');
  panel.setAttribute('aria-hidden', 'true');
  panel.innerHTML = `
    <header class="ai-guide__head">
      <div class="ai-guide__titles">
        ${LOGO_FULL}
        <span class="ai-guide__title">Smart Guide · Ask me anything about this place</span>
      </div>
      <button class="ai-guide__close" type="button" aria-label="Close the guide">${CLOSE}</button>
    </header>
    <div class="ai-guide__log" aria-live="polite">
      <div class="ai-msg ai-msg--bot">
        <p>Hi! I'm your guide. Ask me about the building, or tell me where you'd like to go and I'll take you there.</p>
      </div>
      ${chipsHtml(SUGGESTIONS)}
    </div>
    <form class="ai-guide__form" autocomplete="off">
      <input class="ai-guide__input" name="q" type="text" maxlength="500" placeholder="e.g. Show me the Banquet Hall" aria-label="Your question" />
      <button class="ai-guide__send" type="submit" aria-label="Send">${SEND}</button>
    </form>
    <p class="ai-guide__note">Try “take me to the Banquet Hall” or “where am I?”</p>`;

  const app = document.getElementById('app') || document.body;
  app.append(launcher, panel);

  const log = panel.querySelector('.ai-guide__log');
  const form = panel.querySelector('.ai-guide__form');
  const input = panel.querySelector('.ai-guide__input');
  const sendBtn = panel.querySelector('.ai-guide__send');

  // ----------------------------------------------------------------- helpers
  function setOpen(next) {
    if (open === next) return;
    open = next;
    panel.classList.toggle('is-open', open);
    panel.setAttribute('aria-hidden', String(!open));
    launcher.classList.toggle('is-active', open);
    launcher.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('guide-open', open); // phones: hides what the sheet would overlap
    // phones: don't pop the keyboard up on open, the suggestions come first
    if (open && !window.matchMedia('(max-width: 640px)').matches) setTimeout(() => input.focus({ preventScroll: true }), 220);
    onOpenChange?.(open);
  }

  function addMessage(role, html, extra = '') {
    const el = document.createElement('div');
    el.className = `ai-msg ai-msg--${role} ${extra}`.trim();
    el.innerHTML = html;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }

  function setBusy(next) {
    busy = next;
    input.disabled = next;
    sendBtn.disabled = next;
    panel.classList.toggle('is-busy', next);
  }

  async function ask(text) {
    const question = text.trim();
    if (!question || busy) return;
    log.querySelectorAll('.ai-guide__chips').forEach((c) => c.remove()); // old suggestions
    addMessage('user', `<p>${escapeHtml(question)}</p>`);
    setBusy(true);
    const typing = addMessage('bot', '<span class="ai-typing"><i></i><i></i><i></i></span>', 'ai-msg--typing');
    await new Promise((r) => setTimeout(r, THINK_MS));
    typing.remove();

    const { reply, action, suggestions } = brain.answer(question, getCurrentNodeId());
    let chip = '';
    if (action?.node) {
      const label = action.feature ? `${nodeName(action.node)} · ${featureName(action.feature)}` : nodeName(action.node);
      chip = `<span class="ai-move">${PIN}${escapeHtml(label)}</span>`;
    }
    addMessage('bot', `${chip}<p>${formatReply(reply)}</p>`);
    if (suggestions?.length) {
      log.insertAdjacentHTML('beforeend', chipsHtml(suggestions));
      log.scrollTop = log.scrollHeight;
    }
    setBusy(false);
    if (open && !window.matchMedia('(max-width: 640px)').matches) input.focus({ preventScroll: true });
    if (action) navigate(action);
  }

  // ------------------------------------------------------------------ events
  launcher.addEventListener('click', () => setOpen(!open));
  panel.querySelector('.ai-guide__close').addEventListener('click', () => setOpen(false));
  log.addEventListener('click', (e) => {
    const chip = e.target.closest('.ai-chip');
    if (chip) ask(chip.dataset.ask);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value;
    input.value = '';
    ask(text);
  });
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      setOpen(false);
      launcher.focus();
    }
  });

  return { setOpen, isOpen: () => open, ask };
}
