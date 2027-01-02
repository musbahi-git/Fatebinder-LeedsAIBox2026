// The body: how you stand, breathe, swing and keep hold.

import { family, pct } from './build.js';

export const BODY = [
  family('footing', 'Footing', 'slipping, sliding, careless, stuck, bogged down, mud, losing control, no traction, going nowhere, slippery slope', [
    {
      id: 'slick',
      label: 'Slick Floor',
      keywords: 'slip, slide, careless, lose control, slippery, skid, cannot stop',
      note: 'The floor is suddenly polished, and your boots belong to somebody who cannot skate.',
      does: 'You keep sliding after you stop. Turning takes planning.',
      say: 'There is a long way to slide and a wall at the end of it.',
      then: 'vertigo:precipice',
      fx: (k) => ({ mods: { grip: 1 - 0.95 * k, speed: 1 + 0.25 * k }, see: { ripple: 0.2 * k }, rock: { gloss: k }, hear: { glass: 0.3 * k } }),
    },
    {
      id: 'mire',
      label: 'Deep Mire',
      keywords: 'stuck, mud, bogged down, trapped in it, no progress, sinking in, going nowhere',
      note: 'The floor goes soft and takes hold of your ankles like a child that wants carrying.',
      does: (k) => `The mud takes ${pct(0.55 * k)}% of your walk, and more when you stop.`,
      say: 'It lets go of one boot so it can have a better hold of the other.',
      then: 'flood:rising',
      fx: (k) => ({ mods: { speed: 1 - 0.55 * k, jump: 1 - 0.4 * k, grip: 1 + 0.6 * k }, push: { stumble: 0.3 * k }, rock: { sag: 0.9 * k, mud: k }, air: { drips: 0.5 * k }, hear: { mud: k } }),
    },
  ], [
    ['You slipped and grabbed the person next to you. Did you both fall?', ['We both fell', 'Only them', 'They held me']],
    ['You have not moved in a long time. What is holding you there?', ['Fear', 'Somebody', 'I like it here']],
  ]),

  family('rope', 'Rope', 'holding on, bond, loyalty, tied together, cling, do not let go, attachment, lifeline, climbing rope, rescue line', [
    {
      id: 'tether',
      label: 'Tether',
      keywords: 'tied, bond, loyal, stay with them, hold on, promise to stay, cannot leave, attached',
      note: 'Something knots itself round your middle. The other end is tied to where you were standing when you said it.',
      does: (k) => `A rope pulls you back once you are ${Math.round(13 - 7 * k)} blocks from here.`,
      say: 'The rope is warm. Somebody is holding the other end.',
      then: 'home:homesick',
      fx: (k) => ({ push: { tether: 13 - 7 * k }, see: { grey: 0.15 * k }, hear: { creak: k }, view: { dolly: 0.03 * k } }),
    },
    {
      id: 'climber',
      label: 'Climbing Hands',
      keywords: 'climb, pull myself up, let go of the rope, cut the rope, save myself, get up, escape upward',
      note: 'Your fingers find every crack in the rock. They have done this before, even if you have not.',
      does: 'Walk into a wall and hold jump, and you climb it.',
      say: 'Do not look at what you are holding on to.',
      then: 'vertigo:skyward',
      fx: (k) => ({ mods: { gravity: 1 - 0.2 * k, reach: 1 + 0.2 * k }, push: { climb: 1.8 + 2.4 * k }, rock: { grid: 0.35 * k }, air: { dust: 0.3 * k }, hear: { creak: 0.5 * k } }),
    },
  ], [
    ['The rope holds one and there are two of you on it. Who cuts?', ['I cut myself off', 'I cut them off', 'Nobody cuts']],
    ['Who would still be holding the other end if you fell?', ['My family', 'Nobody', 'Someone I hurt']],
  ]),

  family('karma', 'Return', 'karma, deserve it, comes back around, consequences, what goes around, payback, rebound, backfire, get what you give', [
    {
      id: 'rebound',
      label: 'Rebound',
      keywords: 'comes back, bounce back, what goes around, return, karma, deserve, recover',
      note: 'Whatever you put into the ground, the ground puts back into you.',
      does: 'You bounce. The harder you land, the higher you go.',
      say: 'What goes down, here, has to think about it first.',
      then: 'laughter:hiccups',
      fx: (k) => ({ mods: { jump: 1 + 0.25 * k }, push: { bounce: 0.35 + 0.5 * k }, see: { bulge: 0.35 * k }, rock: { breathe: 0.5 * k }, air: { sparks: 0.5 * k }, hear: { boing: k } }),
    },
    {
      id: 'recoil',
      label: 'Recoil',
      keywords: 'backfire, payback, consequence, punished, hits me back, serves me right, rebound on me',
      note: 'Every blow you strike is struck on you as well, by something with the same arms.',
      does: 'Each block you break throws you backwards.',
      say: 'You hit it. It was only being fair.',
      then: 'karma:rebound',
      fx: (k) => ({ push: { recoil: 3 + 6 * k }, mods: { mine: 1 + 0.25 * k }, see: { split: 0.5 * k }, air: { sparks: 0.6 * k, rubble: 0.4 * k }, view: { shake: 0.08 * k }, hear: { rumble: 0.4 * k } }),
    },
  ], [
    ['They did to you exactly what you did to them. Is that fair?', ['It is fair', 'I was different', 'Nothing is fair']],
    ['If everything you threw came back, what would hit you first?', ['A lie', 'A kindness', 'A stone']],
  ]),

  family('wings', 'Wings', 'flying, freedom, free, soaring, bird, angel, let go and fly, liberated, weight off my shoulders, leap of faith', [
    {
      id: 'glide',
      label: 'Borrowed Wings',
      keywords: 'fly, free, soar, angel, float away, freedom, liberated, light as a feather',
      note: 'Something unfolds behind your shoulders. It does not feel like yours, and it is not in a hurry.',
      does: 'Hold jump in the air and you glide instead of falling.',
      say: 'A feather comes past you, going up.',
      then: 'vertigo:skyward',
      fx: (k) => ({ mods: { jump: 1 + 0.35 * k }, push: { glide: k }, air: { feathers: k }, hear: { wind: 0.4 * k }, see: { bloom: 0.25 * k } }),
    },
    {
      id: 'leap',
      label: 'Leap of Faith',
      keywords: 'leap, jump, take the chance, faith, trust, go for it, all in, without looking',
      note: 'There is a step in the air where there should not be one. You find it by needing it.',
      does: (k) => `You can jump ${k > 0.6 ? 'twice' : 'once'} more in the air, but you fall harder.`,
      say: 'Do not look down to check. It only works if you do not check.',
      then: 'wings:glide',
      fx: (k) => ({ mods: { gravity: 1 + 0.3 * k, jump: 1 + 0.15 * k }, push: { hops: k > 0.6 ? 2 : 1 }, air: { feathers: 0.5 * k, sparks: 0.3 * k }, hear: { wind: 0.3 * k } }),
    },
  ], [
    ['There is a gap and you cannot see the other side. Do you jump?', ['I jump', 'I find another way', 'They go first']],
    ['You could leave all of it behind this minute. Do you?', ['I leave', 'I stay', 'I take one thing']],
  ]),

  family('stature', 'Stature', 'small, helpless, child, powerless, big, powerful, pride, important, giant, ego, belittled, superior', [
    {
      id: 'tiny',
      label: 'Made Small',
      keywords: 'small, helpless, child, powerless, belittled, ashamed, humble, insignificant, weak',
      note: 'The cave grows, or you do not. The ceiling goes up and up, and the pick is taller than it was.',
      does: 'You are knee high. Everything is further away and much bigger.',
      say: 'You remember being this size. People talked over your head then too.',
      then: 'name:called',
      fx: (k) => ({ mods: { speed: 1 - 0.2 * k, fov: 1 + 0.2 * k, reach: 1 - 0.3 * k }, view: { eye: -1.05 * k }, held: { size: 1 + 0.9 * k }, hear: { boom: k } }),
    },
    {
      id: 'towering',
      label: 'Made Large',
      keywords: 'big, powerful, pride, proud, giant, superior, better than them, in charge, tower over',
      note: 'You straighten up, and keep straightening. The cave is a cupboard you are standing in.',
      does: (k) => `You stand over the cave. Your stride is ${pct(0.4 * k)}% longer and each step lands hard.`,
      say: 'Something small is running away from your boots.',
      then: 'stature:tiny',
      fx: (k) => ({ mods: { speed: 1 + 0.4 * k, reach: 1 + 0.5 * k, fov: 1 - 0.15 * k }, view: { eye: 0.7 * k }, push: { stomp: k }, held: { size: 1 - 0.55 * k }, hear: { rumble: 0.3 * k } }),
    },
  ], [
    ['You could make them feel small with one sentence. Do you say it?', ['I say it', 'I swallow it', 'I already said it']],
    ['When were you last the smallest person in the room?', ['When I was young', 'Yesterday', 'Never']],
  ]),

  family('breath', 'Breath', 'breathing, air, suffocating, choking, gas, out of breath, relief, sigh, panic attack, second chance, fresh start', [
    {
      id: 'choking',
      label: 'Bad Air',
      keywords: 'choke, suffocate, cannot breathe, gas, panic, no air, strangle, stifled',
      note: 'The air goes thin and sweet, which is the worst thing air can do.',
      does: 'You cannot sprint, and your sight closes each time you run out of breath.',
      say: 'Smaller breaths. Smaller than that.',
      then: 'sleep:drowsy',
      fx: (k) => ({ mods: { speed: 1 - 0.15 * k }, push: { noSprint: 1 }, see: { gasp: k }, air: { smoke: k }, hear: { breath: k, muffle: 0.3 * k }, light: { sky: '#3a3a12' } }),
    },
    {
      id: 'secondwind',
      label: 'Second Wind',
      keywords: 'relief, breathe again, second chance, fresh start, recover, keep going, catch my breath',
      note: 'You had nothing left. Then you breathe in, and there is a whole other person in there.',
      does: (k) => `You run ${pct(0.45 * k)}% faster and have one more jump in the air.`,
      say: 'Your legs have stopped asking.',
      then: 'courage:brave',
      fx: (k) => ({ mods: { speed: 1 + 0.45 * k }, push: { hops: 1 }, air: { dust: 0.4 * k }, see: { bloom: 0.2 * k }, hear: { wind: 0.5 * k } }),
    },
  ], [
    ['There is one mask and the air is going. Whose face is it on?', ['Theirs', 'Mine', 'We take turns']],
    ['You have been given a second chance. What do you do with it?', ['The same thing', 'Something better', 'I waste it']],
  ]),

  family('hunger', 'Hunger', 'food, eating, starving, hungry, bread, sharing a meal, feast, rations, appetite, never satisfied', [
    {
      id: 'famine',
      label: 'Famine',
      keywords: 'starve, hungry, no food, empty stomach, go without, ration, skip meals, give up my food',
      note: 'Your stomach turns round and looks at you. The walls begin to look like bread.',
      does: (k) => `You dig ${pct(0.4 * k)}% slower and the room pinches in around you.`,
      say: 'You have been looking at your own belt for some time.',
      then: 'beast:jaws',
      fx: (k) => ({ mods: { mine: 1 - 0.4 * k, jump: 1 - 0.2 * k }, see: { pinch: k, grey: 0.3 * k }, view: { dolly: 0.06 * k }, hear: { growl: k } }),
    },
    {
      id: 'feast',
      label: 'Feast',
      keywords: 'eat, feast, food, share the meal, bread, full, feed them, dinner, cook',
      note: 'There is a table, for a second, with everyone at it. Then only the warmth is left.',
      does: (k) => `You are fed. You dig ${pct(0.6 * k)}% faster.`,
      say: 'Somebody saved you the end piece.',
      then: 'home:hearth',
      hp: (k) => Math.round(3 + 9 * k),
      fx: (k) => ({ mods: { mine: 1 + 0.6 * k, speed: 1 + 0.1 * k }, see: { bloom: 0.5 * k }, air: { motes: 0.5 * k }, hear: { fire: 0.6 * k }, light: { lamp: '#ffc46b' } }),
    },
  ], [
    ['There is half a loaf and four of you. How do you cut it?', ['In four', 'In three', 'I hide it']],
    ['You have enough now and you are still hungry. For what?', ['More', 'Company', 'I do not know']],
  ]),

  family('venom', 'Venom', 'poison, toxic, snake, bitter, deceitful, cure, antidote, venomous words, spite, tainted, medicine for poison', [
    {
      id: 'bite',
      label: 'Snakebite',
      keywords: 'poison, toxic, snake, betray, spite, bitter, venom, sting, nasty',
      note: 'Two small holes in the back of your hand. You did not feel it happen. You feel it now.',
      does: 'Poison turns the room and your own heart gets loud.',
      say: 'It is at your elbow. It is not in a hurry.',
      then: 'sleep:drowsy',
      hp: (k) => -Math.round(4 + 10 * k),
      fx: (k) => ({ mods: { speed: 1 - 0.15 * k }, see: { swirl: k, hue: 0.25 * k }, hear: { heart: k, muffle: 0.3 * k }, light: { sky: '#123a10' } }),
    },
    {
      id: 'antidote',
      label: 'Antidote',
      keywords: 'cure, antidote, clean, draw it out, get better, remedy, apologise, clear the air',
      note: 'It tastes like a coin. Then it reaches your fingers, one at a time, and gives them back.',
      does: 'The poison goes out of you, and your hands are steadier than before.',
      say: 'You sweat something green and do not look at it.',
      then: 'breath:secondwind',
      hp: (k) => Math.round(4 + 12 * k),
      fx: (k) => ({ mods: { sense: 1 + 0.15 * k, mine: 1 + 0.25 * k }, push: { steady: 1 }, see: { bloom: 0.3 * k }, air: { motes: 0.5 * k }, rock: { moss: 0.25 * k }, hear: { glass: 0.35 * k } }),
    },
  ], [
    ['There is poison in the cup and they have not noticed. Do you speak?', ['I speak', 'I watch', 'I drink it first']],
    ['What did somebody say to you that is still in your blood?', ['My father\'s words', 'A joke', 'Nothing stays']],
  ]),

  family('sleep', 'Sleep', 'tired, sleep, rest, bed, insomnia, awake, exhausted, nap, lie down, stay awake, keep watch', [
    {
      id: 'drowsy',
      label: 'Heavy Lids',
      keywords: 'sleep, tired, rest, lie down, close my eyes, exhausted, nap, give up for the night',
      note: 'Your eyelids come down like a shop front. You lift them. They come down again.',
      does: 'Your eyes keep closing, and your head drops each time they do.',
      say: 'Just for a minute, the floor says. It is quite a soft floor.',
      then: 'dream:reverie',
      fx: (k) => ({ mods: { speed: 1 - 0.15 * k, sense: 1 - 0.2 * k }, see: { lids: k }, view: { nod: k }, hear: { muffle: 0.5 * k, breath: 0.4 * k } }),
    },
    {
      id: 'wakeful',
      label: 'Lidless',
      keywords: 'awake, insomnia, cannot sleep, keep watch, stay up, alert, vigil all night, wide awake',
      note: 'You will not be sleeping. Your eyes have gone past tired and come out somewhere brighter.',
      does: (k) => `You see ${pct(0.3 * k)}% wider and cannot blink. Something keeps ringing.`,
      say: 'You have counted that crack in the wall four times now.',
      then: 'watchers:stare',
      fx: (k) => ({ mods: { fov: 1 + 0.3 * k, lamp: 1 + 0.4 * k, sense: 1 + 0.25 * k }, see: { poster: 0.5 * k, trails: 0.35 * k }, hear: { ring: 0.5 * k, clock: 0.5 * k } }),
    },
  ], [
    ['Somebody has to stay awake while the rest sleep. Who?', ['Me', 'Whoever lost the toss', 'Nobody. We all sleep']],
    ['What keeps you up when you ought to be asleep?', ['What I said', 'What I did not say', 'I sleep fine']],
  ]),

  family('drink', 'Drink', 'drunk, alcohol, whisky, party, celebrate, forget my troubles, hangover, beer, numb the pain, toast, pub', [
    {
      id: 'tipsy',
      label: 'One Too Many',
      keywords: 'drink, drunk, party, celebrate, whisky, beer, cheers, have fun, forget it all',
      note: 'The floor is a very good friend of yours and keeps coming up to say so.',
      does: 'You cannot walk straight, and there are two of most things.',
      say: 'You have just told the wall a secret.',
      then: 'laughter:carnival',
      fx: (k) => ({ mods: { jump: 1 + 0.15 * k }, push: { swerve: k }, see: { double: k, ripple: 0.25 * k }, view: { tilt: 3 * k }, hear: { musicbox: 0.5 * k } }),
    },
    {
      id: 'hangover',
      label: 'Morning After',
      keywords: 'hangover, regret it in the morning, headache, too much, sick of it, sober up, never again',
      note: 'All of it comes due at once, and it comes due behind your eyes.',
      does: 'Light hurts, sound hurts, and each step is a hammer.',
      say: 'Somebody is breathing very loudly. It is you.',
      then: 'bell:ringing',
      fx: (k) => ({ mods: { speed: 1 - 0.2 * k, lamp: 1 + 0.5 * k }, push: { stomp: 0.6 * k }, see: { glare: 0.7 * k, throb: k }, hear: { heart: 0.6 * k, ring: 0.4 * k } }),
    },
  ], [
    ['There is one bottle left and nobody knows you have it. What now?', ['I pour it out for all', 'I drink it', 'I keep it for later']],
    ['What are you trying to forget?', ['Him', 'Myself', 'I do not remember']],
  ]),

  family('labour', 'Labour', 'work, job, effort, duty, digging hard, lazy, quit, tired of working, shift, graft, boss, earning it', [
    {
      id: 'tireless',
      label: 'Tireless Arms',
      keywords: 'work hard, effort, keep digging, graft, duty, earn, do my job, get it done, finish',
      note: 'Your arms stop being tired. They stop being anything. They just go.',
      does: (k) => `You dig ${(1 + 1.6 * k).toFixed(1)} times as fast.`,
      say: 'You have been swinging for a while. You are not sure you told it to.',
      then: 'machine:clockwork',
      fx: (k) => ({ mods: { mine: 1 + 1.6 * k }, see: { film: 0.2 * k }, air: { sparks: 0.5 * k, dust: 0.4 * k }, hear: { machine: k } }),
    },
    {
      id: 'blunted',
      label: 'Blunt Pick',
      keywords: 'lazy, quit, give up, not my job, cannot be bothered, stop working, let someone else, strike',
      note: 'The point comes off your pick with a small sad noise, and the rock notices.',
      does: (k) => `Every block takes ${k > 0.75 ? 4 : k > 0.45 ? 3 : 2} blows.`,
      say: 'The rock has seen picks. It is not impressed.',
      then: 'rust:corroded',
      fx: (k) => ({ dig: { blows: k > 0.75 ? 4 : k > 0.45 ? 3 : 2 }, mods: { sense: 1 - 0.1 * k }, held: { size: 1 - 0.35 * k }, rock: { gloss: 0.4 * k }, hear: { clank: k } }),
    },
  ], [
    ['Your shift is over and the seam is not. Do you put the pick down?', ['I put it down', 'One more hour', 'I never stop']],
    ['Somebody else did the work and you were thanked. What did you say?', ['I told them', 'Thank you', 'Nothing']],
  ]),

  family('hands', 'Hands', 'clumsy, fumble, drop, hold, grip, hands shaking, left handed, mistake with my hands, dropped it, let it slip, touch', [
    {
      id: 'swapped',
      label: 'Wrong Hands',
      keywords: 'wrong hand, mixed up, left and right, awkward, other hand, not myself, switch sides',
      note: 'You look down and your hands are on the wrong arms. They seem happy about it.',
      does: 'Left is right and right is left when you step sideways. The pick has changed hands.',
      say: 'They have started to hold each other.',
      then: 'doubt:hesitant',
      fx: (k) => ({ push: { swap: 1 }, held: { left: 1, size: 1 + 0.15 * k }, see: { split: 0.15 * k }, mods: { mine: 1 - 0.1 * k }, hear: { clank: 0.3 * k } }),
    },
    {
      id: 'butterfingers',
      label: 'Butterfingers',
      keywords: 'drop, clumsy, fumble, slip, let go, could not hold, shaking hands, accident, broke it',
      note: 'Your grip goes. The pick turns in your hands like something that would rather be elsewhere.',
      does: (k) => `About ${pct(0.6 * k)}% of your swings miss.`,
      say: 'It was an accident. You say it again, in case that helps.',
      then: 'karma:recoil',
      fx: (k) => ({ dig: { miss: 0.6 * k }, held: { loose: k }, see: { ripple: 0.3 * k }, view: { shake: 0.06 * k }, hear: { clank: 0.7 * k } }),
    },
  ], [
    ['You had hold of them and your hand opened. Did you mean it to?', ['No', 'Partly', 'Yes']],
    ['Look at your hands. What is the worst thing they have done?', ['Nothing', 'They let go', 'They held on']],
  ]),

  family('chains', 'Chains', 'prison, prisoner, captive, slave, trapped by someone, set free, release, escape captivity, shackles, locked up, no choice', [
    {
      id: 'shackled',
      label: 'Shackled',
      keywords: 'captive, chained, no choice, locked up, lock them up, forced, slave, trapped, tie him up, obey',
      note: 'Iron closes on both ankles. Your steps are measured out for you now.',
      does: 'You walk in short steps, cannot sprint, and the chain yanks you up short.',
      say: 'There is a number on the cuff. It is your age.',
      then: 'chains:loosed',
      fx: (k) => ({ mods: { jump: 1 - 0.35 * k, speed: 1 - 0.15 * k }, push: { noSprint: 1, yank: k }, see: { bars: k }, hear: { chain: k } }),
    },
    {
      id: 'loosed',
      label: 'Loosed',
      keywords: 'free, release, let them go, let the prisoner go, set free, escape, break the chains, liberate, unlock, no master',
      note: 'The iron opens by itself. Your legs do not believe it at first, and then they do.',
      does: (k) => `Nothing holds you. You run ${pct(0.5 * k)}% faster and jump ${pct(0.35 * k)}% higher.`,
      say: 'The marks will be there for a while.',
      then: 'wings:leap',
      fx: (k) => ({ mods: { speed: 1 + 0.5 * k, jump: 1 + 0.35 * k }, push: { steady: 1 }, air: { dust: 0.4 * k }, hear: { wind: 0.4 * k }, view: { dolly: 0.03 * k } }),
    },
  ], [
    ['The key is in your hand and the cell is not yours. Do you turn it?', ['I turn it', 'I ask why first', 'I keep the key']],
    ['Who told you that you had no choice?', ['They did', 'I did', 'Nobody. I chose']],
  ]),

  family('rage', 'Rage', 'anger, furious, rage, revenge, hate, smash, violence, hit them, vengeance, temper, destroy everything', [
    {
      id: 'fury',
      label: 'Open Fury',
      keywords: 'angry, rage, smash, hit, destroy, revenge, kill, furious, break everything, hate',
      note: 'It goes off behind your eyes, and your arms are suddenly the size of the problem.',
      does: (k) => `Each swing smashes ${k > 0.75 ? 'everything around the block you hit' : 'the blocks beside the one you hit'}.`,
      say: 'You have bitten your own lip. It can wait.',
      then: 'rage:seething',
      fx: (k) => ({ dig: { blast: k > 0.75 ? 2 : 1 }, mods: { mine: 1 + 0.3 * k, speed: 1 + 0.15 * k }, see: { blood: k }, view: { shake: 0.1 * k }, held: { size: 1 + 0.5 * k }, hear: { heart: 0.8 * k, rumble: 0.4 * k }, light: { sky: '#5a0400' } }),
    },
    {
      id: 'seething',
      label: 'Banked Anger',
      keywords: 'seething, grudge, resentment, bottled anger, calm but angry, wait for revenge, never forgive, simmer',
      note: 'You keep it in. It goes round and round in there, looking for the door.',
      does: 'The walls glow from inside and your sight jumps with your pulse.',
      say: 'You are being very calm. Everyone has noticed.',
      then: 'rage:fury',
      fx: (k) => ({ mods: { mine: 1 + 0.2 * k, sense: 1 + 0.15 * k }, see: { throb: k, haze: 0.4 * k }, rock: { hot: 0.8 * k }, air: { embers: 0.4 * k }, hear: { heart: k, drone: 0.5 * k } }),
    },
  ], [
    ['The one who did it is in front of you and there are no witnesses. What now?', ['I hurt them', 'I let them go', 'I make them talk']],
    ['How long have you been angry?', ['All my life', 'Since today', 'I am not angry']],
  ]),

  family('doubt', 'Doubt', 'doubt, unsure, hesitate, undecided, maybe, certain, confident, sure of myself, make up my mind, second guess, I do not know', [
    {
      id: 'hesitant',
      label: 'Second Thoughts',
      keywords: 'maybe, unsure, hesitate, do not know, doubt, cannot decide, it depends, perhaps, not sure',
      note: 'Between deciding to step and stepping, somebody has put a small empty room.',
      does: (k) => `Your legs obey about ${(0.15 + 0.35 * k).toFixed(1)} seconds late.`,
      say: 'You were going to do something. So was I.',
      then: 'doubt:certain',
      fx: (k) => ({ push: { lag: 0.15 + 0.35 * k }, see: { trails: 0.5 * k, double: 0.3 * k }, hear: { clock: 0.7 * k } }),
    },
    {
      id: 'certain',
      label: 'Certainty',
      keywords: 'certain, sure, definitely, no doubt, confident, I know, always, decided, without question',
      note: 'The doubt goes out like a lamp, and what it was hiding turns out to be a straight line.',
      does: (k) => `You stop dead and start at once. You dig ${pct(0.35 * k)}% faster.`,
      say: 'You could be wrong. It does not feel like it.',
      then: 'obsession:fixed',
      fx: (k) => ({ mods: { grip: 1 + 2.5 * k, mine: 1 + 0.35 * k, speed: 1 + 0.15 * k }, push: { steady: 1 }, see: { poster: 0.35 * k }, rock: { grid: 0.4 * k }, hear: { hum: 0.35 * k } }),
    },
  ], [
    ['Two tunnels, and the crew is waiting on your word. Which?', ['Left', 'Right', 'I do not know']],
    ['What are you completely certain of?', ['Nothing', 'That I was right', 'That I will die here']],
  ]),
];
