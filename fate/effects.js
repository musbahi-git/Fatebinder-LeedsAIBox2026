// The fate catalogue.
//
// A hundred families of consequence, each with two poles, five intensities and
// two durations. 100 x 2 x 5 x 2 = 2,000 distinct ways an answer can change
// what happens to a player in the cave.
//
// Every pole also has a thread: the fate it can turn into when it lifts. So
// the catalogue is a web rather than a list, and a strong answer keeps pulling
// on it after the first consequence is over.
//
// Everything here is data: no network, no dependencies, and no random numbers.
// The weaver picks one of these deliberately; the catalogue only describes
// what each choice means.

import { TIERS, DURATIONS, withEffects } from './families/build.js';
import { FIRST } from './families/first.js';
import { MORE_FAMILIES } from './families/index.js';

export { TIERS, DURATIONS };

// Each family: id, name, tags for semantic matching, two poles, a value
// function turning (pole, intensity) into the number the game reads, and two
// follow-up questions the weaver can ask next.
function family(def) {
  return withEffects({
    ...def,
    poles: def.poles.map((pole) => ({ ...pole, ...FIRST[`${def.id}:${pole.id}`] })),
  });
}

const FIRST_FAMILIES = [
  family({
    id: 'stride',
    name: 'Stride',
    tags: 'speed, movement, walking, running, hurrying, pace, legs, swift, slow, haste',
    poles: [
      {
        id: 'swift',
        label: 'Swift Stride',
        keywords: 'hurry, quick, rush, speed, run, escape, fast',
        note: 'Your stride lengthens, and the tunnel slides past faster than you can read it.',
      },
      {
        id: 'leaden',
        label: 'Leaden Stride',
        keywords: 'tired, heavy, slow, drag, burden, exhausted, guilt, trudge',
        note: 'Something drags at your boots, and every step costs more than it should.',
      },
    ],
    value: (pole, t) => (pole === 'swift' ? 1 + 0.6 * t : 1 - 0.5 * t),
    questions: [
      {
        q: 'You moved quickly past someone who called for help. Does speed excuse you?',
        choices: ['Nothing excuses it', 'It has to', 'I will go back'],
      },
      {
        q: 'If you could run in any direction down here, where would you go?',
        choices: ['Towards the voice', 'Towards the ore', 'Nowhere'],
      },
    ],
  }),
  family({
    id: 'spring',
    name: 'Spring',
    tags: 'jumping, leaping, climbing, rising, height, lift, escape, upward, vault',
    poles: [
      {
        id: 'buoyant',
        label: 'Buoyant Step',
        keywords: 'jump, rise, climb, lift, leap, hope, upward',
        note: 'The ground pushes back harder than it should, and the ceiling comes closer.',
      },
      {
        id: 'rooted',
        label: 'Rooted Step',
        keywords: 'fall, heavy, stuck, grounded, sink, cannot jump, gravity',
        note: 'The rock holds on to your heels, and leaving the floor feels like asking permission.',
      },
    ],
    value: (pole, t) => (pole === 'buoyant' ? 1 + 0.7 * t : 1 - 0.7 * t),
    questions: [
      {
        q: 'You rose above the problem instead of through it. Who was left below?',
        choices: ['Someone I knew', 'No one', 'I did not look'],
      },
      {
        q: 'What would you climb for, if the rock let you?',
        choices: ['A way out', 'A better view', 'To be alone'],
      },
    ],
  }),
  family({
    id: 'weight',
    name: 'Weight',
    tags: 'gravity, falling, heaviness, burden, sinking, pressure, pull, stone',
    poles: [
      {
        id: 'heavy',
        label: 'Heavy Air',
        keywords: 'crushing, heavy, pressure, sinking, burden, tired, weigh',
        note: 'The air thickens, and the floor keeps asking more of you than you have.',
      },
      {
        id: 'light',
        label: 'Light Air',
        keywords: 'light, float, weightless, free, easy, drift',
        note: 'Gravity loosens its grip, and your feet barely agree to stay down.',
      },
    ],
    value: (pole, t) => (pole === 'heavy' ? 1 + 1.3 * t : Math.max(0.2, 1 - 0.8 * t)),
    questions: [
      {
        q: 'The dark is heavier when you carry something worth having. What are you carrying?',
        choices: ['Guilt', 'Ore', 'Nothing yet'],
      },
      {
        q: 'Would you set it down if no one was watching?',
        choices: ['Yes', 'No', 'I already have'],
      },
    ],
  }),
  family({
    id: 'reach',
    name: 'Reach',
    tags: 'mining, digging, hands, touch, reach, distance, grasping, carving, tools',
    poles: [
      {
        id: 'far',
        label: 'Long Reach',
        keywords: 'reach, distant, far, stretch, grab, further, mine',
        note: 'The rock comes apart a little further from your hands than it should.',
      },
      {
        id: 'short',
        label: 'Short Reach',
        keywords: 'close, short, cramped, near, stubby, cannot reach',
        note: 'Your arms feel shorter, and the seam stays just beyond the pick.',
      },
    ],
    value: (pole, t) => (pole === 'far' ? 1 + 1.0 * t : Math.max(0.15, 1 - 0.85 * t)),
    questions: [
      {
        q: 'You can touch more than you should down here. What do you reach for first?',
        choices: ['The trapped', 'The seam', 'The edge'],
      },
      {
        q: "If your reach shrank to arm's length, what would you miss most?",
        choices: ['The ore', 'The warmth', 'My own hands'],
      },
    ],
  }),
  family({
    id: 'lamp',
    name: 'Lamp',
    tags: 'light, lamp, darkness, vision, seeing, brightness, glow, blindness, shadow',
    poles: [
      {
        id: 'flare',
        label: 'Flaring Lamp',
        keywords: 'bright, light, see, lamp, glare, vision, shine',
        note: 'Your lamp burns whiter than it did, and the walls give up their detail.',
      },
      {
        id: 'guttering',
        label: 'Guttering Lamp',
        keywords: 'dark, dim, blind, shadow, lamp, fade, night',
        note: 'The lamp shrinks to a coal, and the dark moves in to fill the gap.',
      },
    ],
    value: (pole, t) => (pole === 'flare' ? 1 + 1.1 * t : Math.max(0.1, 1 - 0.9 * t)),
    questions: [
      {
        q: 'Your light falls on something that would rather stay hidden. Do you keep it lit?',
        choices: ['I keep it lit', 'I look away', 'I dim it'],
      },
      {
        q: 'Would you give your last light to someone else?',
        choices: ['Without hesitating', 'For a price', 'No'],
      },
    ],
  }),
  family({
    id: 'gloom',
    name: 'Gloom',
    tags: 'fog, mist, clarity, visibility, enclosed, claustrophobia, distance, haze',
    poles: [
      {
        id: 'closing',
        label: 'Closing Dark',
        keywords: 'fog, close, trapped, claustrophobic, small, dark, mist',
        note: 'The far wall dissolves, and the cave shrinks to what you can hold in your head.',
      },
      {
        id: 'opening',
        label: 'Opening Dark',
        keywords: 'open, space, vast, clear, horizon, wide, mist',
        note: 'The fog pulls back, and the cavern runs further than you thought it could.',
      },
    ],
    value: (pole, t) => (pole === 'closing' ? Math.max(0.3, 1 - 0.7 * t) : 1 + 1.0 * t),
    questions: [
      {
        q: 'The tunnel closes in when you think about it. What are you avoiding?',
        choices: ['The answer', 'The drop', 'Myself'],
      },
      {
        q: 'Do you walk towards the dark or away from it?',
        choices: ['Towards it', 'Away from it', 'I stand still'],
      },
    ],
  }),
  family({
    id: 'tremor',
    name: 'Tremor',
    tags: 'shaking, earthquake, fear, trembling, instability, nerves, adrenaline, panic',
    poles: [
      {
        id: 'lateral',
        label: 'Lateral Tremor',
        keywords: 'shake, quake, tremor, unstable, earthquake, side',
        note: 'The world starts to slide sideways, steady as a pulse and just as hard to argue with.',
      },
      {
        id: 'vertical',
        label: 'Vertical Tremor',
        keywords: 'bounce, jumpy, shaking, quake, up and down, unstable',
        note: 'Everything bounces on a rhythm you cannot see, and your knees answer it.',
      },
    ],
    value: (pole, t) => 2 + 11 * t,
    questions: [
      {
        q: 'The ground shook when you decided. Was that the cave, or you?',
        choices: ['The cave', 'Me', 'I do not know'],
      },
      {
        q: 'When everything trembles, what do you hold on to?',
        choices: ['The wall', 'The person', 'Nothing'],
      },
    ],
  }),
  family({
    id: 'sway',
    name: 'Sway',
    tags: 'dizziness, swaying, balance, tilting, vertigo, unsteady, rocking, nausea',
    poles: [
      {
        id: 'roll',
        label: 'Rolling Sway',
        keywords: 'dizzy, tilt, sway, vertigo, balance, lean',
        note: 'The horizon tips left and right, and your shoulders follow it without asking.',
      },
      {
        id: 'pitch',
        label: 'Pitching Sway',
        keywords: 'rocking, sea, nausea, sway, unsteady, wave',
        note: 'The floor rises and falls like water, and your stomach keeps the time.',
      },
    ],
    value: (pole, t) => 1 + 4.5 * t,
    questions: [
      {
        q: 'You are not walking straight. Is that the rock, or the choice you made?',
        choices: ['The choice', 'The rock', 'Both'],
      },
      {
        q: 'What keeps you steady down here?',
        choices: ['Purpose', 'Company', 'Fear'],
      },
    ],
  }),
  family({
    id: 'invert',
    name: 'Inversion',
    tags: 'backwards, inverted, confusion, wrong way, disorientation, upside down, control',
    poles: [
      {
        id: 'look',
        label: 'Inverted Sight',
        keywords: 'confused, backwards, disoriented, inverted, wrong, look',
        note: 'Your eyes and your hands stop agreeing about which way is which.',
      },
      {
        id: 'stride',
        label: 'Inverted Stride',
        keywords: 'controls, movement, backwards, wrong way, inverted, walk',
        note: 'Your legs take the opposite instruction, and the wall arrives where the tunnel was.',
      },
    ],
    value: () => 1,
    questions: [
      {
        q: 'Everything is backwards when you stop to think. Which way is out?',
        choices: ['Up', 'Down', 'The way I came'],
      },
      {
        q: 'If your instincts lied to you, what would you trust instead?',
        choices: ['The map', 'The voice', 'Nothing'],
      },
    ],
  }),
  family({
    id: 'blur',
    name: 'Blur',
    tags: 'blur, focus, vision, eyes, tired, tears, exhaustion, unclear, double vision',
    poles: [
      {
        id: 'soft',
        label: 'Soft Focus',
        keywords: 'blur, tired, tears, unfocused, soft, fuzzy',
        note: 'The edges of the world go soft, and detail becomes a rumour.',
      },
      {
        id: 'haze',
        label: 'Bright Haze',
        keywords: 'bright, glare, haze, smeared, light, washed out',
        note: 'Light smears across everything, and the cave looks like it is remembered rather than seen.',
      },
    ],
    value: (pole, t) => (pole === 'soft' ? 0.7 + 3.8 * t : 1.2 + 5.0 * t),
    questions: [
      {
        q: 'The edges of things are softening. What are you losing sight of?',
        choices: ['The danger', 'The point', 'Someone'],
      },
      {
        q: 'Would you rather see clearly and hate it, or see nothing at all?',
        choices: ['Clearly', 'Nothing', 'A little of both'],
      },
    ],
  }),
  family({
    id: 'fov',
    name: 'Perspective',
    tags: 'wide, narrow, tunnel vision, space, perspective, camera, claustrophobic, open',
    poles: [
      {
        id: 'widen',
        label: 'Widened Sight',
        keywords: 'wide, open, see more, space, panorama, stretch',
        note: 'The tunnel stretches at the edges, and you see more than the walls want you to.',
      },
      {
        id: 'narrow',
        label: 'Narrowed Sight',
        keywords: 'narrow, tunnel vision, closed, focus, cramped, squeeze',
        note: 'The world pinches towards the centre, and everything outside it stops existing.',
      },
    ],
    value: (pole, t) => (pole === 'widen' ? 1 + 0.35 * t : 1 - 0.35 * t),
    questions: [
      {
        q: 'The tunnel feels wider than it is. Are you seeing more, or imagining it?',
        choices: ['Seeing more', 'Imagining it', 'I cannot tell'],
      },
      {
        q: 'What do you want to see that you cannot?',
        choices: ['The surface', 'The truth', 'The end'],
      },
    ],
  }),
  family({
    id: 'sense',
    name: 'Instinct',
    tags: 'reflex, instinct, sensitivity, reaction, quick, slow, nerves, awareness',
    poles: [
      {
        id: 'keen',
        label: 'Keen Instinct',
        keywords: 'quick, reflex, sharp, fast, instinct, alert',
        note: 'Every movement answers before you have finished making it.',
      },
      {
        id: 'dull',
        label: 'Dulled Instinct',
        keywords: 'slow, dull, sluggish, heavy, delayed, numb',
        note: 'Your reactions arrive late, as though sent from somewhere further off.',
      },
    ],
    value: (pole, t) => (pole === 'keen' ? 1 + 0.7 * t : Math.max(0.2, 1 - 0.7 * t)),
    questions: [
      {
        q: 'You reacted before you understood. What did your body know that you did not?',
        choices: ['Danger', 'Hunger', 'A lie'],
      },
      {
        q: 'Would you rather be quick and wrong, or slow and certain?',
        choices: ['Quick', 'Slow', 'Neither'],
      },
    ],
  }),
  family({
    id: 'ember',
    name: 'Ember',
    tags: 'fire, heat, warm, burnt, red, orange, flame, scorch, comfort, warning',
    poles: [
      {
        id: 'crimson',
        label: 'Crimson Light',
        keywords: 'fire, burn, red, angry, heat, scorch, blood',
        note: 'A red cast settles over the rock, and everything looks recently burnt.',
      },
      {
        id: 'amber',
        label: 'Amber Light',
        keywords: 'warm, amber, fire, comfort, glow, orange',
        note: 'The cave fills with a low amber warmth, the colour of a fire someone else is tending.',
      },
    ],
    value: (pole, t) => 0.05 + 0.32 * t,
    questions: [
      {
        q: 'Everything looks burnt down here. What did you set alight to get this far?',
        choices: ['A promise', 'A bridge', 'Nothing'],
      },
      {
        q: 'Is the warmth you feel comfort, or warning?',
        choices: ['Comfort', 'Warning', 'Both'],
      },
    ],
  }),
  family({
    id: 'brine',
    name: 'Brine',
    tags: 'water, cold, wet, salt, blue, drowning, thirst, depth, flood',
    poles: [
      {
        id: 'cyan',
        label: 'Cyan Wash',
        keywords: 'water, cold, blue, drown, wet, sea, thirst',
        note: 'A cold blue bleeds through the tunnel, and the air tastes of deep water.',
      },
      {
        id: 'indigo',
        label: 'Indigo Wash',
        keywords: 'deep, dark blue, cold, depth, night, drown',
        note: 'The dark turns a bruised indigo, and every shadow looks like it has depth.',
      },
    ],
    value: (pole, t) => 0.05 + 0.32 * t,
    questions: [
      {
        q: 'The air tastes of salt and old water. What are you thirsty for?',
        choices: ['Forgiveness', 'Ore', 'Home'],
      },
      {
        q: 'Would you drink from a pool you could not see the bottom of?',
        choices: ['Yes', 'No', 'Only if I had to'],
      },
    ],
  }),
  family({
    id: 'moss',
    name: 'Moss',
    tags: 'green, growth, life, nature, rot, overgrown, living, decay, plants',
    poles: [
      {
        id: 'jade',
        label: 'Jade Bloom',
        keywords: 'green, life, grow, moss, nature, soft, alive',
        note: 'A green bloom creeps into your sight, soft as mould on a wet wall.',
      },
      {
        id: 'acid',
        label: 'Acid Bloom',
        keywords: 'green, acid, poison, sharp, unnatural, sick',
        note: 'The tunnel glows a sharp yellow-green, the colour of something that grew where it should not.',
      },
    ],
    value: (pole, t) => 0.05 + 0.32 * t,
    questions: [
      {
        q: 'Something green grows where nothing should. Do you leave it be?',
        choices: ['I leave it', 'I take it', 'I crush it'],
      },
      {
        q: 'What have you let grow that you should have cut back?',
        choices: ['A hope', 'A grudge', 'Nothing'],
      },
    ],
  }),
  family({
    id: 'violet',
    name: 'Violet',
    tags: 'purple, strange, unnatural, magic, eerie, colour, otherworldly, glow',
    poles: [
      {
        id: 'violet',
        label: 'Violet Cast',
        keywords: 'purple, strange, magic, eerie, glow, otherworldly',
        note: 'The rock takes on a violet sheen, and the cave feels borrowed from somewhere else.',
      },
      {
        id: 'magenta',
        label: 'Magenta Cast',
        keywords: 'pink, unnatural, bright, strange, magic, vivid',
        note: 'A hard magenta light gets into everything, and the walls stop looking like stone.',
      },
    ],
    value: (pole, t) => 0.05 + 0.32 * t,
    questions: [
      {
        q: 'The rock glows a colour that does not belong. Do you trust your eyes?',
        choices: ['Yes', 'No', 'I close them'],
      },
      {
        q: 'What would you believe if the cave told you it was kind?',
        choices: ['Nothing', 'Everything', 'Only once'],
      },
    ],
  }),
  family({
    id: 'vignette',
    name: 'Edge',
    tags: 'dark edges, tunnel vision, closing in, suffocating, focus, narrowing, fear',
    poles: [
      {
        id: 'closing',
        label: 'Closing Edges',
        keywords: 'dark edges, narrow, fear, closing, tunnel, suffocate',
        note: 'The corners of your vision darken, and the world narrows to a lit circle.',
      },
      {
        id: 'tunnel',
        label: 'Tunnel Sight',
        keywords: 'tunnel vision, black, focus, narrow, panic, keyhole',
        note: 'Everything outside the centre goes black, and the tunnel becomes a keyhole.',
      },
    ],
    value: (pole, t) => 0.15 + (pole === 'tunnel' ? 0.75 : 0.6) * t,
    questions: [
      {
        q: 'The edges of your vision are going dark. What are you afraid to lose first?',
        choices: ['Sight', 'Memory', 'The others'],
      },
      {
        q: 'Would you rather fade quietly or go out loudly?',
        choices: ['Quietly', 'Loudly', 'I would not choose'],
      },
    ],
  }),
  family({
    id: 'pulse',
    name: 'Pulse',
    tags: 'heartbeat, pulse, rhythm, breathing, alive, fear, blood, timing',
    poles: [
      {
        id: 'heartbeat',
        label: 'Slow Heartbeat',
        keywords: 'heart, slow, calm, pulse, alive, beat',
        note: 'A slow pulse runs under the cave, and your own heart keeps time with it.',
      },
      {
        id: 'flicker',
        label: 'Flickering Pulse',
        keywords: 'fast, flicker, panic, light, heartbeat, stutter',
        note: 'The light stutters on a fast rhythm, bright and dark and bright again.',
      },
    ],
    value: (pole, t) => 0.04 + 0.26 * t,
    questions: [
      {
        q: 'Something down here has a heartbeat. Is it yours?',
        choices: ['Mine', "The cave's", "Someone else's"],
      },
      {
        q: 'What makes your pulse quicken when you are alone?',
        choices: ['The dark', 'The quiet', 'Being watched'],
      },
    ],
  }),
  family({
    id: 'static',
    name: 'Static',
    tags: 'noise, static, hiss, interference, grain, signal, hearing, ringing',
    poles: [
      {
        id: 'grain',
        label: 'Grain',
        keywords: 'noise, static, grain, signal, hiss, interference',
        note: 'A fine grain sits over everything, like the world has been copied too many times.',
      },
      {
        id: 'snow',
        label: 'Snow',
        keywords: 'white noise, snow, static, blur, hiss, television',
        note: 'White noise washes through your sight, soft and constant and hard to blink away.',
      },
    ],
    value: (pole, t) => 0.03 + 0.2 * t,
    questions: [
      {
        q: 'There is a hiss under everything. What is it drowning out?',
        choices: ['A warning', 'A name', 'Nothing'],
      },
      {
        q: 'Would you rather hear a lie clearly or the truth badly?',
        choices: ['The lie', 'The truth', 'Neither'],
      },
    ],
  }),
  family({
    id: 'mirror',
    name: 'Mirror',
    tags: 'reflection, mirror, flipped, wrong, identity, self, reversed, strange',
    poles: [
      {
        id: 'flip',
        label: 'Flipped World',
        keywords: 'mirror, left right, flipped, reversed, reflection, opposite',
        note: 'The cave turns over, left for right, and your hands keep reaching the wrong way.',
      },
      {
        id: 'roll',
        label: 'Rolled World',
        keywords: 'upside down, rolled, turned, disoriented, flip, spin',
        note: 'Everything turns upside down and stays there, patient as a held breath.',
      },
    ],
    value: () => 1,
    questions: [
      {
        q: 'You catch your reflection in the stone. Does it look like someone who chose well?',
        choices: ['Yes', 'No', 'It looks tired'],
      },
      {
        q: 'If you met yourself coming the other way, what would you say?',
        choices: ['Turn back', 'Keep going', 'Nothing'],
      },
    ],
  }),
  family({
    id: 'whisper',
    name: 'Whisper',
    tags: 'voices, whispering, hearing things, pleading, mockery, ghosts, guilt, comfort',
    poles: [
      {
        id: 'plead',
        label: 'Pleading Voices',
        keywords: 'voices, beg, plead, help, ghosts, mercy, crying',
        note: 'Voices gather at the edge of hearing, asking for things you cannot give.',
      },
      {
        id: 'mock',
        label: 'Mocking Voices',
        keywords: 'laugh, mock, cruel, voices, taunt, joke',
        note: 'Something in the rock laughs quietly, and it knows exactly which joke you are.',
      },
    ],
    value: (pole, t) => 0.2 + 0.8 * t,
    questions: [
      {
        q: 'The voices know your name. What do you want them to say?',
        choices: ['That I tried', 'That I am sorry', 'Nothing at all'],
      },
      {
        q: 'When someone begs down here, do you answer?',
        choices: ['Always', 'If I can', 'Never'],
      },
    ],
  }),
  family({
    id: 'glitch',
    name: 'Fracture',
    tags: 'glitch, broken, wrong, stutter, tear, reality, unstable, flicker',
    poles: [
      {
        id: 'stutter',
        label: 'Stuttering World',
        keywords: 'glitch, repeat, stutter, broken, freeze, skip',
        note: 'The cave stutters, repeating a half-second of itself until it gets it right.',
      },
      {
        id: 'tear',
        label: 'Torn World',
        keywords: 'tear, rip, broken, hole, split, fracture',
        note: 'Thin seams tear across your sight, showing nothing at all behind them.',
      },
    ],
    value: (pole, t) => 0.2 + 0.8 * t,
    questions: [
      {
        q: 'The world skipped, and you were somewhere else for a moment. Where did you go?',
        choices: ['Somewhere warmer', 'Somewhere worse', 'Nowhere'],
      },
      {
        q: 'If a moment of your life went missing, which would you give up?',
        choices: ['A happy one', 'A painful one', 'None'],
      },
    ],
  }),
  family({
    id: 'vitality',
    name: 'Vitality',
    tags: 'health, healing, wound, hurt, body, blood, saving a life, rescue someone, save the child, medicine, pain, mercy',
    poles: [
      {
        id: 'mend',
        label: 'Mending',
        keywords: 'heal, healing, mend, medicine, mercy, save, help, kindness',
        note: 'Something in your chest settles back into place, and the ache goes quiet.',
      },
      {
        id: 'wound',
        label: 'Wounding',
        keywords: 'hurt, wound, harm, bleed, pain, cruelty, abandon, injure',
        note: 'A pain opens somewhere you cannot reach, and it does not close.',
      },
    ],
    value: (pole, t) => Math.round(34 * t - 3),
    questions: [
      {
        q: 'Someone else paid for your choice. Do you heal them or yourself?',
        choices: ['Them', 'Myself', 'Both, if I can'],
      },
      {
        q: 'What is a wound worth if it teaches you something?',
        choices: ['Everything', 'Nothing', 'It is still a wound'],
      },
    ],
  }),
  family({
    id: 'fortune',
    name: 'Fortune',
    tags: 'ore, wealth, greed, gold, taking, stealing, sharing, payment, cost, reward',
    poles: [
      {
        id: 'gift',
        label: 'Gift of Ore',
        keywords: 'give, gift, share, reward, generous, ore, gold',
        note: 'Loose ore works its way out of the wall and into your hands, as if it had been waiting.',
      },
      {
        id: 'toll',
        label: 'Toll of Ore',
        keywords: 'take, steal, cost, toll, loss, greed, ore, gold',
        note: 'The cave takes its payment from your pack, and does not say what it is for.',
      },
    ],
    value: (pole, t) => Math.round(1 + 9 * t),
    questions: [
      {
        q: 'The seam is rich and someone else found it first. What do you do?',
        choices: ['Share it', 'Take it', 'Leave it'],
      },
      {
        q: 'How much ore is enough to justify the trip down here?',
        choices: ['None of it', 'Enough to live', 'All of it'],
      },
    ],
  }),
  family({
    id: 'lucid',
    name: 'Clarity',
    tags: 'clarity, sharp, clear, detail, contrast, colour, vivid, awake, real',
    poles: [
      {
        id: 'contrast',
        label: 'Hard Clarity',
        keywords: 'sharp, clear, contrast, real, detail, hard',
        note: 'Every edge hardens, and the cave becomes more real than you would like.',
      },
      {
        id: 'saturate',
        label: 'Rich Clarity',
        keywords: 'colour, vivid, rich, bright, alive, saturated',
        note: 'Colour floods back into the rock, and the tunnel looks worth being in.',
      },
    ],
    value: (pole, t) => 1 + 0.9 * t,
    questions: [
      {
        q: 'Everything is sharper than you want it to be. What do you wish you had not seen?',
        choices: ['The body', 'The betrayal', 'My own hands'],
      },
      {
        q: 'Would you trade clarity for peace?',
        choices: ['Yes', 'No', 'I already have'],
      },
    ],
  }),
];

export const FAMILIES = [...FIRST_FAMILIES, ...MORE_FAMILIES];

export const EFFECTS = FAMILIES.flatMap((f) => f.effects);

const FAMILY_INDEX = new Map(FAMILIES.map((f) => [f.id, f]));
const EFFECT_INDEX = new Map(EFFECTS.map((e) => [e.id, e]));
const POLE_INDEX = new Map(FAMILIES.flatMap((f) => f.poles.map((p) => [`${f.id}:${p.id}`, p])));

export function familyById(id) {
  return FAMILY_INDEX.get(id) ?? null;
}

export function effectById(id) {
  return EFFECT_INDEX.get(id) ?? null;
}

export function effectsFor(familyId) {
  return FAMILY_INDEX.get(familyId)?.effects ?? [];
}

/** A pole by "family:pole", with its words, its thread and what it does. */
export function poleByKey(key) {
  return POLE_INDEX.get(key) ?? null;
}

/**
 * What a fate turns into once it lifts, or null when it simply ends. Only an
 * answer with some force behind it pulls the thread, and each turn is weaker
 * and shorter than the one before.
 */
export function threadFrom({ family, pole, tier, turn = 0 } = {}) {
  const level = Number(tier) || 0;
  if (level < 3 || turn >= (level >= 5 ? 2 : 1)) return null;
  const key = POLE_INDEX.get(`${family}:${pole}`)?.then;
  if (!key) return null;
  const [nextFamily, nextPole] = key.split(':');
  const next = Math.max(1, level - 1 - turn);
  return { family: nextFamily, pole: nextPole, tier: next, duration: turn ? 14 : 20 };
}

export function tierByNumber(n) {
  return TIERS[Math.max(0, Math.min(TIERS.length - 1, n - 1))];
}

export function durationWord(seconds) {
  return DURATIONS.find((d) => d.seconds === seconds)?.word ?? 'brief';
}

export const EFFECT_COUNT = EFFECTS.length;
