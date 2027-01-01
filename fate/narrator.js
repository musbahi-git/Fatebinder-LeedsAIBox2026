// The cave's living voice.
//
// A small instruction model runs in a Web Worker in the player's browser. It
// writes short lines in the cave's voice and the game keeps a handful of them
// ready, so a telling never waits on a token. The model never sees the health
// numbers, the ore multiplier, or the mechanics sentence: those are appended
// afterwards by fate/voice.js from the values the server actually applied. A
// generated line that contains a number, a mechanic, a name, or anything that
// looks like an assistant reply is thrown away and the written voice speaks
// instead.
//
// The worker and the weights are optional. If the browser has no Worker, the
// download fails, the model is slow, or the tab is a test run, every narration
// falls back to the authored voice with no delay. Nothing here blocks play.

import {
  NARRATOR_MODEL,
  GENERATION_OPTIONS,
  NARRATOR_SYSTEM_PROMPT,
} from './narrator-model.js';
import { modelSource } from './model-source.js';

const GENERATION_TIMEOUT_MS = 180000;
const POOL_TARGET = 5;
const POOL_ATTEMPTS = 3;
const MAX_CONSECUTIVE_ERRORS = 3;

// Subjects the cave can open on. A line is written about one subject at a
// time, which keeps a small model focused and keeps consecutive tellings from
// sounding the same.
const THEMES = [
  'the dark',
  'the stone',
  'the tunnel',
  'your breath',
  'your hands',
  'the ore',
  'silence',
  'the cold',
  'the walls',
  'your lamp',
  'the floor',
  'the dust',
  'the water',
  'your blood',
  'the weight of the rock',
  'the path behind you',
  'the air',
  'the echo',
  'your shadow',
  'the ceiling',
  'the gold',
  'the bones in the rock',
  'the quiet',
  'the deep',
];

const STOP_ENDINGS = new Set([
  'the', 'a', 'an', 'and', 'but', 'or', 'of', 'to', 'with', 'that', 'which',
  'is', 'was', 'were', 'are', 'your', 'my', 'his', 'her', 'their', 'its',
  'in', 'on', 'at', 'for', 'from', 'by', 'as', 'if', 'when', 'while',
  'because', 'than', 'then', 'so', 'very', 'more', 'most', 'into', 'over',
  'under', 'through', 'without', 'before', 'after',
]);

const DARK_WORDS = /\b(dark|black|stone|rock|bone|blood|cold|deep|tunnel|cave|dust|gold|ore|breath|shadow|floor|wall|silence|weight|light|fire|water|salt|iron|ground|teeth|mouth|skin|flesh)\b/i;
const MECHANICS_WORDS = /\b(health|damage|percent|percentage|seconds?|minutes?|hours?|hp|hit points?|points?|stats?|stat|cooldown|multiplier)\b/i;
const META_WORDS = /\b(ai|a\.i\.|assistant|language model|model|prompt|story|scene|character|player|roleplay|role play|write|writing|continue|generate|response|example|instruction|please note|as an|sentence|line)\b/i;
const CLICHE = /\b(journey|adventure|testament|tapestry|embrace|unleash|destiny|soul|eternal|eternity|mysterious|enigmatic|life path|inner|shivers? down your spine|whispers? your name)\b/i;
// The cave speaks to a miner. A small model sometimes forgets that and writes
// an animal instead, so anything with an animal body part is thrown away.
const ANIMAL_WORDS = /\b(paws?|claws?|fur|tail|whiskers?|snout|hooves|mane|wings?|fangs?)\b/i;
const ALLOWED_CAPITALS = new Set([
  'I', 'The', 'A', 'An', 'You', 'Your', 'They', 'It', 'We', 'My', 'Me',
  'And', 'But', 'Now', 'This', 'That', 'There', 'Here', 'Even', 'When',
  'If', 'No', 'Yes', 'Do', 'Not', 'All', 'Every', 'Some', 'One', 'Nothing',
  'Look', 'Listen', 'Run', 'Take', 'Go', 'Feel', 'Breathe', 'Stay', 'Come',
  'Give', 'Keep', 'Remember', 'Something', 'Someone', 'What', 'Where', 'Why',
  'How', 'Who', 'Then', 'So', 'Only', 'Under', 'Above', 'Before', 'After',
]);

function hashString(input) {
  let h = 2166136261;
  const s = String(input ?? '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick(list, seed) {
  return list[hashString(seed) % list.length];
}

/** The chat the model is asked to answer for one subject. */
export function narratorPrompt(theme = 'the dark') {
  const subject = String(theme || 'the dark').trim() || 'the dark';
  return [
    { role: 'system', content: NARRATOR_SYSTEM_PROMPT },
    {
      role: 'user',
      content: `Write one line the cave says about ${subject}. Under twenty words. Only the line, no quotation marks.`,
    },
  ];
}

/** Turn the model's reply into one finished cave sentence. */
export function cleanGeneratedLine(raw) {
  let text = String(raw ?? '')
    .replace(/\r/g, ' ')
    .replace(/\n/g, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");
  text = text.replace(/^\s*(?:assistant|cave|narrator)\s*[:\-]\s*/i, '');
  text = text.replace(/^\s*the cave (?:says|said|speaks|whispers)\s*[:,]?\s*/i, '');
  text = text.replace(/\([^)]*\)/g, ' ');
  text = text.replace(/^[\s"'`*_#>]+/, '');
  text = text.replace(/\s+/g, ' ').trim();
  if (!text) return '';
  // Keep the first finished sentence. A reply that never reaches a full stop
  // was cut off by the token limit and is not safe to show.
  const end = text.search(/[.!?](?=["'\s]|$)/);
  if (end === -1) return '';
  text = text.slice(0, end + 1);
  text = text.replace(/^["'\s]+|["'\s]+$/g, '');
  text = text.replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text[0].toUpperCase() + text.slice(1);
}

/** True when a capitalised word is a name rather than the start of a sentence. */
function hasProperName(text) {
  const re = /\b[A-Z][a-z]{2,}\b/g;
  let match;
  while ((match = re.exec(text)) !== null) {
    const word = match[0];
    if (ALLOWED_CAPITALS.has(word)) continue;
    let i = match.index - 1;
    while (i >= 0 && /\s/.test(text[i])) i -= 1;
    if (i < 0 || /[.!?"']/.test(text[i])) continue;
    return true;
  }
  return false;
}

/**
 * Decide whether a generated line is safe to show. This is deliberately
 * strict: a rejected line costs nothing, because the authored voice is always
 * ready and always true to the mechanics.
 */
export function validateNarratorLine(line) {
  const text = String(line ?? '').trim();
  const reject = (reason) => ({ ok: false, score: 0, reason });
  if (!text) return reject('empty');
  if (!/^[A-Z]/.test(text)) return reject('not a sentence');
  if (text.length < 20 || text.length > 200) return reject('length');
  if (!/[.!?]$/.test(text)) return reject('unfinished');
  if (/"/.test(text)) return reject('quotation');
  if (/\d/.test(text)) return reject('number');
  if (/https?:|www\.|@/.test(text)) return reject('link');
  if (/[*#_`<>[\]{}|\\]/.test(text)) return reject('markup');
  if (/\.\.|,,|;;|::/.test(text)) return reject('punctuation');
  if (/(.)\1{3,}/.test(text)) return reject('repetition');
  if (/\b(\w+)\s+\1\b/i.test(text)) return reject('repeated word');
  if (MECHANICS_WORDS.test(text)) return reject('mechanics');
  if (META_WORDS.test(text)) return reject('meta');
  if (CLICHE.test(text)) return reject('cliche');
  if (ANIMAL_WORDS.test(text)) return reject('animal');
  if (hasProperName(text)) return reject('name');

  const words = text.match(/[A-Za-z']+/g) || [];
  if (words.length < 5 || words.length > 26) return reject('word count');
  const last = words[words.length - 1]?.toLowerCase();
  if (STOP_ENDINGS.has(last)) return reject('unfinished');
  if (/ly$/.test(last)) return reject('weak ending');
  if (/\bi\b/.test(text.slice(1, -1))) return reject('lowercase i');

  let score = 0;
  if (/\byou(r)?\b/i.test(text)) score += 2;
  if (DARK_WORDS.test(text)) score += 1;
  if (words.length >= 6 && words.length <= 24) score += 1;
  if (words.length > 30) score -= 1;
  return { ok: score >= 2, score, reason: score >= 2 ? 'ok' : 'weak' };
}

// ── Worker management ──────────────────────────────────────────────────────

let worker = null;
let state = 'idle';
let lastError = '';
let progress = 0;
let nextId = 0;
let consecutiveErrors = 0;
const pending = new Map();
const pool = [];
let filling = false;
let themeCursor = -1;

function narratorDisabled() {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') return true;
  if (window.__FATEBINDER_DISABLE_NARRATOR === true) return true;
  try {
    if (new URLSearchParams(window.location.search).has('e2e')) return true;
  } catch {
    return false;
  }
  return false;
}

function fail(reason) {
  state = 'failed';
  lastError = String(reason || 'narrator unavailable');
  for (const { resolve, timer } of pending.values()) {
    clearTimeout(timer);
    resolve(null);
  }
  pending.clear();
  pool.length = 0;
  if (worker) {
    try { worker.terminate(); } catch { /* already gone */ }
    worker = null;
  }
}

function ensureWorker() {
  if (narratorDisabled()) {
    state = 'disabled';
    return null;
  }
  if (state === 'failed') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./narrator.worker.js', import.meta.url), { type: 'module' });
  } catch (err) {
    fail(err);
    return null;
  }
  state = 'loading';
  worker.onmessage = (event) => {
    const msg = event.data ?? {};
    if (msg.type === 'progress') { progress = msg.progress; return; }
    if (msg.type === 'ready') {
      state = 'ready';
      lastError = '';
      consecutiveErrors = 0;
      fillPool();
      return;
    }
    if (msg.type === 'result') {
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      clearTimeout(entry.timer);
      consecutiveErrors = 0;
      entry.resolve(msg.text);
      return;
    }
    if (msg.type === 'error') {
      const entry = pending.get(msg.id);
      if (entry) {
        pending.delete(msg.id);
        clearTimeout(entry.timer);
        entry.resolve(null);
      }
      consecutiveErrors += 1;
      if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) fail(msg.message || 'narrator error');
      return;
    }
    if (msg.type === 'fatal') fail(msg.message || 'narrator error');
  };
  worker.onerror = (event) => fail(event?.message || 'narrator worker failed');
  worker.postMessage({ type: 'warm', source: modelSource() });
  return worker;
}

/** Start loading the model without waiting for it. Safe to call repeatedly. */
export function warmNarrator() {
  ensureWorker();
}

/** Drop the model and its memory. Calling warmNarrator starts it again. */
export function stopNarrator() {
  fail('stopped');
  state = 'idle';
  lastError = '';
  progress = 0;
}

export function isNarratorReady() {
  return state === 'ready';
}

export function narratorStatus() {
  return {
    state: narratorDisabled() ? 'disabled' : state,
    error: lastError,
    model: NARRATOR_MODEL.id,
    revision: NARRATOR_MODEL.revision,
    downloadBytes: NARRATOR_MODEL.downloadBytes,
    progress,
    pool: pool.length,
  };
}

function nextTheme() {
  if (themeCursor < 0) {
    themeCursor = Math.floor(Math.random() * THEMES.length);
  }
  const theme = THEMES[themeCursor % THEMES.length];
  themeCursor += 1;
  return theme;
}

function request(messages, timeoutMs = GENERATION_TIMEOUT_MS) {
  const w = ensureWorker();
  if (!w || state !== 'ready') return Promise.resolve(null);
  return new Promise((resolve) => {
    const id = ++nextId;
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve(null);
    }, timeoutMs);
    pending.set(id, { timer, resolve });
    w.postMessage({ type: 'generate', id, messages, options: GENERATION_OPTIONS });
  });
}

// Fill the pool one line at a time. Runs entirely in the background: a telling
// takes whatever is ready and never waits for this.
async function fillPool() {
  if (filling || state !== 'ready') return;
  filling = true;
  let attempts = 0;
  try {
    while (state === 'ready' && pool.length < POOL_TARGET && attempts < POOL_ATTEMPTS) {
      attempts += 1;
      const raw = await request(narratorPrompt(nextTheme()));
      if (raw == null) break;
      const line = cleanGeneratedLine(raw);
      const verdict = validateNarratorLine(line);
      if (verdict.ok && !pool.includes(line)) pool.push(line);
    }
  } finally {
    filling = false;
  }
}

/**
 * One line the model has already written, or an empty string when none is
 * ready. Taking a line starts a background refill. This never blocks.
 */
export function takeCaveLine() {
  if (state !== 'ready') return '';
  if (!pool.length) {
    fillPool();
    return '';
  }
  const line = pool.shift();
  fillPool();
  return line;
}

/**
 * Ask the local model for one cave line and wait for it. Used by tests and by
 * anything that wants a single line without the pool. Returns null when the
 * narrator is not ready, not available, or produced something that failed
 * validation. The call never throws.
 */
export async function generateCaveLine({ seed = '', theme = '', timeoutMs = GENERATION_TIMEOUT_MS } = {}) {
  if (narratorDisabled()) return null;
  const subject = theme || pick(THEMES, `${seed}|narrator`);
  const raw = await request(narratorPrompt(subject), timeoutMs);
  if (!raw) return null;
  const line = cleanGeneratedLine(raw);
  const verdict = validateNarratorLine(line);
  return verdict.ok ? line : null;
}

export const _internals = {
  THEMES,
  POOL_TARGET,
  narratorDisabled,
  hashString,
};
