// The cave's voice.
//
// Every fate is spoken, not printed. This module builds that speech out of
// parts: how the cave opens, how it repeats what you said, what it does to
// you, how long it lasts, and how it lets you go. The parts are chosen from a
// seeded hash of the answer and the moment, so two answers never get the same
// telling, and the same answer in the same place always does.
//
// There is also the other voice: when a fate lands on you because of what
// somebody else said, the cave can tell you their words and what those words
// cost you. That telling is built from the real numbers the game is about to
// apply, so it cannot promise a wound the game does not open.

import { durationWord, poleByKey, threadFrom } from './effects.js';

const HASH_OFFSET = 2166136261;

function hashString(input) {
  let h = HASH_OFFSET;
  const s = String(input ?? '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick(list, seed, salt) {
  if (!list.length) return '';
  return list[hashString(`${seed}|${salt}`) % list.length];
}

function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

function pct(delta) {
  return Math.round(Math.abs(delta) * 100);
}

function sentence(text) {
  const clean = String(text ?? '').trim();
  if (!clean) return '';
  return /[.!?]["']?$/.test(clean) ? clean : `${clean}.`;
}

/** Trim an answer down to something the cave can hold in one hand. */
export function quoteAnswer(answer, max = 120) {
  const clean = String(answer ?? '').replace(/\s+/g, ' ').trim().replace(/[.!?,;:]+$/, '');
  if (!clean) return '';
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const atSpace = cut.lastIndexOf(' ');
  return `${(atSpace > max * 0.6 ? cut.slice(0, atSpace) : cut).trimEnd()}…`;
}

/** A stable number in [0, 1) from any seed. */
export function witnessRoll(seed) {
  return hashString(`witness|${seed}`) / 4294967296;
}

/** Roughly three in five, decided the same way every time for the same fate. */
export function shouldTellSource(seed) {
  return witnessRoll(seed) < 0.6;
}

const OPENINGS = [
  { tone: 'plain', line: 'I heard that.' },
  { tone: 'plain', line: 'Words carry down here. Yours carried further than most.' },
  { tone: 'plain', line: 'You said it into my dark, so I keep it.' },
  { tone: 'plain', line: 'That is the first honest thing I have had in a while.' },
  { tone: 'plain', line: 'I have been listening. I am still listening.' },
  { tone: 'plain', line: 'Good. The rock was getting tired of silence.' },
  { tone: 'warm', line: 'I heard the care in that. It does not go unnoticed.' },
  { tone: 'warm', line: 'You gave something away in that answer. I felt the weight leave you.' },
  { tone: 'warm', line: 'There is still a person in you. I can hear them.' },
  { tone: 'warm', line: 'You could have said nothing. You chose to be kind instead.' },
  { tone: 'warm', line: 'That answer cost you. I will remember the price.' },
  { tone: 'warm', line: 'Softly said. It still reached the bottom.' },
  { tone: 'cold', line: 'There it is. The thing you would rather not have said.' },
  { tone: 'cold', line: 'You did not have to say that. You said it anyway.' },
  { tone: 'cold', line: 'I have your answer now, and it has teeth.' },
  { tone: 'cold', line: 'No need to dress it up. I heard what was underneath.' },
  { tone: 'cold', line: 'That was a door closing. I felt the draught.' },
  { tone: 'cold', line: 'You are not as careful as you think you are.' },
  { tone: 'any', line: 'This is what you brought me.' },
  { tone: 'any', line: 'I have it now.' },
  { tone: 'any', line: 'Let me answer that.' },
  { tone: 'any', line: 'The tunnel brought me your words.' },
  { tone: 'plain', line: 'So that is how you would do it.' },
  { tone: 'plain', line: 'I had a bet with myself. You have just settled it.' },
  { tone: 'plain', line: 'The last one said something close to that. Close, and not the same.' },
  { tone: 'plain', line: 'I have put that with the others.' },
  { tone: 'plain', line: 'You took your time. I have plenty.' },
  { tone: 'plain', line: 'That went down a long way before it stopped.' },
  { tone: 'warm', line: 'I had nearly forgotten that people talk like that.' },
  { tone: 'warm', line: 'Somebody brought you up properly. I wonder if they know where you are.' },
  { tone: 'warm', line: 'That was kindly meant. I can work with that.' },
  { tone: 'warm', line: 'You would be surprised how few of them say so.' },
  { tone: 'warm', line: 'Even the water stopped to listen.' },
  { tone: 'cold', line: 'You said that quite easily.' },
  { tone: 'cold', line: 'I did wonder when that one would come out.' },
  { tone: 'cold', line: 'The rock has gone quiet. It is not used to being outdone.' },
  { tone: 'cold', line: 'Say it again and watch the lamp.' },
  { tone: 'cold', line: 'I have had worse down here. Not often, and not for long.' },
  { tone: 'any', line: 'I can feel where that one went in.' },
  { tone: 'any', line: 'Very well.' },
  { tone: 'any', line: 'I was hoping somebody would say that.' },
  { tone: 'any', line: 'Everything you say down here goes somewhere.' },
];

const QUOTE_FRAMES = [
  (q) => `You said "${q}".`,
  (q) => `"${q}" — that is what came down to me.`,
  (q) => `The tunnel carried this: "${q}".`,
  (q) => `I have your words now: "${q}".`,
  (q) => `You gave me "${q}". I am not giving it back.`,
  (q) => `"${q}". I turned it over. It has edges.`,
  (q) => `That answer — "${q}" — will outlast you.`,
  (q) => `I wrote this where the dark keeps things: "${q}".`,
  (q) => `"${q}". Short enough to carry. Heavy enough to keep.`,
  (q) => `This is the part I kept: "${q}".`,
  (q) => `"${q}", you said, and the lamp moved.`,
  (q) => `Those were the words: "${q}".`,
  (q) => `"${q}". I have said it over to myself twice.`,
  (q) => `I pulled on one end of it and it was this: "${q}".`,
  (q) => `You put it plainly. "${q}".`,
  (q) => `"${q}". The walls have it by heart already.`,
  (q) => `What reached the bottom was "${q}".`,
  (q) => `"${q}". I would not have put it that way, but I am not you.`,
  (q) => `I am holding "${q}" up to what light there is.`,
  (q) => `"${q}". There is room in that for both of us.`,
];

const REPORT_OPENINGS = [
  'A voice came down the tunnel before any of you did.',
  'Someone spoke earlier. I kept it.',
  'I have been holding a sentence that was not yours.',
  'This one came from further up the tunnel.',
  'Another mouth gave me this.',
  'The tunnel was carrying this long before you arrived.',
  'I have mixed up my voices. This one was lying on top.',
  'You were talking, and I was still thinking about somebody else.',
  'Here is one I had put by.',
  'An older answer has come loose.',
];

const SPEAKER_FRAMES = [
  (name, q) => `${name} said "${q}".`,
  (name, q) => `The tunnel carried ${name}'s words: "${q}".`,
  (name, q) => `${name} gave me "${q}". I am not giving it back.`,
  (name, q) => `"${q}" — that was ${name}.`,
  (name, q) => `I have ${name}'s words now: "${q}".`,
  (name, q) => `This came from ${name}: "${q}".`,
  (name, q) => `"${q}". ${name} thought nobody was listening.`,
  (name, q) => `${name} left this lying about: "${q}".`,
  (name, q) => `Ask ${name} about "${q}".`,
];

const LEADS = [
  'So.',
  'Here is what I do with it.',
  'This is the price.',
  'I have decided.',
  'The cave moves.',
  'Then this.',
  'I answer in kind.',
  'Feel it.',
  'This is yours now.',
  'Do not say I did not warn you.',
  'Now watch.',
  'Hold out your hands.',
  'I have just the thing.',
  'It comes to this.',
  'One thing leads to another.',
  'Here it comes.',
  'You will know it when it arrives.',
  'I have turned it into something.',
  'This seemed fair to me.',
  'Mind your head.',
  'It only took a moment to arrange.',
  'I thought of this at once.',
];

const CLOSERS = [
  'Walk it off.',
  'Do not thank me.',
  'The cave remembers.',
  'Now go on.',
  'Keep moving.',
  'I will be here.',
  'Mind the drop.',
  'That is all.',
  'Breathe. Then walk.',
  'We are not finished.',
  'You may go on digging.',
  'Tell me if it hurts.',
  'I am interested to see what you do with it.',
  'Somebody had to have it.',
  'It suits you.',
  'The next one will be different.',
  'You did ask, in a way.',
  'I have all day. It is always the same day.',
  'Try not to touch the walls.',
  'Off you go.',
  'It was nothing personal. It was a little personal.',
  'I will think of another question.',
];

const DURATION_LINES = {
  30: ['It lasts half a minute.', 'Thirty seconds, no more.', 'It lifts soon enough.', 'A short spell. Use it.', 'Half a minute. You have waited longer for less.'],
  60: ['It lasts a minute.', 'It will not lift for a while.', 'It holds for a full minute.', 'Give it a minute.', 'A minute is longer than you think.'],
};

const TIER_WORDS = ['faintly', 'a little', 'plainly', 'hard', 'without mercy'];

/**
 * The mechanical half of a fate, in plain words. This is what makes the
 * telling honest: if the game slows your walk by a third, the cave says so.
 */
export function mechanicsFor(effect, { hpDelta = null, oreMultiplier = null } = {}) {
  if (!effect) return '';
  const t = clamp(Number(effect.tier) || 3, 1, 5);
  const word = TIER_WORDS[t - 1];
  const mag = Number(effect.magnitude) || 0;
  switch (effect.family) {
    case 'stride':
      return `Your walk is ${pct(mag - 1)}% ${mag >= 1 ? 'faster' : 'slower'}.`;
    case 'spring':
      return `Your jump is ${pct(mag - 1)}% ${mag >= 1 ? 'higher' : 'lower'}.`;
    case 'weight':
      return `The ground pulls ${pct(mag - 1)}% ${mag >= 1 ? 'harder' : 'less'}.`;
    case 'reach':
      return `Your reach is ${pct(mag - 1)}% ${mag >= 1 ? 'longer' : 'shorter'}.`;
    case 'lamp':
      return `Your lamp throws ${pct(mag - 1)}% ${mag >= 1 ? 'more' : 'less'} light.`;
    case 'gloom':
      return `The fog ${mag >= 1 ? 'pulls back' : 'closes in'} by ${pct(mag - 1)}%.`;
    case 'fov':
      return `Your sight is ${pct(mag - 1)}% ${mag >= 1 ? 'wider' : 'narrower'}.`;
    case 'sense':
      return `Your look turns ${pct(mag - 1)}% ${mag >= 1 ? 'faster' : 'slower'}.`;
    case 'tremor':
      return `The floor shakes ${word} enough to spoil a step.`;
    case 'sway':
      return effect.pole === 'roll'
        ? 'The horizon will not hold still.'
        : 'The floor rises and falls under you.';
    case 'invert':
      return effect.pole === 'look'
        ? 'Your look turns the wrong way.'
        : 'Your legs take the opposite instruction.';
    case 'blur':
      return effect.pole === 'soft' ? 'The edges go soft.' : 'Light smears across everything.';
    case 'ember':
    case 'brine':
    case 'moss':
    case 'violet':
      return 'The colour of the cave changes, and it does not change back while this holds.';
    case 'vignette':
      return 'The corners of your sight go dark.';
    case 'pulse':
      return 'A pulse runs under everything, and your body keeps time.';
    case 'static':
      return 'Grain crawls over your sight.';
    case 'mirror':
      return effect.pole === 'roll' ? 'The world turns upside down.' : 'The world turns left for right.';
    case 'whisper':
      return effect.pole === 'mock'
        ? 'Something in the rock laughs at you, quietly.'
        : 'Voices gather at the edge of hearing, asking.';
    case 'glitch':
      return 'The cave stutters and repeats itself.';
    case 'vitality': {
      const delta = hpDelta == null ? (effect.pole === 'mend' ? mag : -mag) : hpDelta;
      if (delta > 0) return `You get ${Math.round(delta)} health back.`;
      if (delta < 0) return `You lose ${Math.abs(Math.round(delta))} health.`;
      return 'Your body does not change.';
    }
    case 'fortune': {
      const mult = oreMultiplier == null ? (effect.pole === 'gift' ? 1 + mag / 100 : 1 - mag / 100) : oreMultiplier;
      if (mult > 1) return `You come away with ${pct(mult - 1)}% more ore.`;
      if (mult < 1) return `${pct(1 - mult)}% of your ore goes.`;
      return 'Your pack does not change.';
    }
    case 'lucid':
      return effect.pole === 'contrast' ? 'Every edge hardens.' : 'Colour floods back into the rock.';
    default: {
      const does = poleByKey(`${effect.family}:${effect.pole}`)?.does;
      return typeof does === 'function' ? does(clamp(mag, 0.1, 1)) : does ?? '';
    }
  }
}

/** What the fate becomes when it lifts, if the answer was strong enough. */
function threadLine(effect, seed) {
  const next = threadFrom(effect ?? {});
  const label = next && poleByKey(`${next.family}:${next.pole}`)?.label;
  if (!label) return '';
  return pick([
    `When it lifts, it turns into something else: ${label}.`,
    `There is a thread on it. The other end is ${label}.`,
    `After that comes ${label}.`,
    `It does not end there. It ends in ${label}.`,
    `Pull it and you get ${label} next.`,
  ], seed, 'thread');
}

function durationLine(effect) {
  const list = DURATION_LINES[effect?.duration] ?? DURATION_LINES[30];
  return list[hashString(`duration|${effect?.id}`) % list.length];
}

function overlaps(a, b) {
  const clean = (s) => String(s ?? '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  const left = clean(a);
  const right = clean(b);
  if (!left || !right) return false;
  return left.includes(right) || right.includes(left);
}

function consequenceBlock({ effect, hpDelta, oreMultiplier, seed }) {
  const note = sentence(effect?.note ?? '');
  const rawMechanics = mechanicsFor(effect, { hpDelta, oreMultiplier });
  const mechanics = overlaps(note, rawMechanics) ? '' : rawMechanics;
  const length = durationLine(effect);
  return {
    note,
    mechanics,
    length,
    tail: mechanics
      ? pick([`${mechanics} ${length}`.trim(), `${length} ${mechanics}`.trim()], seed, 'tail')
      : length,
  };
}

const BODILY = new Set(['vitality', 'fortune']);

function compose({ opening, quote, effect, hpDelta, oreMultiplier, seed }) {
  const block = consequenceBlock({ effect, hpDelta, oreMultiplier, seed });
  return [
    opening,
    quote,
    pick(LEADS, seed, 'lead'),
    block.note,
    // Health and ore have their own families, which say so in their own words.
    BODILY.has(effect?.family) ? '' : healthSentence({ hpDelta: hpDelta ?? 0 }),
    BODILY.has(effect?.family) ? '' : oreSentence(oreMultiplier),
    block.tail,
    threadLine(effect, seed),
    pick(CLOSERS, seed, 'close'),
  ].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Speak one fate to the player who answered.
 *
 * `avoid` is a list of recent tellings; the builder will reseed itself to keep
 * the same voice from saying the same thing twice.
 */
export function narrate({
  answer,
  speaker = null,
  effect,
  reading = null,
  hpDelta = null,
  oreMultiplier = null,
  seed = '',
  avoid = [],
  opening = '',
} = {}) {
  if (!effect) return '';
  const q = quoteAnswer(answer);
  const tone = reading?.register ?? 'any';
  const person = String(speaker ?? '').trim();
  const openings = person
    ? REPORT_OPENINGS.map((line) => ({ line }))
    : OPENINGS.filter((o) => o.tone === tone || o.tone === 'any');
  const base = `${seed}|${effect.id}|${q}|${reading?.force ?? ''}|${reading?.weight ?? ''}|${person}`;
  // The cave's own line for this answer, if the server sent one. It replaces the picked
  // opening, never the quoted answer or the consequence the server applied.
  const given = sentence(opening);
  let text = '';
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const s = `${base}|${attempt}`;
    const spoken = given || pick(openings, s, 'open').line || pick(OPENINGS, s, 'open').line;
    const quote = q
      ? (person
        ? pick(SPEAKER_FRAMES, s, 'quote')(person, q)
        : pick(QUOTE_FRAMES, s, 'quote')(q))
      : (person ? `${person} said nothing. That is an answer too.` : 'You said nothing. That is an answer too.');
    text = compose({ opening: spoken, quote, effect, hpDelta, oreMultiplier, seed: s });
    if (!avoid.includes(text)) break;
  }
  return text;
}

function healthSentence({ hpDelta = 0, healthAfter = null }) {
  if (!hpDelta) return '';
  if (hpDelta > 0) return `You get ${Math.round(hpDelta)} health back.`;
  const lost = Math.abs(Math.round(hpDelta));
  const parts = [`You lose ${lost} health.`];
  if (lost >= 24) parts.push('The wound opens and blood follows it.');
  else if (lost >= 14) parts.push('It hurts more than it should.');
  if (healthAfter != null) {
    if (healthAfter <= 0) parts.push('You are on the floor. The rock is close enough to taste.');
    else if (healthAfter <= 30) parts.push('You are on the floor, and the cave is very close.');
    else if (lost >= 18) parts.push('You stagger, and one knee finds the ground.');
  }
  return parts.join(' ');
}

function oreSentence(oreMultiplier) {
  if (oreMultiplier == null || oreMultiplier === 1) return '';
  if (oreMultiplier > 1) return `You come away with ${Math.round((oreMultiplier - 1) * 100)}% more ore.`;
  return `${Math.round((1 - oreMultiplier) * 100)}% of your ore slips out of your pack.`;
}

function witnessConsequence({ effect, hpDelta = 0, oreMultiplier = 1, healthAfter = null, seed }) {
  const note = sentence(effect?.note ?? '');
  const health = healthSentence({ hpDelta, healthAfter });
  const ore = oreSentence(oreMultiplier);
  const rawMechanics = mechanicsFor(effect, { hpDelta, oreMultiplier });
  const mechanics = BODILY.has(effect?.family) || overlaps(note, rawMechanics)
    ? ''
    : rawMechanics;
  const length = durationLine(effect);
  const order = hashString(`${seed}|order`) % 3;
  const body = [note, health, ore, mechanics].filter(Boolean);
  if (order === 1) body.reverse();
  if (order === 2 && body.length > 1) body.push(body.shift());
  return `${body.join(' ')} ${length} ${threadLine(effect, seed)}`.replace(/\s+/g, ' ').trim();
}

/**
 * Tell the target whose words did this to them, and what those words cost.
 *
 * Used roughly three times in five when the fate came from another player.
 * The health line is built from the same delta the server is applying, so the
 * telling and the wound agree.
 */
export function witnessNarration({
  sourceName = 'Another miner',
  sourceAnswer = '',
  effect,
  hpDelta = 0,
  oreMultiplier = 1,
  healthAfter = null,
  seed = '',
  opening = '',
} = {}) {
  if (!effect) return '';
  const q = quoteAnswer(sourceAnswer);
  const name = String(sourceName || 'Another miner').trim() || 'Another miner';
  const openers = q ? [
    `${name} said "${q}". I took it from there.`,
    `"${q}" — that was ${name}. The words came down to me, and I spent them on you.`,
    `${name} gave me this: "${q}". You get what I made of it.`,
    `Someone above you said "${q}". That was ${name}. I had been waiting to use it.`,
    `"${q}". ${name} said that, and the tunnel brought it straight to you.`,
    `This came down from ${name}: "${q}". It has your name on it now.`,
  ] : [
    `${name} said nothing. I made something of the silence anyway.`,
    `There were no words from ${name}. The quiet was enough.`,
  ];
  const lead = sentence(opening);
  const opener = [lead, pick(openers, seed, 'witness-open')].filter(Boolean).join(' ');
  const consequence = witnessConsequence({ effect, hpDelta, oreMultiplier, healthAfter, seed });
  const closer = pick([
    `That was ${name}'s doing.`,
    `Remember whose words those were.`,
    `Take it up with ${name}.`,
    `The debt is ${name}'s. The pain is yours.`,
    `I only carried it.`,
  ], seed, 'witness-close');
  return `${opener} ${consequence} ${closer}`.replace(/\s+/g, ' ').trim();
}

/**
 * The same consequence without the source. Used when the cave keeps the
 * speaker to itself.
 */
export function hiddenNarration({
  effect,
  hpDelta = 0,
  oreMultiplier = 1,
  healthAfter = null,
  seed = '',
  opening = '',
} = {}) {
  if (!effect) return '';
  const lead = sentence(opening);
  const opener = [lead, pick([
    'A word came down the tunnel. I will not tell you whose.',
    'Someone spoke above you. That is all you get.',
    'A sentence was spent on you. The mouth it came from stays mine.',
    'I heard a voice. You will not.',
    'The tunnel brought me something to use. I used it on you.',
  ], seed, 'hidden-open')].filter(Boolean).join(' ');
  const consequence = witnessConsequence({ effect, hpDelta, oreMultiplier, healthAfter, seed });
  const closer = pick([
    'Do not ask whose.',
    'The cave keeps its sources.',
    'Someone else is breathing easier.',
    'That is between me and them.',
  ], seed, 'hidden-close');
  return `${opener} ${consequence} ${closer}`.replace(/\s+/g, ' ').trim();
}

export const _internals = {
  hashString,
  pick,
  OPENINGS,
  REPORT_OPENINGS,
  QUOTE_FRAMES,
  SPEAKER_FRAMES,
  LEADS,
  CLOSERS,
  DURATION_LINES,
  durationWord,
};

const TURNS = [
  'It is not finished with you.',
  'That was only the start of it.',
  'It lifts, and something else comes in behind it.',
  'One thing leads to another down here.',
  'You pulled on it. This is what was on the other end.',
  'It has changed its mind about what it is.',
];

/** What the cave says when one fate lifts and the next one takes hold. */
export function turnNarration(effect) {
  const seed = `${effect.family}|${effect.pole}|${effect.tier}`;
  return [pick(TURNS, seed, 'turn'), sentence(effect.note), mechanicsFor(effect)].filter(Boolean).join(' ');
}
