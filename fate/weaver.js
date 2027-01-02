// The weaver.
//
// Turns an answer into one of 2,000 fates, including which way the fate turns,
// and into the next question the cave asks. What the answer means is worked
// out by a small sentence model on the game server, which says how close the
// answer came to each family of fate; the choice between them is made here.
//
// If the server cannot read the answer, or takes too long, the keyword matcher
// below takes over and the game carries on. Nothing here touches the network.

import {
  FAMILIES,
  TIERS,
  familyById,
  effectsFor,
  poleByKey,
  durationWord,
} from './effects.js';
import { LEANINGS } from './balance.js';
import {
  readAnswer,
  tierForReading,
  durationForReading,
  targetBiasForReading,
} from './reading.js';
import { narrate, quoteAnswer } from './voice.js';

function familyText(f) {
  const poles = f.poles.map((p) => `${p.label}: ${p.keywords}`).join('. ');
  return `${f.name}. ${f.tags}. ${poles}. The cave answers a choice about ${f.name.toLowerCase()}.`;
}

function poleText(p) {
  return `${p.label}. ${p.keywords}.`;
}

/**
 * Every meaning the server compares an answer with, as [key, text]. Families
 * are keyed by id and poles by "family:pole". scripts/model-texts.mjs writes
 * these out for the server.
 */
export function meaningTexts() {
  return FAMILIES.flatMap((f) => [
    [f.id, familyText(f)],
    ...f.poles.map((p) => [`${f.id}:${p.id}`, poleText(p)]),
  ]);
}

// People write "can't" and the catalogue says "cannot".
function plainWords(text) {
  return ` ${String(text || '').toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\bcan't\b/g, 'cannot')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/n't\b/g, ' not')
    .replace(/'d\b/g, ' would')
    .replace(/'ll\b/g, ' will')
    .replace(/'m\b/g, ' am')
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;
}

function scoreKeywords(text, keywords) {
  const words = plainWords(text);
  let score = 0;
  for (const raw of String(keywords || '').split(',')) {
    const tag = raw.trim().toLowerCase();
    // From the start of a word, so "ore" is not found inside "before".
    if (tag && words.includes(` ${tag}`)) score += 1 + tag.length / 12;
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

// How much less a fate appeals just after it has been told. The same kind of
// answer twice running should not get the same cave twice running.
function staleness(recent) {
  const tired = new Map();
  recent.slice(-10).reverse().forEach((id, ago) => {
    tired.set(id, Math.max(tired.get(id) ?? 0, 0.16 * (1 - ago / 10)));
  });
  return tired;
}

function bestFamilyByMeaning(closeness, text, recent = []) {
  let best = null;
  let bestScore = -Infinity;
  const keywords = keywordScores(text);
  const tired = staleness(recent);
  for (const f of FAMILIES) {
    const semantic = closeness[f.id];
    if (!Number.isFinite(semantic)) continue;
    const prior = Math.min(0.12, (keywords.get(f.id) || 0) * 0.02);
    // Some families sit near everything anybody says. LEANINGS is how near, on
    // average, so that they have to earn it like the rest.
    const score = semantic - (LEANINGS[f.id] ?? 0) * 0.75 + prior - (tired.get(f.id) ?? 0);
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

function bestPoleByMeaning(family, closeness, text) {
  let best = null;
  let bestScore = -Infinity;
  for (const p of family.poles) {
    const semantic = closeness[`${family.id}:${p.id}`];
    if (!Number.isFinite(semantic)) continue;
    const prior = Math.min(0.15, scoreKeywords(text, p.keywords) * 0.03);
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

function chooseQuestion(family, pole, answer, reading, chronicleLength = 0) {
  // One time in three the cave follows the fate's thread and asks about where
  // it leads instead of where it has just been.
  const thread = familyById(String(pole?.then ?? '').split(':')[0]);
  const follow = thread && hashString(`${answer}|thread|${chronicleLength}`) % 3 === 0;
  const list = (follow ? thread : family).questions || [];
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
  const tail = effect.duration === 30
    ? 'It fades within half a minute.'
    : 'It holds for a full minute.';
  return `${quote(answer, 72, who)} ${effect.note} ${tier.clause} ${tail}`;
}

/**
 * Weave one fate. Pure data out. `read` asks the server what a text means and
 * resolves to { families, poles }, or to null when it cannot say.
 */
export async function weaveFate({
  answer,
  question = '',
  actor = {},
  party = [],
  chronicle = [],
  others = [],
  seed = 'solo',
  read = async () => null,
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

  const recent = (chronicle || []).map((entry) => entry?.family).filter(Boolean);
  const meaning = await read(text);
  if (meaning && Object.keys(meaning.families ?? {}).length) {
    family = bestFamilyByMeaning(meaning.families, text, recent);
    pole = bestPoleByMeaning(family, meaning.poles ?? {}, text);
    source = 'model';
    semanticScore = Number((meaning.families[family.id] ?? 0).toFixed(3));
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
  const next = chooseQuestion(family, pole, answer, reading, chronicle.length);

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
  } else {
    // A few of the others cost or give back a little as well.
    const chosen = poleByKey(`${family.id}:${effect.pole}`);
    hpDelta = chosen?.hp?.(effect.intensity) ?? 0;
    oreMultiplier = chosen?.ore?.(effect.intensity) ?? 1;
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
  hashString,
  keywordScores,
  scoreKeywords,
  bestFamilyByKeywords,
  bestFamilyByMeaning,
  bestPoleByKeywords,
  bestPoleByMeaning,
  pickEffect,
  chooseTarget,
  chooseQuestion,
  buildNarrative,
};

export { familyById };
