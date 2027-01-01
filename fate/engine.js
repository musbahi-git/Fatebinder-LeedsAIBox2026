// Fatebinder — the local Fate Weaver.
//
// A small model that reads a player's answer and rewrites the game for
// somebody else. It runs entirely in process: no keys, no network, no
// dependencies, and the same inputs always produce the same fate.
//
// How it works, in order:
//   1. The answer is tokenised and scored across seven intent axes using the
//      lexicon in catalogue.js. Negation inside a two-token window flips a
//      contribution, so "I won't share" does not read as generosity.
//   2. The scored answer is compared against the intent profile of each of
//      the 24 archetypes by cosine similarity. The closest archetype wins,
//      with a small seeded jitter so repeat answers do not calcify.
//   3. Severity is read from how strongly the answer is expressed, which
//      selects one of five bands. 24 archetypes x 5 bands = 120 fates.
//   4. A target is chosen from the rest of the party according to what the
//      archetype wants: the weakest, the richest, or the strongest.
//   5. The fate is narrated, applied to the target as a mechanical payload,
//      and appended to the chronicle so the night reads as one story.

import { AXES, LEXICON, NEGATORS, SEVERITIES, ARCHETYPES } from './catalogue.js';

// ── seeded randomness ───────────────────────────────────────────────────────
// A small xorshift keeps fates reproducible from the same inputs, which makes
// the whole thing testable and stops a reconnect from rerolling the story.

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function makeRng(seedStr) {
  let s = hashString(seedStr) || 1;
  return function next() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// ── tokenising ──────────────────────────────────────────────────────────────

export function tokenise(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

// ── the model ───────────────────────────────────────────────────────────────
// Returns a vector over the seven axes plus an intensity reading and the
// tokens that actually drove the decision, so the choice can be explained.

export function scoreIntents(text) {
  const tokens = tokenise(text);
  const vec = Object.fromEntries(AXES.map((a) => [a, 0]));
  let intensity = 0;
  const drivers = [];

  const lookup = (key) => LEXICON[key];

  const apply = (weights, negated) => {
    let hit = false;
    for (const axis of AXES) {
      if (weights[axis]) {
        vec[axis] += weights[axis] * (negated ? -0.8 : 1);
        hit = true;
      }
    }
    if (weights.intensity) intensity += weights.intensity;
    return hit;
  };

  for (let i = 0; i < tokens.length; i++) {
    // Negation window: a negator in the two tokens before this one inverts it.
    let negated = false;
    for (let back = 1; back <= 2 && i - back >= 0; back++) {
      if (NEGATORS.has(tokens[i - back])) { negated = true; break; }
    }

    let weights = lookup(tokens[i]);
    let used = tokens[i];
    if (!weights && i + 1 < tokens.length) {
      const bigram = `${tokens[i]}_${tokens[i + 1]}`;
      if (lookup(bigram)) { weights = lookup(bigram); used = bigram; }
    }
    if (weights && apply(weights, negated)) drivers.push(negated ? `not ${used}` : used);
  }

  // Longer answers read as more considered; very short ones as offhand.
  intensity += Math.min(tokens.length, 40) / 40 - 0.35;

  return { vector: vec, intensity: clamp(intensity, -1, 1.6), tokens, drivers };
}

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (const axis of AXES) {
    const x = a[axis] ?? 0;
    const y = b[axis] ?? 0;
    dot += x * y; na += x * x; nb += y * y;
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

// ── fate table ──────────────────────────────────────────────────────────────
// Everything the engine can produce, derived once at load. 120 entries.

function round2(n) { return Math.round(n * 100) / 100; }

export const FATES = ARCHETYPES.flatMap((archetype) =>
  SEVERITIES.map((severity) => {
    const hpDelta = clamp(Math.round(archetype.hp * severity.scale), -45, 30);
    const oreMultiplier = clamp(round2(1 + (archetype.ore * severity.scale) / 100), 0.45, 1.8);
    return {
      id: `${archetype.id}.${severity.key}`,
      title: `${severity.word} ${archetype.title}`,
      archetype: archetype.id,
      severity: severity.key,
      scale: severity.scale,
      phrase: severity.phrase,
      phrases: severity.phrases,
      hpDelta,
      oreMultiplier,
      bias: archetype.bias,
      omen: archetype.omen,
      consequence: archetype.consequence,
      nextQuestions: archetype.next,
      profile: archetype.profile,
    };
  })
);

// ── selection ───────────────────────────────────────────────────────────────

function chooseFate(intents, rng) {
  let best = null;
  let bestScore = -Infinity;
  const scored = [];

  for (const archetype of ARCHETYPES) {
    const similarity = cosine(intents.vector, archetype.profile);
    // Jitter is deliberately small: it breaks ties and stops a stock phrase
    // from always summoning the same fate, without overriding the answer.
    const score = similarity + rng() * 0.22;
    scored.push({ archetype: archetype.id, similarity: round2(similarity), score: round2(score) });
    if (score > bestScore) { bestScore = score; best = archetype; }
  }

  // Severity from how strongly the answer was expressed. The thresholds sit
  // on the range real answers actually land in, so an ordinary sentence reads
  // as plain and only a forceful one reaches ruin.
  const i = intents.intensity;
  let band;
  if (i < -0.3) band = 0;
  else if (i < -0.13) band = 1;
  else if (i < 0.05) band = 2;
  else if (i < 0.6) band = 3;
  else band = 4;

  const severity = SEVERITIES[clamp(band, 0, SEVERITIES.length - 1)];
  const fate = FATES.find((f) => f.archetype === best.id && f.severity === severity.key);

  scored.sort((a, b) => b.score - a.score);
  return { fate, archetype: best, severity, scored: scored.slice(0, 3) };
}

// ── targeting ───────────────────────────────────────────────────────────────
// The point of the whole thing: the fate lands on somebody other than the
// player who answered. Which somebody depends on what the answer revealed.

function chooseTarget({ party, actor, bias }) {
  const others = (party ?? []).filter((p) => p && p.id && actor && p.id !== actor.id);
  if (others.length === 0) return { target: actor ?? null, alone: true };

  const byHealth = [...others].sort((a, b) => (a.health ?? 0) - (b.health ?? 0) || String(a.id).localeCompare(String(b.id)));
  const byOre = [...others].sort((a, b) => (b.ore ?? b.ore_count ?? 0) - (a.ore ?? a.ore_count ?? 0) || String(a.id).localeCompare(String(b.id)));

  let picked;
  if (bias === 'weakest') picked = byHealth[0];
  else if (bias === 'richest') picked = byOre[0];
  else if (bias === 'strongest') picked = byHealth[byHealth.length - 1];
  else picked = others[0];

  return { target: picked, alone: false };
}

// ── narration ───────────────────────────────────────────────────────────────
// Plain sentences, no theatrics. The answer is quoted because the fate is
// supposed to be a consequence of what was actually said.

function narrate({ fate, phrase, actor, target, answer, alone, chronicleLength }) {
  const actorName = actor?.name || 'The miner';
  const targetName = alone ? actorName : (target?.name || 'the other miner');
  const quoted = String(answer ?? '').trim().replace(/\s+/g, ' ');

  const omen = fate.omen.replaceAll('{target}', targetName);
  const consequence = fate.consequence.replaceAll('{target}', targetName);

  const opening = quoted
    ? `${actorName} said, "${quoted.length > 140 ? quoted.slice(0, 137) + '...' : quoted}"`
    : `${actorName} said nothing at all`;

  const binding = alone
    ? 'No one else is down here, so the thread loops back on itself.'
    : chronicleLength === 0
      ? `The Fatebinder takes that answer and ties it to ${targetName}, who never heard it.`
      : `The thread runs out again, this time to ${targetName}.`;

  const parting = alone
    ? `Whatever was meant for another hand finds its own.`
    : `Somewhere in the dark, ${targetName} does not know why the tunnel changed.`;

  const narrative = `${opening}. ${binding} ${omen} ${phrase} ${consequence} ${parting}`;
  // The note is the part the world sees, without the player's own words. The
  // chronicle summary is built from these so a recap reads as the cave's
  // story rather than a transcript of what everyone said.
  const note = `${fate.title} fell on ${targetName}. ${phrase} ${consequence}`;

  return { narrative, note };
}

// ── the chronicle ───────────────────────────────────────────────────────────
// A running account of the night. Each fate adds a chapter so the fates read
// as one story rather than a pile of unrelated events.

export function summariseChronicle(chronicle = []) {
  if (!chronicle.length) return 'Nothing has been woven yet.';
  return chronicle.map((entry) => `Chapter ${entry.chapter}. ${entry.note}`).join(' ');
}

// ── the public entry point ──────────────────────────────────────────────────

/**
 * Weave a fate from a player's answer and apply it to somebody else.
 *
 * @param {object} input
 * @param {string} input.answer       what the responding player said
 * @param {string} [input.question]   the prompt they were answering
 * @param {object} input.actor        { id, name } of the player who answered
 * @param {Array}  input.party        everyone in the room, including the actor
 * @param {Array}  [input.chronicle]  previous fate entries
 * @param {string} [input.seed]       makes the weave reproducible
 * @returns {object} the fate, its payload, who it lands on, and the new chronicle
 */
export function weaveFate(input = {}) {
  const { answer = '', question = '', actor = null, party = [], chronicle = [], seed = 'fatebinder' } = input;

  const rng = makeRng(`${seed}|${actor?.id ?? 'none'}|${question}|${answer}`);
  const intents = scoreIntents(answer);
  const { fate, archetype, severity, scored } = chooseFate(intents, rng);
  const { target, alone } = chooseTarget({ party, actor, bias: fate.bias });

  const phrase = fate.phrases[Math.floor(rng() * fate.phrases.length)];
  const { narrative, note } = narrate({ fate, phrase, actor, target, answer, alone, chronicleLength: chronicle.length });

  const line = alone
    ? `${fate.title}: ${actor?.name || 'the miner'} answered, and the cave answered back.`
    : `${fate.title}: ${actor?.name || 'the miner'} answered, and ${target?.name || 'another miner'} paid for it.`;

  const entry = {
    chapter: chronicle.length + 1,
    id: fate.id,
    title: fate.title,
    actor: actor?.name ?? null,
    target: target?.name ?? null,
    line,
    note,
    narrative,
  };

  // The payload. effect_amount is zero on purpose: the game server applies
  // both the named effect and the raw deltas, so carrying the number in one
  // channel keeps a single application.
  const effectType = fate.hpDelta > 0 ? 'hp_gain'
    : fate.hpDelta < 0 ? 'hp_loss'
      : fate.oreMultiplier > 1 ? 'ore_gain'
        : fate.oreMultiplier < 1 ? 'ore_loss' : 'world_event';

  return {
    fateId: fate.id,
    title: fate.title,
    narrative,
    // Legacy shape the current client already understands.
    effect_type: effectType,
    effect_amount: 0,
    effect_description: narrative,
    next_question: fate.nextQuestions[Math.floor(rng() * fate.nextQuestions.length)],
    suggested_choices: ['Answer honestly', 'Refuse'],
    // Structured payload for the server's FateEffect.
    effect: {
      hp_delta: fate.hpDelta,
      ore_multiplier: fate.oreMultiplier,
      world_note: narrative,
      effect_type: effectType,
      effect_amount: 0,
      suggested_choices: ['Answer honestly', 'Refuse'],
    },
    target: {
      id: target?.id ?? null,
      name: target?.name ?? null,
      alone,
    },
    // Why this fate: useful for debugging and for the UI to explain itself.
    reasoning: {
      intents: Object.fromEntries(AXES.map((a) => [a, round2(intents.vector[a] ?? 0)])),
      intensity: round2(intents.intensity),
      drivers: [...new Set(intents.drivers)].slice(0, 8),
      archetype: archetype.id,
      severity: severity.key,
      nearest: scored,
    },
    chronicle: [...chronicle, entry],
  };
}

// Every fate this build can produce. Used by the tests and the docs.
export function listFates() {
  return FATES.map((f) => ({
    id: f.id,
    title: f.title,
    archetype: f.archetype,
    severity: f.severity,
    hp_delta: f.hpDelta,
    ore_multiplier: f.oreMultiplier,
    bias: f.bias,
  }));
}

export { ARCHETYPES, SEVERITIES };
