// Weather and stone: what the cave itself does about an answer.

import { family, pct } from './build.js';

export const WEATHER = [
  family('frost', 'Frost', 'cold, winter, ice, freezing, numb, unfeeling, heartless, cold-hearted, frozen, chill', [
    {
      id: 'rime',
      label: 'Hard Rime',
      keywords: 'cold, freeze, ice, numb, heartless, winter, feel nothing',
      note: 'Frost climbs in from the edges of your sight, and the floor forgets how to hold a boot.',
      does: 'Ice underfoot. You slide where you used to stop.',
      say: 'Your breath hangs in front of you and does not leave.',
      then: 'footing:slick',
      fx: (k) => ({ mods: { grip: 1 - 0.85 * k, speed: 1 + 0.1 * k }, see: { frost: k }, rock: { frost: k }, air: { snow: 0.5 * k }, hear: { wind: 0.4 * k } }),
    },
    {
      id: 'thaw',
      label: 'Slow Thaw',
      keywords: 'thaw, melt, soften, warm up, forgive, let go of the cold, change my mind',
      note: 'The ice lets go all at once, and it comes down on you as water.',
      does: 'Meltwater runs down your sight and the walls sag.',
      say: 'Something that was frozen a long time is moving again.',
      then: 'flood:rising',
      fx: (k) => ({ mods: { grip: 1 - 0.4 * k, jump: 1 + 0.2 * k }, see: { drops: k }, rock: { sag: 0.7 * k }, air: { drips: k }, hear: { rain: 0.35 * k } }),
    },
  ], [
    ['You felt nothing when it happened. When did you go cold?', ['A long time ago', 'Just now', 'I am not cold']],
    ['There is one blanket and two of you. Who sleeps warm?', ['They do', 'I do', 'We share it']],
  ]),

  family('gale', 'Gale', 'wind, storm, force, pushing, blown away, resisting, fighting it, going with it, pressure from others', [
    {
      id: 'headwind',
      label: 'Headwind',
      keywords: 'resist, push against, fight it, against, stand firm, refuse, oppose',
      note: 'A wind comes up the tunnel from wherever you are looking, and it has an opinion about you.',
      does: (k) => `The wind takes up to ${pct(0.75 * k)}% of your walk when you face it. Backwards is easy.`,
      say: 'The wind drops for a second, to see if you will fall over.',
      then: 'gale:tailwind',
      fx: (k) => ({ push: { head: 4 * k }, see: { rush: 0.6 * k, haze: 0.5 * k }, air: { dust: k }, hear: { wind: k }, view: { shake: 0.12 * k } }),
    },
    {
      id: 'tailwind',
      label: 'Tailwind',
      keywords: 'go along with it, carried, follow, let it take me, easy way, give in',
      note: 'Something gets behind you and leans. Going on is easier than it has any right to be.',
      does: 'The wind carries you the way you face, whether you meant to go or not.',
      say: 'You have not taken a step of your own in a while.',
      then: 'stillness:restless',
      fx: (k) => ({ push: { tail: 3.4 * k }, see: { rush: 0.8 * k }, air: { dust: 0.8 * k }, hear: { wind: 0.8 * k }, view: { dolly: 0.05 * k } }),
    },
  ], [
    ['Everyone was pushing you the same way. Did you push back?', ['I pushed back', 'I went with them', 'I stood still']],
    ['What have you let carry you further than you meant to go?', ['Anger', 'Other people', 'Nothing carries me']],
  ]),

  family('grief', 'Grief', 'crying, tears, sorrow, grief, mourning, sadness, weeping, loss, missing someone, bereaved', [
    {
      id: 'weeping',
      label: 'Weeping Stone',
      keywords: 'cry, weep, tears, mourn, sorrow, sad, miss them, grieve',
      note: 'The roof starts to weep, and it does it with your eyes.',
      does: 'Rain falls inside the cave and runs down your sight.',
      say: 'It is only water. Nobody needs to know otherwise.',
      then: 'flood:rising',
      fx: (k) => ({ mods: { speed: 1 - 0.15 * k }, see: { drops: k, grey: 0.4 * k }, air: { rain: k }, hear: { rain: k }, light: { lamp: '#9fc4ff' } }),
    },
    {
      id: 'dryeyed',
      label: 'Dry Eyes',
      keywords: 'did not cry, no tears, hold it in, bottle up, feel nothing at the funeral, carry on, dry eyed',
      note: 'You would not weep, so the cave takes the water out of everything instead.',
      does: 'The colour dries out of the rock and dust hangs in your lamp.',
      say: 'There is a stone in your throat. It is not one of mine.',
      then: 'joy:drained',
      fx: (k) => ({ mods: { jump: 1 - 0.2 * k }, see: { grey: k, film: 0.3 * k }, air: { dust: k }, hear: { muffle: 0.35 * k } }),
    },
  ], [
    ['You have not wept for them yet. What are you waiting for?', ['To be alone', 'Permission', 'I have wept']],
    ['They are gone and you are still digging. Who is that for?', ['For them', 'For me', 'For nobody']],
  ]),

  family('flood', 'Flood', 'water rising, flood, drowning, swimming, sea, ocean, waves, overwhelmed, in over my head, sinking ship', [
    {
      id: 'rising',
      label: 'Rising Water',
      keywords: 'flood, rising, water, overwhelmed, too much, sink, bail out, swept',
      note: 'Black water finds the floor of the tunnel, then your boots, then your knees.',
      does: (k) => `You wade. Your walk is ${pct(0.4 * k)}% slower and your jump is softer.`,
      say: 'Something turned over under the surface. It was not small.',
      then: 'flood:drowned',
      fx: (k) => ({ mods: { speed: 1 - 0.4 * k, jump: 1 - 0.15 * k, gravity: 1 - 0.2 * k }, world: { water: 0.35 + 0.75 * k }, hear: { sea: k }, rock: { caustic: 0.6 * k } }),
    },
    {
      id: 'drowned',
      label: 'Drowned Gallery',
      keywords: 'drown, underwater, deep sea, swim, dive, ocean, breathe water, let it take me under',
      note: 'The water closes over the roof. You go on breathing, which is the worrying part.',
      does: (k) => `You are underwater. You fall ${pct(0.65 * k)}% slower and every sound is far away.`,
      say: 'The fish do not look at you. They have seen miners before.',
      then: 'abyss:lanternfish',
      fx: (k) => ({ mods: { gravity: 1 - 0.65 * k, speed: 1 - 0.22 * k, grip: 1 - 0.5 * k }, see: { ripple: k }, rock: { caustic: k }, air: { bubbles: k }, beings: { fish: k }, hear: { muffle: k, sea: 0.6 * k }, light: { sky: '#04243a' } }),
    },
  ], [
    ['The lower gallery is filling and someone is down there. Do you go?', ['I go down', 'I shout for them', 'I seal it']],
    ['Would you rather drown with them or float alone?', ['With them', 'Alone', 'I would swim']],
  ]),

  family('ash', 'Ash', 'burned, destroyed, ruin, aftermath, burning bridges, set fire to it, razed, nothing left, cinders, scorched', [
    {
      id: 'fallout',
      label: 'Falling Ash',
      keywords: 'ruin, destroyed, nothing left, aftermath, burned down, over, finished',
      note: 'Ash starts to come down, soft and grey, from something that finished burning above you.',
      does: (k) => `Ash covers the rock and the far walls come ${pct(0.45 * k)}% closer.`,
      say: 'It settles on your sleeves and will not brush off.',
      then: 'grief:dryeyed',
      fx: (k) => ({ mods: { gloom: 1 - 0.45 * k }, see: { grey: 0.7 * k }, rock: { ash: k }, air: { ash: k }, hear: { muffle: 0.4 * k }, light: { sky: '#2a2422' } }),
    },
    {
      id: 'cinders',
      label: 'Live Cinders',
      keywords: 'burn it, set fire, burn bridges, torch, arson, blaze, let it burn',
      note: 'The floor glows through its cracks, and sparks go up past your face like they are leaving.',
      does: 'The cracks in the rock burn and the air bends with heat.',
      say: 'You can smell your own boots.',
      then: 'ash:fallout',
      fx: (k) => ({ mods: { jump: 1 + 0.25 * k, grip: 1 - 0.2 * k }, see: { haze: k }, rock: { hot: k }, air: { embers: k }, hear: { fire: k }, light: { lamp: '#ff8a3c', flicker: 0.4 * k } }),
    },
  ], [
    ['You burned it so nobody else could have it. Was it yours to burn?', ['It was mine', 'No', 'I would do it again']],
    ['What would you carry out of a burning house?', ['Whoever is inside', 'The money', 'Nothing. I lit it']],
  ]),

  family('rot', 'Rot', 'disease, infection, spreading, sickness, plague, mould, decay, contagious, corruption, rumours spreading', [
    {
      id: 'spores',
      label: 'Spore Bloom',
      keywords: 'spread, infect, plague, contagious, grow, fungus, catch it, rumour',
      note: 'Pale caps push up through the floor wherever you have been standing.',
      does: 'Mushrooms grow around you and their spores make the walls breathe.',
      say: 'One of them has grown in the shape of an ear.',
      then: 'dream:kaleido',
      fx: (k) => ({ mods: { jump: 1 + 0.3 * k }, see: { hue: 0.35 * k }, rock: { breathe: k }, props: { mushroom: k }, air: { spores: k }, hear: { insects: 0.3 * k } }),
    },
    {
      id: 'mould',
      label: 'Creeping Mould',
      keywords: 'rot, decay, corrupt, rotten, sick, diseased, filthy, spoiled',
      note: 'Something soft and green has started on the walls, and it has started on you.',
      does: (k) => `Mould takes the rock. Your pick works ${pct(0.35 * k)}% slower in it.`,
      say: 'It is warm when you touch it. You did not mean to touch it.',
      then: 'rot:spores',
      fx: (k) => ({ mods: { mine: 1 - 0.35 * k, lamp: 1 - 0.25 * k }, see: { blots: 0.7 * k }, rock: { moss: k, sag: 0.3 * k }, air: { spores: 0.6 * k }, hear: { muffle: 0.3 * k } }),
    },
  ], [
    ['They are sick and it spreads. Do you let them back in with the rest?', ['I let them in', 'I keep them out', 'I stay out with them']],
    ['You said one small thing and everyone has it now. Was it true?', ['It was true', 'Near enough', 'No']],
  ]),

  family('crystal', 'Crystal', 'beautiful, precious, gem, jewel, pure, delicate, fragile, perfect, treasure of beauty, prism', [
    {
      id: 'growth',
      label: 'Crystal Growth',
      keywords: 'beautiful, gem, jewel, precious, pure, perfect, admire, keep it safe',
      note: 'Crystal comes up through the floor with a noise like a held note, and it lights the dark by itself.',
      does: (k) => `Crystals light the tunnel around you and your lamp throws ${pct(0.5 * k)}% more.`,
      say: 'If you hold still you can hear them growing.',
      then: 'crystal:prism',
      fx: (k) => ({ mods: { lamp: 1 + 0.5 * k }, see: { bloom: 0.6 * k }, props: { crystal: k }, air: { motes: 0.5 * k }, hear: { glass: k } }),
    },
    {
      id: 'prism',
      label: 'Prism Sight',
      keywords: 'fragile, delicate, break it, two sides, many sides, colours, see it every way, facets',
      note: 'You look at the cave through a cut stone. Every edge comes apart into its colours.',
      does: 'Light splits at every edge and the walls run through the spectrum.',
      say: 'There are four of everything, and one of them is moving.',
      then: 'joy:spectrum',
      fx: (k) => ({ see: { split: k, shatter: 0.45 * k }, rock: { rainbow: 0.55 * k }, air: { motes: 0.4 * k }, hear: { glass: 0.5 * k } }),
    },
  ], [
    ['It is the most beautiful thing down here and it will break if you take it. Do you?', ['I take it', 'I leave it', 'I break it']],
    ['What do you own that is too good to use?', ['Something I was given', 'Nothing', 'My own name']],
  ]),

  family('garden', 'Garden', 'kindness, gentle, care, tenderness, flowers, nurture, comfort someone, look after, soft, planting', [
    {
      id: 'bloom',
      label: 'Impossible Garden',
      keywords: 'kind, gentle, care for, look after, comfort, nurture, soft, tend',
      note: 'Flowers open on bare rock, one for every step, as if they had been waiting for an excuse.',
      does: 'Flowers grow where you stand, petals fall, and your step is lighter.',
      say: 'They turn to follow you as you pass.',
      then: 'swarm:moths',
      fx: (k) => ({ mods: { gravity: 1 - 0.3 * k, speed: 1 + 0.15 * k }, see: { bloom: 0.5 * k }, rock: { moss: 0.5 * k }, props: { flower: k }, air: { petals: k }, hear: { birds: 0.5 * k }, light: { lamp: '#ffe9c4' } }),
    },
    {
      id: 'thorns',
      label: 'Thorn Bed',
      keywords: 'hurt by kindness, resent, prickly, keep away, do not touch me, spite, bitter, unkind',
      note: 'What grows for you has thorns on it, and it grows across the way out.',
      does: 'Briars cover the floor and catch your boots.',
      say: 'You could have been gentle. It would have grown the other kind.',
      then: 'venom:bite',
      hp: (k) => -Math.round(2 + 6 * k),
      fx: (k) => ({ mods: { speed: 1 - 0.25 * k }, push: { stumble: 0.6 * k }, see: { blood: 0.5 * k }, rock: { moss: 0.35 * k }, props: { thorn: k } }),
    },
  ], [
    ['You were gentle with them and they bit you. Are you gentle again?', ['Yes', 'Never', 'Once more']],
    ['What are you still looking after that nobody asked you to?', ['A person', 'A grudge', 'Nothing']],
  ]),

  family('thunder', 'Thunder', 'lightning, electric, shock, sudden, struck, storm, thunder, jolt, surprise, out of nowhere', [
    {
      id: 'lightning',
      label: 'Cave Lightning',
      keywords: 'lightning, sudden, struck, flash, shock, storm, thunder, out of nowhere',
      note: 'It should not be possible to have weather down here. It happens anyway.',
      does: 'Your lamp dies between strikes, and each strike shows you the whole cave.',
      say: 'Count the seconds. It is getting closer.',
      then: 'thunder:charged',
      fx: (k) => ({ mods: { lamp: 1 - 0.6 * k, gloom: 1 + 0.3 * k }, light: { flash: 6.2 - 2.6 * k }, air: { rain: 0.6 * k }, hear: { rain: 0.5 * k } }),
    },
    {
      id: 'charged',
      label: 'Standing Charge',
      keywords: 'electric, charged, tense, wired, spark, energy, excited, adrenaline',
      note: 'Every hair you own stands up, and the pick hums in your hands.',
      does: (k) => `You are charged. You mine ${pct(0.9 * k)}% faster and move ${pct(0.2 * k)}% faster.`,
      say: 'Do not touch the rails. Do not touch anyone.',
      then: 'labour:tireless',
      fx: (k) => ({ mods: { mine: 1 + 0.9 * k, speed: 1 + 0.2 * k, sense: 1 + 0.2 * k }, see: { split: 0.35 * k }, rock: { grid: 0.5 * k }, air: { sparks: k }, hear: { hum: k } }),
    },
  ], [
    ['It happened so fast. What did your hands do first?', ['Grabbed them', 'Let go', 'Covered my face']],
    ['If you had one second of warning, what would you use it for?', ['To run', 'To shout', 'To look']],
  ]),

  family('stars', 'Stars', 'stars, night sky, universe, god, heaven, cosmos, infinity, wonder, insignificant, looking up', [
    {
      id: 'starfall',
      label: 'Falling Stars',
      keywords: 'stars, sky, heaven, wonder, wish, universe, infinite, look up',
      note: 'The roof goes clear as water, and there are stars in it, and they are coming down.',
      does: (k) => `The rock fills with stars and you fall ${pct(0.5 * k)}% slower.`,
      say: 'One of them lands by your boot and goes out.',
      then: 'wings:glide',
      fx: (k) => ({ mods: { gravity: 1 - 0.5 * k, gloom: 1 + 0.5 * k }, rock: { stars: k }, air: { stars: k }, hear: { choir: 0.5 * k }, light: { sky: '#05031a', dim: 0.5 * k } }),
    },
    {
      id: 'eclipse',
      label: 'Black Sun',
      keywords: 'no god, nothing up there, insignificant, meaningless, void, eclipse, empty, abandoned by god',
      note: 'Something round and black moves in front of wherever you look, with a thin gold edge.',
      does: 'A black sun hangs in the middle of your sight. You see around it, not through it.',
      say: 'The birds would have stopped singing by now.',
      then: 'vigil:snuffed',
      fx: (k) => ({ see: { eclipse: k }, light: { sky: '#0a0604', dim: 0.5 * k }, hear: { drone: k } }),
    },
  ], [
    ['If something is watching from above, what has it seen you do?', ['My best', 'My worst', 'Nothing is watching']],
    ['You are very small and it is very dark. Does that frighten you or free you?', ['Frightens me', 'Frees me', 'Both']],
  ]),

  family('surface', 'Surface', 'surface, sunlight, outside, daylight, sky, morning, fresh air, getting out, freedom outside, the world above', [
    {
      id: 'daylight',
      label: 'Borrowed Daylight',
      keywords: 'surface, sun, daylight, outside, morning, get out, fresh air, sky',
      note: 'For a moment the roof is not there, and a plain blue morning stands where it was.',
      does: (k) => `Daylight fills the cave. You see ${pct(0.9 * k)}% further.`,
      say: 'You can hear a road. It is a long way up.',
      then: 'canary:song',
      fx: (k) => ({ mods: { gloom: 1 + 0.9 * k, speed: 1 + 0.12 * k }, see: { bloom: 0.4 * k }, rock: { moss: 0.3 * k }, air: { motes: 0.6 * k }, hear: { birds: k }, light: { sky: '#8fb7d8', dim: -0.9 * k } }),
    },
    {
      id: 'glare',
      label: 'White Glare',
      keywords: 'too bright, blinded, exposed, harsh light, glare, cannot look, sun in my eyes, snow blind',
      note: 'You have been down too long. When the light comes it comes like a slap.',
      does: 'Everything pale burns white until your eyes give up on it.',
      say: 'Shut your eyes. It is in there too.',
      then: 'surface:daylight',
      fx: (k) => ({ mods: { lamp: 1 + 0.8 * k }, see: { glare: k, trails: 0.3 * k }, light: { sky: '#7d5f43', dim: -0.25 * k }, hear: { ring: 0.35 * k } }),
    },
  ], [
    ['There is a way up, but only for one. Who goes?', ['Them', 'Me', 'Nobody goes alone']],
    ['What is the first thing you will do in the sun?', ['Sleep', 'Confess', 'Go back for more']],
  ]),

  family('collapse', 'Collapse', 'cave in, roof falling, buried alive, holding it up, support beam, crushed, bracing, collapse, prop, keep it standing', [
    {
      id: 'cavein',
      label: 'Falling Roof',
      keywords: 'collapse, cave in, falling rocks, buried, crush, bring it down, roof',
      note: 'The roof starts to let go of itself, a handful at a time.',
      does: 'Stones come off the roof and each one shakes the floor.',
      say: 'That one was the size of a dog.',
      then: 'collapse:braced',
      fx: (k) => ({ mods: { gloom: 1 - 0.3 * k }, view: { jolt: k }, rock: { sag: 0.5 * k }, air: { rubble: k, dust: k }, hear: { rumble: k } }),
    },
    {
      id: 'braced',
      label: 'Braced Shoulders',
      keywords: 'hold it up, support, brace, prop, keep standing, hold the line, carry the weight, bear it',
      note: 'The whole hill comes down onto your shoulders, and your shoulders hold.',
      does: (k) => `Nothing can push you, but you walk ${pct(0.35 * k)}% slower and cannot jump high.`,
      say: 'Do not breathe out. That is what is holding it.',
      then: 'karma:rebound',
      fx: (k) => ({ mods: { speed: 1 - 0.35 * k, jump: 1 - 0.45 * k, grip: 1 + 1.2 * k, gravity: 1 + 0.5 * k }, view: { eye: -0.35 * k }, push: { steady: 1 }, rock: { breathe: 0.5 * k }, air: { dust: 0.5 * k }, hear: { rumble: 0.5 * k } }),
    },
  ], [
    ['The prop is failing and you are the only thing holding it. How long?', ['Until they are out', 'Until it hurts', 'I let go']],
    ['You could bring the roof down behind you and be safe. Who is behind you?', ['Nobody', 'Someone slow', 'I do not look back']],
  ]),

  family('war', 'War', 'war, soldiers, battle, guns, bombs, enemy, fighting, peace, surrender, orders in war, trenches', [
    {
      id: 'barrage',
      label: 'Distant Guns',
      keywords: 'war, fight, battle, bomb, gun, attack, enemy, soldier, shoot',
      note: 'Far over your head, somebody has started a war, and it is walking this way.',
      does: 'Shells land above you. The floor jumps and the lamp drops with each one.',
      say: 'They are not aiming at you. That is the insulting part.',
      then: 'war:ceasefire',
      fx: (k) => ({ view: { jolt: k, shake: 0.1 * k }, light: { flicker: 0.7 * k, flash: 5 - 2.4 * k }, see: { film: 0.25 * k }, air: { dust: k, rubble: 0.4 * k }, hear: { guns: k } }),
    },
    {
      id: 'ceasefire',
      label: 'Ceasefire',
      keywords: 'peace, surrender, truce, stop fighting, lay down, ceasefire, no more war, white flag',
      note: 'It all stops. In the quiet, red flowers come up through the broken ground.',
      does: 'Every sound drops away and poppies grow around you.',
      say: 'Nobody wants to be the first to talk.',
      then: 'garden:bloom',
      fx: (k) => ({ mods: { sense: 1 - 0.2 * k }, see: { gold: 0.55 * k }, props: { poppy: k }, air: { ash: 0.3 * k }, hear: { muffle: 0.8 * k } }),
    },
  ], [
    ['They told you to shoot and you did. Whose bullet was it?', ['Mine', 'Theirs', 'I missed on purpose']],
    ['The fighting has stopped. Who do you help first?', ['My own side', 'Theirs', 'Whoever is loudest']],
  ]),

  family('canary', 'Canary', 'warning, alarm, careful, bird, safety, singing bird, caution, quiet, hush, be silent, danger sign', [
    {
      id: 'song',
      label: 'Canary',
      keywords: 'warn, careful, safe, alarm, bird, caution, check first, look out for danger',
      note: 'A yellow bird drops out of the dark and decides you will do.',
      does: 'A canary stays with you and sings louder the nearer you are to ore.',
      say: 'As long as it sings, you can breathe.',
      then: 'canary:hush',
      fx: (k) => ({ mods: { lamp: 1 + 0.2 * k, speed: 1 + 0.1 * k }, beings: { bird: k }, hear: { birds: k }, light: { lamp: '#fff0a8' } }),
    },
    {
      id: 'hush',
      label: 'The Bird Stops',
      keywords: 'silent, quiet, say nothing, hush, shut up, keep quiet, stop talking, silence',
      note: 'The bird stops in the middle of a note. Everything else stops with it.',
      does: 'You can hear nothing at all but your own blood.',
      say: 'You should have left when it was singing.',
      then: 'breath:choking',
      fx: (k) => ({ mods: { gloom: 1 - 0.25 * k }, see: { grey: 0.5 * k }, hear: { hush: k, heart: k }, view: { dolly: 0.04 * k } }),
    },
  ], [
    ['The bird has stopped singing. Do you tell the others?', ['I tell them', 'I leave quietly', 'I wait to be sure']],
    ['You saw the danger first and kept it to yourself. Why?', ['To save time', 'To save myself', 'I did tell them']],
  ]),

  family('rust', 'Rust', 'old, neglect, worn out, decay of metal, maintain, repair, fix, clean, ageing, falling apart, restore', [
    {
      id: 'corroded',
      label: 'Red Rust',
      keywords: 'old, neglect, worn, rust, ignored, falling apart, forgot about it, age',
      note: 'Rust runs down the walls, and when you lift the pick it complains like a gate.',
      does: (k) => `Everything rusts. Your pick is ${pct(0.45 * k)}% slower and the walls go red.`,
      say: 'It was a good pick once. Things are, once.',
      then: 'labour:blunted',
      fx: (k) => ({ mods: { mine: 1 - 0.45 * k, sense: 1 - 0.15 * k }, see: { sepia: 0.35 * k }, rock: { rust: k }, air: { dust: 0.5 * k }, hear: { machine: 0.5 * k } }),
    },
    {
      id: 'polished',
      label: 'Bright Steel',
      keywords: 'repair, fix, mend it, clean, restore, maintain, look after things, polish',
      note: 'The rust lets go and there is bright metal under it, sharp as the day it was made.',
      does: (k) => `Your pick is ${pct(0.8 * k)}% faster and reaches a little further.`,
      say: 'You can see your face in the blade. You look tired.',
      then: 'seam:motherlode',
      fx: (k) => ({ mods: { mine: 1 + 0.8 * k, reach: 1 + 0.25 * k }, see: { bloom: 0.4 * k, gold: 0.3 * k }, rock: { grid: 0.3 * k }, air: { sparks: 0.5 * k }, hear: { glass: 0.4 * k } }),
    },
  ], [
    ['It broke because you did not look after it. Do you mend it or hide it?', ['I mend it', 'I hide it', 'I blame someone']],
    ['What did you let go to rust?', ['A friendship', 'A promise', 'My own body']],
  ]),
];
