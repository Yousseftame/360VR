/**
 * GUIDE BRAIN — understands the visitor's message entirely in the browser.
 * ---------------------------------------------------------------------------
 * Free and offline: no AI service. It scores the message against the place
 * names and aliases (with typo tolerance), recognises a few intents
 * (greeting, help, "where am I", "surprise me", "next") and the FAQ,
 * and answers with the tour's own descriptions.
 *
 * answer(text, currentNodeId) -> { reply, action: { node, feature } | null, suggestions: string[] }
 */
import { SITE } from './site.js';
import { ALIASES, HIGHLIGHTS, FAQ } from './guide-knowledge.js';

// ------------------------------------------------------------------ text tools
/** lower-case, no accents/diacritics, unified Arabic letters, punctuation -> spaces */
export function normalize(s) {
  return ` ${s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ß/g, 'ss')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[’'`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;
}

const STOP = new Set(
  'a an the to of in on at me my i you your is are was be please can could would will show take bring go get let lets want like see visit find where what which how this that it its there here and or for with from about tell some something just now ok okay hall room floor'.split(' ')
);
const words = (norm) => norm.trim().split(' ').filter((w) => w && !STOP.has(w));

/** edit distance ≤ 1 (one typo), for words of 5+ letters */
function nearlySame(a, b) {
  if (a === b) return true;
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

const hasPhrase = (norm, phrase) => norm.includes(normalize(phrase));
const hasAny = (norm, phrases) => phrases.some((p) => hasPhrase(norm, p));

// -------------------------------------------------------------- the knowledge
const stripHtml = (s) => s.replace(/<h2>.*?<\/h2>/s, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const floorName = (id) => SITE.model.floors.find((f) => f.id === id)?.name.toLowerCase() ?? '';
const nodeById = new Map(SITE.nodes.map((n) => [n.id, n]));
const poiById = new Map(SITE.pois.map((p) => [p.id, p]));

/** One entry per place you can be taken to: viewpoints and features */
const TARGETS = [
  ...SITE.nodes.map((n) => ({ kind: 'node', id: n.id, node: n.id, name: n.name })),
  ...SITE.pois.map((p) => ({ kind: 'poi', id: p.id, node: p.node, name: p.name })),
].map((t) => {
  const phrases = [t.name, ...(ALIASES[t.id] || [])].map(normalize);
  return { ...t, phrases, nameWords: words(normalize(t.name)) };
});

function scoreTarget(t, norm, qWords) {
  let score = 0;
  for (const p of t.phrases) {
    if (norm.includes(p)) score += 10 + 3 * p.trim().split(' ').length; // longer phrase = more specific
  }
  if (score) return score;
  // no exact phrase: typo-tolerant single words ("staircse", "banqet")
  for (const p of t.phrases) {
    const pw = p.trim().split(' ');
    if (pw.length === 1 && qWords.some((w) => nearlySame(w, pw[0]))) score = Math.max(score, 8);
  }
  for (const w of t.nameWords) if (qWords.includes(w)) score += 2;
  return score;
}

function bestTarget(norm) {
  const qWords = words(norm);
  let best = null;
  for (const t of TARGETS) {
    const score = scoreTarget(t, norm, qWords);
    // ties go to features (they also turn the camera to the right spot)
    if (score > 0 && (!best || score > best.score || (score === best.score && t.kind === 'poi'))) {
      best = { ...t, score };
    }
  }
  return best && best.score >= 6 ? best : null;
}

function bestFaq(norm) {
  let best = null;
  for (const f of FAQ) {
    const score = f.keys.reduce((s, k) => (hasPhrase(norm, k) ? s + 10 + 3 * k.split(' ').length : s), 0);
    if (score && (!best || score > best.score)) best = { ...f, score };
  }
  return best;
}

// ------------------------------------------------------------------ replies
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const ARRIVE = ['Here we are', 'Welcome to', 'This is', 'Now you’re in'];

function featureSuggestions(nodeId) {
  const here = SITE.pois.filter((p) => p.node === nodeId).map((p) => `Tell me about the ${p.name.replace(/^the /i, '')}`);
  return [...here.slice(0, 1), 'Surprise me', 'What’s next?'];
}

function describeNode(node, already) {
  const lead = already ? `You’re already in the ${node.name}` : `${pick(ARRIVE)} the ${node.name}`;
  const features = SITE.pois.filter((p) => p.node === node.id);
  const tip = features.length ? ` Look for the info point “${features[0].name}”.` : '';
  return `${lead} (${floorName(node.floor)}). ${node.description}${tip}`;
}

function describePoi(poi, already) {
  const node = nodeById.get(poi.node);
  const lead = already ? `Look here: the ${poi.name}` : `Here’s the ${poi.name}, in the ${node.name}`;
  return `${lead.replace(/the the /i, 'the ')}. ${stripHtml(poi.description)}`;
}

function goToTarget(t, currentNodeId) {
  const already = t.node === currentNodeId;
  if (t.kind === 'poi') {
    return {
      reply: describePoi(poiById.get(t.id), already),
      action: { node: t.node, feature: t.id },
      suggestions: ['Surprise me', 'What’s next?'],
    };
  }
  const node = nodeById.get(t.id);
  return {
    reply: describeNode(node, already),
    action: already ? null : { node: t.id, feature: null },
    suggestions: featureSuggestions(t.id),
  };
}

// ------------------------------------------------------------------- intents
const INTENTS = {
  greeting: ['hi', 'hello', 'hey', 'good morning', 'good evening', 'hallo', 'guten tag', 'مرحبا', 'اهلا', 'السلام عليكم', 'هاي'],
  thanks: ['thanks', 'thank you', 'thx', 'great', 'awesome', 'danke', 'شكرا', 'تسلم'],
  help: ['help', 'what can you do', 'what can i ask', 'options', 'hilfe', 'ساعدني', 'مساعده'],
  where: ['where am i', 'what is this', 'whats this', 'this room', 'this place', 'tell me about here', 'describe', 'what am i looking at', 'wo bin ich', 'اين انا', 'وين انا', 'ما هذا'],
  timeline: ['construction', 'progress', 'timeline', 'before and after', 'before after', 'how it was built', 'building stages', 'stages', 'under construction', 'site progress', 'baufortschritt', 'مراحل البناء', 'مراحل الانشاء', 'الانشاء', 'تقدم العمل'],
  cinema: ['surprise', 'surprise me', 'give me a tour', 'show me around', 'grand tour', 'full tour', 'tour', 'movie', 'film', 'cinematic', 'play', 'autopilot', 'rundgang', 'جوله', 'فاجئني', 'فيلم'],
  surprise: ['impressive', 'beautiful', 'best', 'highlight', 'highlights', 'recommend', 'must see', 'favourite', 'favorite', 'coolest', 'اجمل', 'افضل'],
  next: ['next', 'continue', 'keep going', 'another place', 'next room', 'weiter', 'التالي', 'كمان'],
};

export function createBrain() {
  let highlightIndex = 0;

  function surprise(currentNodeId) {
    for (let i = 0; i < HIGHLIGHTS.length; i++) {
      const h = HIGHLIGHTS[(highlightIndex + i) % HIGHLIGHTS.length];
      if (h.node !== currentNodeId) {
        highlightIndex = (highlightIndex + i + 1) % HIGHLIGHTS.length;
        const t = h.feature ? { kind: 'poi', id: h.feature, node: h.node } : { kind: 'node', id: h.node, node: h.node };
        const res = goToTarget(t, currentNodeId);
        return { ...res, reply: `One of my favourites! ${res.reply}`, suggestions: ['Show me another highlight', 'What’s next?'] };
      }
    }
    return null;
  }

  function nextPlace(currentNodeId) {
    const i = SITE.nodes.findIndex((n) => n.id === currentNodeId);
    const node = SITE.nodes[(i + 1) % SITE.nodes.length];
    return goToTarget({ kind: 'node', id: node.id, node: node.id }, currentNodeId);
  }

  function answer(text, currentNodeId) {
    const norm = normalize(text);
    const target = bestTarget(norm);
    const faq = bestFaq(norm);
    const is = (name) => hasAny(norm, INTENTS[name]);

    if (faq && (!target || faq.score > target.score)) {
      return { reply: faq.answer, action: faq.go ?? null, suggestions: faq.suggestions ?? ['Surprise me', 'What can you do?'] };
    }
    if (target) return goToTarget(target, currentNodeId);
    if (is('timeline')) {
      return {
        reply: 'Here’s the construction timeline: slide through the stages to see this spot from bare structure to handover, or tap Compare for a before / after view.',
        action: { timeline: true },
        suggestions: ['Surprise me', 'Take me to the grand staircase'],
      };
    }
    if (is('cinema')) {
      return {
        reply: 'Sit back and enjoy: starting the cinematic tour 🎬 Tap the screen anytime to pause and look around.',
        action: { cinema: true },
        suggestions: [],
      };
    }
    if (is('surprise')) return surprise(currentNodeId);
    if (is('next')) return nextPlace(currentNodeId);
    if (is('where')) {
      const node = nodeById.get(currentNodeId);
      if (node) return { reply: describeNode(node, true), action: null, suggestions: featureSuggestions(node.id) };
    }
    if (is('help')) {
      return {
        reply: 'Tell me where you’d like to go and I’ll walk you there — a room, a floor or a detail like “the statue” or “the stage”. You can also ask “where am I?”, “surprise me” or about the building’s history.',
        action: null,
        suggestions: ['Take me to the grand staircase', 'Surprise me', 'Give me a quick history'],
      };
    }
    if (is('thanks')) return { reply: 'You’re welcome! Where shall we go next?', action: null, suggestions: ['Surprise me', 'What’s next?'] };
    if (is('greeting')) {
      return { reply: 'Hello and welcome! Where would you like to go?', action: null, suggestions: ['Surprise me', 'Take me to the Banquet Hall', 'What can you do?'] };
    }

    const places = HIGHLIGHTS.slice(0, 3).map((h) => `Take me to the ${nodeById.get(h.node).name}`);
    return {
      reply: 'Sorry, I didn’t quite get that. I know every room in this building — try asking for a place, or pick one of these:',
      action: null,
      suggestions: places,
    };
  }

  return { answer };
}
