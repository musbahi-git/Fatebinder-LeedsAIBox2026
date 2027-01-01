// The weaver.
//
// Reads the player's answer with a very small language model running in the
// browser tab (a 22M parameter sentence encoder, fetched once from a public
// CDN and cached by the browser). It uses the meaning of the answer to choose
// one of 500 fates, including which way the fate turns, and to choose the next
// question the cave asks.
//
// If the model cannot load — offline, slow connection, old browser — the
// keyword matcher below takes over and the game carries on. Nothing here
// touches the network until the first fate prompt, and nothing blocks play.

import {
  FAMILIES,
  TIERS,
  familyById,
  effectsFor,
  durationWord,
} from './effects.js';
import {
  readAnswer,
  tierForReading,
  durationForReading,
  targetBiasForReading,
} from './reading.js';
import { narrate, quoteAnswer } from './voice.js';
import { modelSource, configureRuntime } from './model-source.js';

const MODEL_ID = 'Xenova/all-MiniLM-L6-v2';
// If the model is not ready in this window the fate is woven by keyword and
// the download carries on in the background for the next one.
const MODEL_TIMEOUT_MS = 5000;

let extractorPromise = null;
let vectorCache = new Map();
let modelState = 'idle';
let modelError = null;
let lastFailureAt = 0;

export function modelStatus() {
  return { state: modelState, error: modelError, id: MODEL_ID };
}

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('model timeout')), ms));
}

async function getExtractor() {
  if (modelState === 'failed' && Date.now() - lastFailureAt < 90000) {
    throw new Error(modelError || 'model unavailable');
  }
  if (!extractorPromise) {
    modelState = 'loading';
    extractorPromise = (async () => {
      const source = modelSource();
      const mod = await import(source.transformersUrl);
      configureRuntime(mod, source, { localModels: true });
      const pipe = await mod.pipeline('feature-extraction', MODEL_ID, { dtype: 'q8' });
      modelState = 'ready';
      modelError = null;
      return pipe;
    })().catch((err) => {
      extractorPromise = null;
      modelState = 'failed';
      modelError = String(err && err.message ? err.message : err);
      lastFailureAt = Date.now();
      throw err;
    });
  }
  return extractorPromise;
}

/** Start fetching the model without waiting for it. */
export function warmModel() {
  getExtractor().catch(() => {});
}

async function defaultEmbedder(texts) {
  const pipe = await Promise.race([getExtractor(), timeout(MODEL_TIMEOUT_MS)]);
  const output = await pipe(texts, { pooling: 'mean', normalize: true });
  const list = output.tolist();
  return Array.isArray(list[0]) ? list : [list];
}

function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function familyText(f) {
  const poles = f.poles.map((p) => `${p.label}: ${p.keywords}`).join('. ');
  return `${f.name}. ${f.tags}. ${poles}. The cave answers a choice about ${f.name.toLowerCase()}.`;
}

function poleText(p) {
  return `${p.label}. ${p.keywords}. ${p.note}`;
}

// One batch embeds every family and every pole. Cached for the session, so
// the model only ever does this work once.
async function ensureVectors(embedder) {
  if (!embedder && vectorCache.has('default')) return vectorCache.get('default');
  const embed = embedder || defaultEmbedder;
  // Family and pole documents are interleaved, matching the split below.
  const docs = [];
  for (const f of FAMILIES) {
    docs.push(familyText(f));
    for (const p of f.poles) docs.push(poleText(p));
  }
  const vectors = await embed(docs);
  if (!Array.isArray(vectors) || vectors.length !== docs.length) return null;
  const famMap = new Map();
  const poleMap = new Map();
  let i = 0;
  for (const f of FAMILIES) {
    famMap.set(f.id, vectors[i]);
    i += 1;
    for (const p of f.poles) {
      poleMap.set(`${f.id}:${p.id}`, vectors[i]);
      i += 1;
    }
  }
  const bundle = { famMap, poleMap };
  if (!embedder) vectorCache.set('default', bundle);
  return bundle;
}

function scoreKeywords(text, keywords) {
  const lower = ` ${String(text || '').toLowerCase()} `;
  let score = 0;
  for (const raw of String(keywords || '').split(',')) {
    const tag = raw.trim().toLowerCase();
    if (!tag) continue;
    if (lower.includes(tag)) score += 1 + tag.length / 12;
  }
  return score;
}

function keywordScores(text) {
  const scores = new Map();
  for (const f of FAMILIES) {
    const poleScore = f.poles.reduce((sum, p) => sum + scoreKeywords(text, p.keywords), 0);
    scores.set(f.id, scoreKeywords(text, f.tags) + poleScore * 0.4);
  }
  return scores;
}

function hashString(input) {
  let h = 2166136261;
  const s = String(input);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function bestFamilyByKeywords(text) {
  const scores = keywordScores(text);
  let best = null;
  let bestScore = -1;
  for (const f of FAMILIES) {
    const score = scores.get(f.id) || 0;
    if (score > bestScore) {
      best = f;
      bestScore = score;
    }
  }
  // Nothing in the answer matched: pick deterministically from the words, so
  // the cave still answers rather than stalling.
  if (!best || bestScore <= 0) {
    best = FAMILIES[hashString(text) % FAMILIES.length];
  }
  return best;
}

function bestFamilyByVectors(answerVector, famMap, text) {
  let best = null;
  let bestScore = -Infinity;
  const keywords = keywordScores(text);
  for (const f of FAMILIES) {
    const v = famMap.get(f.id);
    if (!v) continue;
    const semantic = cosine(answerVector, v);
    const prior = Math.min(0.12, (keywords.get(f.id) || 0) * 0.02);
    const score = semantic + prior;
    if (score > bestScore) {
      best = f;
      bestScore = score;
    }
  }
  return best || bestFamilyByKeywords(text);
}

function bestPoleByKeywords(family, text) {
  let best = family.poles[0];
  let bestScore = -1;
  for (const p of family.poles) {
    const score = scoreKeywords(text, p.keywords);
    if (score > bestScore) {
      best = p;
      bestScore = score;
    }
  }
  if (bestScore <= 0) {
    best = family.poles[hashString(text) % family.poles.length];
  }
  return best;
}

function bestPoleByVectors(family, answerVector, poleMap, text) {
  let best = null;
  let bestScore = -Infinity;
  for (const p of family.poles) {
    const v = poleMap.get(`${family.id}:${p.id}`);
    if (!v) continue;
    const semantic = cosine(answerVector, v);
    const prior = Math.min(0.1, scoreKeywords(text, p.keywords) * 0.02);
    const score = semantic + prior;
    if (score > bestScore) {
      best = p;
      bestScore = score;
    }
  }
  return best || bestPoleByKeywords(family, text);
}

// The shape of the telling decides how hard the fate lands and how long it
// holds. Force picks the tier; weight picks the duration. The old hash pick is
// kept only as a fallback for a malformed catalogue.
function pickEffect(family, pole, text, seed, reading, chronicleLength = 0) {
  const pool = effectsFor(family.id).filter((e) => e.pole === pole.id);
  if (!pool.length) return null;
  const tier = tierForReading(reading);
  const duration = durationForReading(reading);
  const exact = pool.find((e) => e.tier === tier && e.duration === duration);
  if (exact) return exact;
  const nearest = pool.slice().sort((a, b) => {
    const da = Math.abs(a.tier - tier) + (a.duration === duration ? 0 : 0.5);
    const db = Math.abs(b.tier - tier) + (b.duration === duration ? 0 : 0.5);
    return da - db;
  })[0];
  if (nearest) return nearest;
  const h = hashString(`${text}|${seed}|${chronicleLength}`);
  return pool[h % pool.length];
}

function chooseTarget(party, actor, bias = 'weakest') {
  const actorId = actor && actor.id;
  const others = (party || []).filter((p) => p && p.id !== actorId && (p.health ?? 100) > 0);
  if (others.length) {
    const byHealth = others.slice().sort((a, b) => (a.health ?? 100) - (b.health ?? 100));
    const byOre = others.slice().sort((a, b) => (b.ore ?? 0) - (a.ore ?? 0));
    if (bias === 'richest') return byOre[0];
    if (bias === 'strongest') return byHealth[byHealth.length - 1];
    // The default: whoever is closest to the end of their rope. Fate likes a
    // mark, and a cruel answer should find the weakest one in the room.
    return byHealth[0];
  }
  const self = (party || []).find((p) => p && p.id === actorId);
  return self || { id: actorId, name: (actor && actor.name) || 'you' };
}

function chooseQuestion(family, answer, reading, chronicleLength = 0) {
  const list = family.questions || [];
  if (!list.length) {
    return { q: 'The cave waits. What do you do next?', choices: ['Go deeper', 'Turn back', 'Stay still'] };
  }
  // The next question follows the shape of the answer as well as its topic:
  // a guarded answer gets a different door than a blunt one.
  const h = hashString(
    `${answer}|q|${chronicleLength}|${reading?.nerve ?? ''}|${reading?.stance ?? ''}|${reading?.register ?? ''}`,
  );
  return list[h % list.length];
}

function quote(answer, max = 72, who = null) {
  const clean = String(answer || '').replace(/\s+/g, ' ').trim();
  if (!clean) return who ? `${who} said nothing.` : 'You said nothing.';
  const short = clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
  const lead = who ? `${who} said` : 'You said';
  return `${lead} "${short}".`;
}

function buildNarrative(answer, effect, tier, who = null) {
  const tail = effect.duration === 20
    ? 'It fades within twenty seconds.'
    : 'It holds for the better part of a minute.';
  return `${quote(answer, 72, who)} ${effect.note} ${tier.clause} ${tail}`;
}

/**
 * Weave one fate. Pure data out; no DOM, no network unless the model is used.
 */
export async function weaveFateWithModel({
  answer,
  question = '',
  actor = {},
  party = [],
  chronicle = [],
  others = [],
  seed = 'solo',
  embedder = null,
} = {}) {
  // Sometimes the cave picks up something another player said earlier and
  // grows the next fate out of that instead. One answer in three, when there
  // is another voice to draw on.
  let basis = null;
  const voices = (others || []).filter((o) => o && o.id !== (actor && actor.id) && o.answer);
  if (voices.length) {
    const roll = hashString(`${answer}|${seed}|${chronicle.length}|other`) % 3;
    if (roll === 0) {
      basis = voices[hashString(`${answer}|${question}|${seed}`) % voices.length];
    }
  }

  const basisAnswer = basis ? basis.answer : answer;
  const basisQuestion = basis ? (basis.question || '') : question;
  const basisName = basis ? (basis.name || 'Another miner') : null;

  // The answer decides the fate. The question is only context, and only when
  // the answer is too short to stand on its own: a loaded question should not
  // pick the consequence for the player.
  const answerWords = String(basisAnswer || '').trim().split(/\s+/).filter(Boolean).length;
  const text = answerWords < 3
    ? `${basisAnswer} ${basisQuestion}`.trim()
    : String(basisAnswer).trim();
  let family = null;
  let pole = null;
  let source = 'keywords';
  let semanticScore = null;

  try {
    const bundle = await ensureVectors(embedder);
    if (bundle) {
      const embed = embedder || defaultEmbedder;
      const [answerVector] = await embed([text]);
      family = bestFamilyByVectors(answerVector, bundle.famMap, text);
      pole = bestPoleByVectors(family, answerVector, bundle.poleMap, text);
      source = 'model';
      const v = family && bundle.famMap.get(family.id);
      semanticScore = v ? Number(cosine(answerVector, v).toFixed(3)) : null;
    }
  } catch (err) {
    modelError = String(err && err.message ? err.message : err);
  }

  if (!family) {
    family = bestFamilyByKeywords(text);
    pole = bestPoleByKeywords(family, text);
  }

  // How the answer was said, not just what it was about. Force chooses the
  // tier, weight chooses how long the fate holds, and the shape of the answer
  // decides whose turn it is to carry it.
  const reading = readAnswer(basisAnswer);
  const effect = pickEffect(family, pole, text, seed, reading, chronicle.length);
  const tier = TIERS[effect.tier - 1];
  const target = basis
    ? (party.find((p) => p && p.id === basis.id) || { id: basis.id, name: basisName })
    : chooseTarget(party, actor, targetBiasForReading(reading));
  const next = chooseQuestion(family, answer, reading, chronicle.length);

  let hpDelta = 0;
  let effectType = 'world_event';
  let effectAmount = 0;
  let oreMultiplier = 1;

  if (family.id === 'vitality') {
    hpDelta = effect.pole === 'mend' ? effect.magnitude : -effect.magnitude;
  } else if (family.id === 'fortune') {
    effectType = effect.pole === 'gift' ? 'ore_gain' : 'ore_loss';
    effectAmount = effect.pole === 'gift' ? effect.magnitude : -effect.magnitude;
    const share = effect.magnitude / 100;
    oreMultiplier = Math.max(0.45, Math.min(1.8,
      effect.pole === 'gift' ? 1 + share : 1 - share));
  }

  // The telling is built from the same numbers about to be applied, so it
  // cannot promise a wound the game does not open. Recent tellings are passed
  // in so the cave does not repeat itself.
  const narrative = narrate({
    answer: basisAnswer,
    speaker: basisName,
    effect,
    reading,
    hpDelta,
    oreMultiplier,
    seed: `${seed}|${effect.id}|${chronicle.length}`,
    avoid: chronicle.slice(-8).map((entry) => entry?.note).filter(Boolean),
  });

  const nextChronicle = [
    ...(chronicle || []),
    {
      chapter: chronicle.length + 1,
      note: narrative,
      fateId: effect.id,
      family: family.id,
      target: target.name,
    },
  ];

  return {
    fateId: effect.id,
    title: effect.name,
    narrative,
    next_question: next.q,
    next_choices: next.choices,
    target: {
      id: target.id,
      name: target.name,
      alone: target.id === (actor && actor.id),
    },
    effect: {
      hp_delta: hpDelta,
      ore_multiplier: oreMultiplier,
      world_note: narrative,
      effect_type: effectType,
      effect_amount: effectAmount,
      suggested_choices: next.choices,
      local_kind: family.id,
      local_pole: effect.pole,
      local_magnitude: Number(effect.magnitude.toFixed(3)),
      local_duration: effect.duration,
      local_tier: effect.tier,
      local_note: effect.note,
    },
    chronicle: nextChronicle,
    meta: {
      source,
      basis: basis ? 'other' : 'self',
      basisName,
      family: family.id,
      pole: effect.pole,
      tier: effect.tier,
      tierWord: tier.word,
      durationWord: durationWord(effect.duration),
      semanticScore,
      effectId: effect.id,
      reading: {
        force: reading.force,
        weight: reading.weight,
        warmth: reading.warmth,
        certainty: reading.certainty,
        acquisition: reading.acquisition,
        violence: reading.violence,
        register: reading.register,
        stance: reading.stance,
        lengthBand: reading.lengthBand,
      },
    },
  };
}

// Exposed for tests and for the console-minded.
export const _internals = {
  cosine,
  hashString,
  keywordScores,
  scoreKeywords,
  bestFamilyByKeywords,
  bestFamilyByVectors,
  bestPoleByKeywords,
  bestPoleByVectors,
  pickEffect,
  chooseTarget,
  chooseQuestion,
  buildNarrative,
  familyText,
  poleText,
  resetModelCache: () => {
    extractorPromise = null;
    vectorCache = new Map();
    modelState = 'idle';
    modelError = null;
    lastFailureAt = 0;
  },
};

export { familyById };
