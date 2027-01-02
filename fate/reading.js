// Reading an answer.
//
// The weaver needs more than a topic from a player's answer. It needs to know
// how the answer was said: whether it was blunt or hedged, warm or cruel,
// considered or thrown away, and who it was really about. This module turns a
// sentence into that reading without a model, a network call or a random
// number, so the same words always read the same way and the tests can hold it
// still.
//
// The numbers here are deliberately coarse. They shape a fate; they do not
// pretend to understand a person.

const WORD = /[a-z0-9']+/g;

const SETS = {
  warm: new Set([
    'help', 'save', 'heal', 'hold', 'carry', 'share', 'give', 'stay', 'comfort',
    'forgive', 'protect', 'shelter', 'listen', 'kind', 'mercy', 'together',
    'friend', 'trust', 'warm', 'gentle', 'soft', 'care', 'look after',
  ]),
  cold: new Set([
    'kill', 'leave', 'abandon', 'take', 'steal', 'hurt', 'break', 'burn',
    'crush', 'cut', 'bleed', 'wound', 'revenge', 'punish', 'hate', 'worthless',
    'alone', 'selfish', 'greed', 'mine', 'liar', 'lie', 'betray', 'use',
  ]),
  violent: new Set([
    'kill', 'attack', 'hit', 'strike', 'crush', 'break', 'burn', 'blast',
    'destroy', 'cut', 'stab', 'fight', 'war', 'hurt',
    'smash', 'tear', 'rip', 'shoot', 'murder',
  ]),
  acquisitive: new Set([
    'ore', 'gold', 'gem', 'gems', 'loot', 'profit', 'sell', 'keep', 'take',
    'claim', 'hoard', 'rich', 'pay', 'price', 'worth', 'mine', 'steal',
  ]),
  hedging: new Set([
    'maybe', 'perhaps', 'might', 'may', 'could', 'unsure', 'guess', 'suppose',
    'possibly', 'probably', 'try', 'hope', 'sort', 'kind', 'somewhat', 'fairly',
    'think', 'believe', 'wonder', 'not sure', 'dont know', 'do not know',
  ]),
  certain: new Set([
    'will', 'must', 'always', 'never', 'definitely', 'certainly', 'sure',
    'absolutely', 'without', 'refuse', 'wont', 'won\'t', 'no', 'yes', 'all',
    'everything', 'nothing', 'every', 'only',
  ]),
  intense: new Set([
    'very', 'really', 'always', 'all', 'everything', 'nothing', 'completely',
    'absolutely', 'utter', 'total', 'whole', 'entire', 'never', 'must', 'now',
  ]),
  tentative: new Set([
    'maybe', 'perhaps', 'might', 'could', 'possibly', 'guess', 'unsure',
    'whatever', 'somehow', 'somewhat', 'try', 'if',
  ]),
  self: new Set(['i', 'me', 'my', 'mine', 'myself', 'im', 'i\'m', 'i\'ll', 'ill']),
  other: new Set([
    'he', 'him', 'his', 'she', 'her', 'hers', 'they', 'them', 'their', 'you',
    'your', 'yours', 'himself', 'herself', 'themselves', 'whoever', 'someone',
  ]),
  collective: new Set(['we', 'us', 'our', 'ours', 'crew', 'team', 'together', 'everyone']),
  sensory: new Set([
    'dark', 'light', 'lamp', 'blood', 'stone', 'rock', 'water', 'fire', 'cold',
    'warm', 'bone', 'dust', 'sound', 'voice', 'echo', 'smell', 'taste', 'hand',
    'face', 'eye', 'eyes', 'skin', 'breath', 'heart', 'floor', 'wall',
  ]),
  motion: new Set([
    'run', 'walk', 'climb', 'fall', 'jump', 'crawl', 'turn', 'go', 'come',
    'move', 'stay', 'wait', 'follow', 'leave', 'reach', 'dig', 'swim',
  ]),
};

function normalise(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[’]/g, "'");
}

function wordsOf(text) {
  return normalise(text).match(WORD) ?? [];
}

function countIn(tokens, set) {
  let n = 0;
  for (const token of tokens) if (set.has(token)) n += 1;
  return n;
}

function ratio(count, total) {
  if (!total) return 0;
  return Math.max(0, Math.min(1, count / Math.max(3, total * 0.18)));
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

/**
 * Read one answer.
 *
 * Returns a plain object of coarse readings. Every field is a number in a
 * fixed range or a short label, so it can be asserted in tests and fed to a
 * deterministic weaver.
 */
export function readAnswer(text) {
  const raw = String(text ?? '');
  const normal = normalise(raw);
  const tokens = wordsOf(raw);
  const wordCount = tokens.length;
  const sentences = raw.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
  const sentenceCount = Math.max(1, sentences.length);
  const questions = (raw.match(/\?/g) ?? []).length;
  const exclamations = (raw.match(/!/g) ?? []).length;
  const ellipses = (raw.match(/\.\.\.|…/g) ?? []).length;
  const commas = (raw.match(/,/g) ?? []).length;
  const capsWords = (raw.match(/\b[A-Z]{3,}\b/g) ?? []).length;
  const longWord = tokens.filter((t) => t.length >= 8).length;
  const unique = new Set(tokens).size;
  const repetition = wordCount > 3 ? 1 - unique / wordCount : 0;

  const warmHits = countIn(tokens, SETS.warm);
  const coldHits = countIn(tokens, SETS.cold);
  const violentHits = countIn(tokens, SETS.violent);
  const greedyHits = countIn(tokens, SETS.acquisitive);
  const hedgeHits = countIn(tokens, SETS.hedging);
  const certainHits = countIn(tokens, SETS.certain);
  const intenseHits = countIn(tokens, SETS.intense);
  const tentativeHits = countIn(tokens, SETS.tentative);
  const selfHits = countIn(tokens, SETS.self);
  const otherHits = countIn(tokens, SETS.other);
  const collectiveHits = countIn(tokens, SETS.collective);
  const sensoryHits = countIn(tokens, SETS.sensory);
  const motionHits = countIn(tokens, SETS.motion);

  // Warmth is care against harm, not politeness. A polite threat is still cold.
  const warmth = clamp((warmHits - coldHits * 0.9) / Math.max(2, wordCount * 0.1), -1, 1);

  // Certainty is assertion against hedging, with questions pulling it down.
  const certainty = clamp(
    (certainHits * 0.8 - hedgeHits - questions * 0.7) / Math.max(2, wordCount * 0.14),
    -1,
    1,
  );

  // Force is how hard the answer lands, not how long it is. Short, flat
  // refusals are forceful; long, qualifying answers are not.
  // An ordinary sentence starts a little above nothing, so that hedging can
  // pull it down and meaning it can push it up.
  let force = 0.1;
  force += Math.min(0.14, Math.abs(warmth) * 0.14);
  force += Math.min(0.28, exclamations * 0.14);
  force += Math.min(0.22, capsWords * 0.11);
  force += Math.min(0.2, intenseHits * 0.06);
  force += Math.min(0.18, certainHits * 0.035);
  force += Math.min(0.16, violentHits * 0.05);
  force += ellipses > 0 ? 0.04 : 0;
  if (wordCount > 0 && wordCount <= 7 && questions === 0) force += 0.12;
  if (wordCount === 0) force = 0;
  force -= Math.min(0.28, hedgeHits * 0.07);
  force -= Math.min(0.14, tentativeHits * 0.035);
  force -= Math.min(0.1, questions * 0.05);
  force = clamp(force, 0, 1);

  // How considered the answer is: length, clause work, and abstraction. This
  // decides how long a fate holds, not how strong it is.
  const considered = clamp(
    Math.min(1, wordCount / 34) * 0.55
      + Math.min(1, sentenceCount / 4) * 0.15
      + Math.min(1, commas / 3) * 0.12
      + Math.min(1, longWord / 4) * 0.08
      + (/\b(if|then|because|so that|unless|instead|rather)\b/.test(normal) ? 0.1 : 0),
    0,
    1,
  );

  const lengthBand = wordCount === 0 ? 'silent'
    : wordCount <= 6 ? 'clipped'
      : wordCount <= 16 ? 'short'
        : wordCount <= 32 ? 'steady'
          : 'sprawling';

  const selfFocus = ratio(selfHits, wordCount);
  const otherFocus = ratio(otherHits, wordCount);
  const collectiveFocus = ratio(collectiveHits, wordCount);
  const stance = collectiveFocus > Math.max(selfFocus, otherFocus) ? 'shared'
    : otherFocus > selfFocus * 1.15 ? 'other'
      : 'self';

  const register = warmth > 0.18 ? 'warm'
    : coldHits > warmHits || violentHits > 0 ? 'cold'
      : 'plain';

  const nerve = certainty > 0.35 ? 'blunt'
    : certainty < -0.2 ? 'guarded'
      : 'measured';

  return {
    text: raw,
    wordCount,
    sentenceCount,
    questions,
    exclamations,
    ellipses,
    commas,
    capsWords,
    repetition: round2(repetition),
    warmth: round2(warmth),
    certainty: round2(certainty),
    force: round2(force),
    considered: round2(considered),
    selfFocus: round2(selfFocus),
    otherFocus: round2(otherFocus),
    collectiveFocus: round2(collectiveFocus),
    violence: round2(ratio(violentHits, wordCount)),
    acquisition: round2(ratio(greedyHits, wordCount)),
    sensory: round2(ratio(sensoryHits, wordCount)),
    motion: round2(ratio(motionHits, wordCount)),
    lengthBand,
    stance,
    register,
    nerve,
    // One number for how much weight the answer carries, used for how long a
    // fate holds on.
    weight: round2(clamp(considered * 0.62 + force * 0.38, 0, 1)),
    silent: wordCount === 0,
  };
}

/** Which tier of a fate an answer's force calls for. */
export function tierForReading(reading) {
  const force = clamp(Number(reading?.force) || 0, 0, 1);
  // Most people answer plainly, and a plain answer still has to be felt.
  if (force < 0.04) return 1;
  if (force < 0.095) return 2;
  if (force < 0.23) return 3;
  if (force < 0.36) return 4;
  return 5;
}

/** Which of the two durations an answer's weight calls for. */
export function durationForReading(reading) {
  return (Number(reading?.weight) || 0) >= 0.2 ? 60 : 30;
}

/** Who an answer's shape wants the consequence to land on. */
export function targetBiasForReading(reading) {
  if (!reading) return 'weakest';
  if ((reading.violence ?? 0) > 0.28) return 'strongest';
  if ((reading.acquisition ?? 0) > 0.3) return 'richest';
  if ((reading.warmth ?? 0) > 0.25) return 'weakest';
  if (reading.stance === 'other') return 'weakest';
  return 'weakest';
}

export const _internals = { SETS, wordsOf, normalise };
