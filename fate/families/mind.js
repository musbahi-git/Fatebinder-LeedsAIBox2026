// The mind: memory, time, nerve, and what the eyes do with them.

import { family, pct } from './build.js';

export const MIND = [
  family('regret', 'Regret', 'regret, undo, take it back, mistake, sorry, apology, wish I had not, do it again differently, turn back time, past', [
    {
      id: 'undo',
      label: 'Taken Back',
      keywords: 'undo, take it back, sorry, wish I had not, apologise, go back, change it, start over',
      note: 'The last few seconds come loose. You are standing where you stood before you thought better of it.',
      does: (k) => `Every ${Math.round(13 - 5 * k)} seconds you are put back where you were four seconds before.`,
      say: 'You have been here. You are always going to have been here.',
      then: 'regret:dejavu',
      fx: (k) => ({ push: { rewind: 13 - 5 * k }, see: { trails: 0.5 * k, sepia: 0.3 * k }, hear: { clock: k } }),
    },
    {
      id: 'dejavu',
      label: 'Deja Vu',
      keywords: 'again, same mistake, repeat, happened before, always do this, cycle, familiar',
      note: 'You have done this already. You can see yourself having done it, a little way behind.',
      does: 'Every moment leaves a print of itself on your sight, and your own past follows you.',
      say: 'You said that last time as well.',
      then: 'echo:repeats',
      fx: (k) => ({ see: { trails: k }, beings: { past: k }, hear: { repeats: k } }),
    },
  ], [
    ['If you could have one minute back, which one?', ['The last one', 'The first one', 'None of them']],
    ['You said sorry. Did you mean the word or the silence after it?', ['The word', 'The silence', 'I never said it']],
  ]),

  family('absence', 'Absence', 'disappear, vanish, run away, avoid, not there, leave without saying, skip, escape the situation, ghost someone, absent', [
    {
      id: 'skip',
      label: 'Missing Steps',
      keywords: 'skip, vanish, disappear, escape, get out of it, teleport, anywhere but here, avoid it',
      note: 'You are here, and then you are further on, and nobody can tell you about the part between.',
      does: (k) => `Every ${Math.round(9 - 4 * k)} seconds you are suddenly a few blocks further on.`,
      say: 'Your watch says you have been gone longer than that.',
      then: 'absence:lapse',
      fx: (k) => ({ push: { skip: 9 - 4 * k }, see: { slice: 0.35 * k, split: 0.3 * k }, hear: { radio: 0.3 * k } }),
    },
    {
      id: 'lapse',
      label: 'Lapses',
      keywords: 'blank, do not remember, gone, not present, zone out, ignore, look away, was not there',
      note: 'There are holes in this. You fall into one, walk about in there, and come out.',
      does: 'You go blank for a second at a time. Your legs keep walking without you.',
      say: 'Somebody has moved your hands since you last looked.',
      then: 'sleep:drowsy',
      fx: (k) => ({ see: { lapse: k }, push: { swerve: 0.4 * k }, hear: { muffle: 0.3 * k, ring: 0.2 * k } }),
    },
  ], [
    ['You left without telling them. How long before they noticed?', ['Straight away', 'They still have not', 'I watched them look']],
    ['If nobody could see you for a day, where would you go?', ['Home', 'Somewhere I am not allowed', 'Nowhere']],
  ]),

  family('dream', 'Dream', 'dream, imagine, fantasy, wish, unreal, nightmare, make believe, daydream, surreal, hope for, pretend it is not real', [
    {
      id: 'kaleido',
      label: 'Folding Dream',
      keywords: 'nightmare, strange dream, hallucinate, trip, unreal, imagine, surreal, mad',
      note: 'The tunnel folds along a line you had not noticed, and folds again, and looks at you with all of its faces.',
      does: 'The world folds into mirrors around the middle of your sight.',
      say: 'This is the part where you would normally wake up.',
      then: 'crystal:prism',
      fx: (k) => ({ see: { kaleido: k, hue: 0.4 * k }, rock: { breathe: 0.6 * k }, hear: { musicbox: 0.6 * k }, mods: { gravity: 1 - 0.2 * k } }),
    },
    {
      id: 'reverie',
      label: 'Soft Reverie',
      keywords: 'dream, daydream, wish, hope, pretend, fantasy, float, somewhere nicer',
      note: 'The rock goes the colour of a room you slept in once, and nothing in it weighs very much.',
      does: (k) => `Everything drifts. Gravity is ${pct(0.55 * k)}% weaker and time runs slower.`,
      say: 'You had forgotten about that lamp. And that window.',
      then: 'stars:starfall',
      fx: (k) => ({ mods: { gravity: 1 - 0.55 * k, time: 1 - 0.2 * k }, see: { bloom: k, pastel: k }, air: { petals: 0.5 * k, bubbles: 0.5 * k }, hear: { musicbox: 0.7 * k, muffle: 0.3 * k } }),
    },
  ], [
    ['You could stay asleep and be happy, or wake up here. Which?', ['Asleep', 'Awake', 'I am not sure I am awake']],
    ['What do you keep dreaming about?', ['Falling', 'A house', 'I do not dream']],
  ]),

  family('outside', 'Outside Yourself', 'detached, watching myself, dissociate, not me, observer, bystander, someone else controlling me, puppet, out of body, numbly watching', [
    {
      id: 'witness',
      label: 'Beside Yourself',
      keywords: 'watch myself, detached, out of body, observer, bystander, not really me, from outside, stand by',
      note: 'You come loose from your own back and hang there, watching it walk.',
      does: 'You see yourself from behind. Everything still works, from over there.',
      say: 'Is that how you stand? Nobody told you.',
      then: 'watchers:stare',
      fx: (k) => ({ view: { apart: 2.2 + 1.6 * k }, see: { film: 0.2 * k }, hear: { muffle: 0.3 * k, choir: 0.25 * k } }),
    },
    {
      id: 'puppet',
      label: 'On Strings',
      keywords: 'puppet, controlled, made me do it, following orders, manipulated, not my fault, used, pulled',
      note: 'There are threads on your wrists. Somebody up there is good at this, but they are not you.',
      does: 'You are jerked about from above, and your view is not always yours.',
      say: 'Wave, it says. You find that you are waving.',
      then: 'chains:shackled',
      fx: (k) => ({ push: { strings: k, lag: 0.12 * k }, view: { drift: 0.35 * k }, see: { lines: k }, hear: { creak: 0.8 * k } }),
    },
  ], [
    ['You stood by and watched it happen. What was your excuse?', ['I was frightened', 'It was not my business', 'I have none']],
    ['Somebody told you to do it. Does that make it theirs?', ['It is theirs', 'It is mine', 'We share it']],
  ]),

  family('hours', 'Hours', 'time, waiting, patience, hurry, late, deadline, running out of time, slow down, years, clock, too late, forever', [
    {
      id: 'slow',
      label: 'Long Minute',
      keywords: 'wait, patience, slow down, take my time, forever, delay, later, no rush',
      note: 'A second opens up and there is a great deal of room inside it.',
      does: (k) => `Time runs at ${pct(1 - 0.5 * k)}% around you. You fall slowly and walk slowly.`,
      say: 'The dust has stopped in the air so you can have a look at it.',
      then: 'hours:fast',
      fx: (k) => ({ mods: { time: 1 - 0.5 * k }, see: { trails: 0.4 * k }, air: { dust: 0.8 * k }, hear: { clock: k, muffle: 0.3 * k, pitch: -0.45 * k } }),
    },
    {
      id: 'fast',
      label: 'Short Minute',
      keywords: 'hurry, late, deadline, no time, running out, quick, now, before it is too late',
      note: 'The clock takes a breath and then runs, and you are strapped to it.',
      does: (k) => `Time runs ${pct(0.6 * k)}% faster. You do everything at double pace, falling included.`,
      say: 'It is later than that. It is later than that too.',
      then: 'stillness:restless',
      fx: (k) => ({ mods: { time: 1 + 0.6 * k }, see: { film: 0.5 * k }, air: { dust: 0.5 * k }, hear: { clock: k, pitch: 0.5 * k } }),
    },
  ], [
    ['You have ten minutes of air and nowhere to be. How do you spend them?', ['Digging', 'Talking', 'Sitting still']],
    ['You were too late for somebody. By how much?', ['A minute', 'Years', 'I was on time']],
  ]),

  family('memory', 'Memory', 'remember, memory, photograph, past, nostalgia, forget, old days, childhood memories, fading, used to be, souvenir', [
    {
      id: 'sepia',
      label: 'Old Photograph',
      keywords: 'remember, memory, old days, nostalgia, photograph, used to, past, childhood',
      note: 'The cave goes brown at the edges and starts to flicker, as if somebody had kept it in a drawer.',
      does: 'You see the cave as an old film, scratches and all.',
      say: 'You know the man third from the left. You cannot think how.',
      then: 'memory:fading',
      fx: (k) => ({ see: { sepia: k, film: k }, hear: { musicbox: 0.4 * k, radio: 0.3 * k }, mods: { speed: 1 + 0.08 * k } }),
    },
    {
      id: 'fading',
      label: 'Fading',
      keywords: 'forget, fading, cannot remember, lost memory, erase, move on, leave it in the past, blur of the past',
      note: 'The edges of this go white first. Then the names of things.',
      does: 'The world bleaches away from the outside in, and your numbers go missing.',
      say: 'There was a word for that. You used it yesterday.',
      then: 'name:nameless',
      fx: (k) => ({ see: { fade: k, grey: 0.35 * k }, hud: { scramble: k }, air: { motes: 0.4 * k }, hear: { muffle: 0.4 * k } }),
    },
  ], [
    ['You may keep one memory and lose the rest. Which do you keep?', ['A face', 'A place', 'I lose them all']],
    ['They remember it differently. Who is right?', ['They are', 'I am', 'Neither of us']],
  ]),

  family('obsession', 'Obsession', 'obsessed, focus, fixated, cannot stop thinking, only one thing matters, distracted, attention, tunnel, addicted, everything at once', [
    {
      id: 'fixed',
      label: 'One Thing',
      keywords: 'obsess, focus, only thing, fixated, cannot stop, must have, addicted, nothing else matters',
      note: 'Everything that is not the thing goes grey and polite. The thing stands up and glows.',
      does: 'The cave loses its colour, except for gold, which swells in the middle of your sight.',
      say: 'You have not blinked. It would be a waste.',
      then: 'temptation:lured',
      fx: (k) => ({ see: { gold: k, bulge: 0.8 * k }, push: { lure: 0.9 * k }, rock: { seen: 0.4 * k }, hear: { hum: 0.5 * k } }),
    },
    {
      id: 'scattered',
      label: 'Scattered',
      keywords: 'distracted, everything at once, too many things, cannot focus, all over the place, overwhelmed, confused',
      note: 'Your attention breaks into pieces, and each piece goes to look at something else.',
      does: 'Your sight is cut into pieces that do not line up.',
      say: 'What were you doing? No. Before that.',
      then: 'insect:compound',
      fx: (k) => ({ see: { shatter: k, hue: 0.2 * k }, view: { drift: 0.25 * k }, hear: { radio: 0.5 * k } }),
    },
  ], [
    ['You have thought about it every day since. What is it?', ['A person', 'A mistake', 'A number']],
    ['Would you give it up if they asked you to?', ['Yes', 'No', 'I would say yes']],
  ]),

  family('vertigo', 'Vertigo', 'height, edge, cliff, drop, look down, falling, ledge, afraid of heights, precipice, look up, dizzy height', [
    {
      id: 'precipice',
      label: 'The Edge',
      keywords: 'edge, cliff, drop, look down, ledge, fall off, jump off, heights, precipice',
      note: 'The floor moves away from you without you going anywhere. Something wants you to look at it.',
      does: 'The tunnel stretches away and your eyes are pulled down to your boots.',
      say: 'It is not that you might fall. It is that you might not mind.',
      then: 'beast:swallowed',
      fx: (k) => ({ view: { gaze: -0.32 * k, dolly: 0.2 * k }, mods: { gravity: 1 + 0.2 * k }, see: { pinch: 0.35 * k }, hear: { wind: 0.7 * k } }),
    },
    {
      id: 'skyward',
      label: 'The Long Roof',
      keywords: 'look up, above, higher, top, ceiling, reach for, aspire, climb to the top, sky',
      note: 'The roof goes up, and keeps going up, and takes your chin with it.',
      does: (k) => `Your eyes are pulled to the roof and you rise a little. You jump ${pct(0.5 * k)}% higher.`,
      say: 'There is somebody up there, looking down at the top of a head.',
      then: 'wings:glide',
      fx: (k) => ({ view: { gaze: 0.3 * k, dolly: 0.12 * k }, mods: { jump: 1 + 0.5 * k, gravity: 1 - 0.3 * k }, push: { hover: 0.5 * k }, hear: { choir: 0.5 * k } }),
    },
  ], [
    ['You are at the edge and somebody is right behind you. Do you trust them?', ['I trust them', 'I step back', 'I move behind them']],
    ['Would you rather know how deep it is, or not?', ['I want to know', 'Do not tell me', 'I drop a stone']],
  ]),

  family('courage', 'Courage', 'brave, courage, face it, stand up to, hero, coward, afraid, fear, scared, hide, run from danger, go first', [
    {
      id: 'brave',
      label: 'Walking Light',
      keywords: 'brave, face it, courage, go first, stand up, hero, not afraid, go on, step forward',
      note: 'Your lamp takes its cue from your boots. It likes it when you go towards things.',
      does: (k) => `Your lamp burns up to ${pct(1.4 * k)}% brighter while you are moving forward.`,
      say: 'The dark takes one step back. You hear it do it.',
      then: 'rage:fury',
      fx: (k) => ({ light: { moving: 1.4 * k }, mods: { speed: 1 + 0.15 * k }, push: { steady: 1 }, air: { embers: 0.3 * k }, hear: { drone: 0.3 * k } }),
    },
    {
      id: 'craven',
      label: 'Hiding Light',
      keywords: 'afraid, scared, coward, hide, run, fear, frightened, stay back, let others go first',
      note: 'Your lamp has lost its nerve. Each time you move, it gets behind you.',
      does: (k) => `Your lamp loses ${pct(0.85 * k)}% of its light whenever you move. Stand still to see.`,
      say: 'It is all right. Nobody saw. Nobody you know of.',
      then: 'hunt:prey',
      fx: (k) => ({ light: { moving: -0.85 * k }, mods: { gloom: 1 - 0.25 * k }, view: { shake: 0.1 * k }, hear: { heart: 0.7 * k, breath: 0.4 * k } }),
    },
  ], [
    ['Something is moving at the end of the tunnel. Who goes to look?', ['I do', 'We all do', 'I send somebody']],
    ['You ran. Nobody blames you. Do you?', ['Every day', 'No', 'I did not run']],
  ]),

  family('stillness', 'Stillness', 'stay still, wait, patient, calm, meditate, restless, fidget, keep moving, cannot sit still, stay put, freeze', [
    {
      id: 'statue',
      label: 'Statue',
      keywords: 'still, calm, wait, patient, do nothing, stay, freeze, meditate, peace',
      note: 'The cave will only hold still for you if you hold still for it.',
      does: 'Your sight is clear while you stand and smears when you walk.',
      say: 'There. That is better. You were making everybody nervous.',
      then: 'hours:slow',
      fx: (k) => ({ see: { rush: k }, rock: { seen: 0.35 * k }, hear: { hush: 0.4 * k, choir: 0.3 * k } }),
    },
    {
      id: 'restless',
      label: 'Restless Legs',
      keywords: 'restless, keep moving, cannot stop, fidget, go, pace, never settle, move on',
      note: 'Your legs start without you, and they do not take questions.',
      does: 'You cannot stand still. You walk whether you press anything or not.',
      say: 'Where are we going? You look at your feet. They are not saying.',
      then: 'absence:skip',
      fx: (k) => ({ push: { walk: 0.45 + 0.5 * k }, mods: { speed: 1 + 0.15 * k }, see: { rush: 0.7 * k }, air: { dust: 0.6 * k }, hear: { clock: 0.5 * k }, view: { dolly: 0.03 * k } }),
    },
  ], [
    ['If you stop moving, what catches you?', ['What I did', 'Nothing', 'The quiet']],
    ['They asked you to wait for them. How long did you wait?', ['I am still waiting', 'An hour', 'I did not']],
  ]),

  family('secret', 'Secret', 'secret, hidden, truth, reveal, know, find out, confess, cover up, bury the truth, discover, conceal, what is behind it', [
    {
      id: 'revealed',
      label: 'Second Sight',
      keywords: 'truth, reveal, confess, find out, know, discover, tell them, expose, see through',
      note: 'The rock turns thin as paper, and everything it was keeping from you stands out in the dark.',
      does: 'You see ore and gems through solid rock.',
      say: 'There is something else in there. It saw you see it.',
      then: 'seam:motherlode',
      fx: (k) => ({ rock: { seen: k }, see: { night: 0.25 * k }, hear: { glass: 0.5 * k, hum: 0.3 * k }, mods: { gloom: 1 + 0.3 * k } }),
    },
    {
      id: 'buried',
      label: 'Buried',
      keywords: 'secret, hide it, cover up, bury it, conceal, keep it from them, say nothing, lie by omission, deny',
      note: 'The cave keeps your secret the way it keeps everything, by making all of it look like rock.',
      does: 'Ore and gems look like plain rock until you break them.',
      say: 'It is right in front of you. That is the joke.',
      then: 'secret:revealed',
      fx: (k) => ({ rock: { buried: 1, ash: 0.35 * k }, mods: { lamp: 1 - 0.3 * k }, see: { grey: 0.4 * k }, hear: { muffle: 0.35 * k } }),
    },
  ], [
    ['You know what really happened and they never asked. Do you tell them?', ['I tell them', 'Not until they ask', 'Never']],
    ['What is buried under your own house?', ['Something of mine', 'Something of theirs', 'Just earth']],
  ]),

  family('echo', 'Echo', 'echo, shout, call out, repeat, answer back, voice comes back, listen, sound, hear myself, hello', [
    {
      id: 'sonar',
      label: 'Seeing by Sound',
      keywords: 'listen, hear, call out, shout, sound, find them by voice, hello, is anyone there',
      note: 'The light goes out of the cave and your footsteps go out into it instead, and come back with the shape of things.',
      does: (k) => `Your lamp drops ${pct(0.75 * k)}%. Rings run out from your feet and light the rock.`,
      say: 'One of the rings comes back before it should.',
      then: 'echo:repeats',
      fx: (k) => ({ rock: { rings: k }, mods: { lamp: 1 - 0.75 * k }, light: { dim: 0.75 * k }, hear: { ping: k } }),
    },
    {
      id: 'repeats',
      label: 'Repeats',
      keywords: 'repeat, say it again, copy, echo, mock, same words, answer back, again and again',
      note: 'Everything happens twice. The second time is a little worse.',
      does: 'Every sound comes back three times, and so does everything you look at.',
      say: 'Looked at. Looked at. Looked at.',
      then: 'kin:twin',
      fx: (k) => ({ see: { double: 0.7 * k, trails: 0.6 * k }, hear: { repeats: k }, beings: { past: 0.5 * k } }),
    },
  ], [
    ['You shouted and something answered in your voice. What did it say?', ['My name', 'Go back', 'The same as me']],
    ['Who were you calling for?', ['Anyone', 'One person', 'I was not calling']],
  ]),

  family('sin', 'Sin', 'sin, evil, wicked, devil, good person, holy, saint, guilt before god, wrong, moral, virtue, innocent, corrupt', [
    {
      id: 'negative',
      label: 'The Other Side',
      keywords: 'evil, sin, wicked, devil, wrong, bad person, corrupt, dark side, no morals, opposite',
      note: 'The cave turns inside out. What was dark is white, and what was white is looking at you.',
      does: 'Light and dark change places.',
      say: 'You look the same in here. That is not reassuring.',
      then: 'haunt:possessed',
      fx: (k) => ({ see: { negative: k }, hear: { drone: k, pitch: -0.25 * k }, mods: { gravity: 1 - 0.15 * k } }),
    },
    {
      id: 'halo',
      label: 'Halo',
      keywords: 'good, holy, saint, virtue, innocent, righteous, do the right thing, noble, pure heart',
      note: 'A ring of light comes down and settles a hand above your head. It hums slightly.',
      does: (k) => `A light follows you that is not your lamp. It throws ${pct(0.8 * k)}% more.`,
      say: 'It is heavier than it looks. They always are.',
      then: 'judgement:pardoned',
      fx: (k) => ({ see: { halo: k, bloom: 0.5 * k }, mods: { lamp: 1 + 0.8 * k }, light: { lamp: '#fff3c9' }, air: { motes: 0.7 * k }, hear: { choir: k } }),
    },
  ], [
    ['You did a good thing so that somebody would see it. Does it count?', ['It counts', 'It does not', 'Somebody was fed']],
    ['Is there anything you could do that would make you a bad person?', ['I have done it', 'Not any more', 'Yes']],
  ]),

  family('joy', 'Joy', 'happy, joy, laughter, delight, colour, excited, love life, sad, depressed, bored, dull, grey, empty, no feeling', [
    {
      id: 'spectrum',
      label: 'All the Colours',
      keywords: 'happy, joy, delight, love it, excited, wonderful, colour, bright, alive, celebrate',
      note: 'Colour comes up through the rock in bands, like something very large has been cheered up.',
      does: 'Every colour there is runs along the walls.',
      say: 'You are smiling. You should see it from here.',
      then: 'laughter:carnival',
      fx: (k) => ({ rock: { rainbow: k }, see: { bloom: 0.4 * k }, mods: { speed: 1 + 0.18 * k, jump: 1 + 0.18 * k }, air: { confetti: 0.6 * k }, hear: { musicbox: 0.5 * k, birds: 0.3 * k } }),
    },
    {
      id: 'drained',
      label: 'Drained',
      keywords: 'sad, depressed, empty, bored, dull, grey, pointless, nothing matters, do not care, whatever',
      note: 'The colour goes down a hole somewhere near your feet. You do not go after it.',
      does: (k) => `There is no colour left. You walk ${pct(0.2 * k)}% slower and look around slower too.`,
      say: 'It is fine. That is the word you would use. Fine.',
      then: 'grief:weeping',
      fx: (k) => ({ see: { grey: 1, poster: 0.15 * k }, mods: { speed: 1 - 0.2 * k, sense: 1 - 0.2 * k, lamp: 1 - 0.2 * k }, air: { rain: 0.3 * k }, hear: { muffle: 0.5 * k, rain: 0.3 * k } }),
    },
  ], [
    ['When were you last properly happy?', ['This morning', 'I do not remember', 'Before all this']],
    ['You found something wonderful and there is nobody to show it to. Is it still wonderful?', ['Yes', 'No', 'I keep it for them']],
  ]),

  family('machine', 'Machine', 'machine, robot, computer, logic, orders, obey, calculate, efficient, system, mechanical, no emotion, follow procedure, numbers', [
    {
      id: 'terminal',
      label: 'Machine Sight',
      keywords: 'calculate, logic, numbers, computer, rational, statistics, odds, optimal, data, analyse',
      note: 'You work it out as a sum, so the cave shows itself to you as one.',
      does: 'You see in green lines on black, with every edge of the rock marked.',
      say: 'One unit missing. Recount. One unit missing.',
      then: 'game:blocks',
      fx: (k) => ({ see: { scan: k, night: 0.6 * k }, rock: { grid: k }, hear: { machine: 0.5 * k, hum: 0.6 * k } }),
    },
    {
      id: 'clockwork',
      label: 'Clockwork',
      keywords: 'obey, orders, procedure, routine, robot, do as I am told, automatic, rules are rules, mechanical',
      note: 'Something in your back is wound up and let go. You move in clicks.',
      does: 'You walk in ticks: a step, a stop, a step.',
      say: 'There is a keyhole between your shoulder blades. It itches.',
      then: 'outside:puppet',
      fx: (k) => ({ push: { ticks: k }, mods: { mine: 1 + 0.5 * k }, see: { film: 0.3 * k }, hear: { clock: k, machine: 0.6 * k } }),
    },
  ], [
    ['The sum says one of them has to be left. Do you do the sum again?', ['Until it changes', 'No. Sums are sums', 'I will not count people']],
    ['You followed the rules and somebody died. Were the rules wrong?', ['They were wrong', 'I was wrong', 'Nobody was']],
  ]),
];
