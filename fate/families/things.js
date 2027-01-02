// Things: candles, doors, coins, songs, and whatever is further down.

import { family, pct } from './build.js';

export const THINGS = [
  family('vigil', 'Vigil', 'prayer, pray, hope, faith, candle, remember the dead, wait for them, church, religion, light a candle, lose faith, blessing', [
    {
      id: 'candles',
      label: 'Candlelight',
      keywords: 'pray, hope, faith, candle, wait for them, bless, keep a light on, believe, remember them',
      note: 'Small flames come up on the ledges, one after another, as though somebody were walking ahead with a taper.',
      does: (k) => `Candles burn around you and light ${pct(0.35 * k)}% more of the cave.`,
      say: 'There is one unlit at the end. Nobody mentions it.',
      then: 'sin:halo',
      fx: (k) => ({ props: { candle: k }, mods: { lamp: 1 + 0.35 * k }, air: { motes: 0.5 * k }, hear: { choir: k }, light: { lamp: '#ffcf87', flicker: 0.3 * k } }),
    },
    {
      id: 'snuffed',
      label: 'Snuffed',
      keywords: 'lost faith, no hope, stop praying, god is not listening, give up on, hopeless, blow it out, do not believe',
      note: 'They go out in order, towards you, and the last one waits until you are looking at it.',
      does: (k) => `The lights go out and smoke hangs where they were. Your lamp drops ${pct(0.7 * k)}%.`,
      say: 'You can still see where each of them was.',
      then: 'echo:sonar',
      fx: (k) => ({ mods: { lamp: 1 - 0.7 * k }, light: { dim: 0.7 * k }, air: { smoke: 0.7 * k }, hear: { hush: 0.5 * k, choir: 0.15 * k } }),
    },
  ], [
    ['You asked for something and heard nothing. Do you ask again?', ['Every night', 'No', 'I ask somebody else']],
    ['Who do you keep a light on for?', ['Someone late', 'Someone gone', 'Myself']],
  ]),

  family('grave', 'Grave', 'death, dead body, bury, funeral, grave, bones, corpse, cemetery, respect the dead, leave the body, rob a grave, rest in peace', [
    {
      id: 'headstones',
      label: 'Graveyard Shift',
      keywords: 'bury, funeral, grave, rest in peace, respect, lay to rest, cemetery, say a few words',
      note: 'Stones come up out of the floor, neat and grey and in rows. There is a space at the end.',
      does: 'Headstones stand around you and mist lies along the floor.',
      say: 'You know the handwriting.',
      then: 'vigil:candles',
      fx: (k) => ({ props: { grave: k }, world: { mist: k }, see: { grey: 0.55 * k }, hear: { bell: 0.6 * k, wind: 0.4 * k }, mods: { speed: 1 - 0.1 * k } }),
    },
    {
      id: 'unburied',
      label: 'Unburied',
      keywords: 'corpse, leave the body, bones, skeleton, rob the dead, take from the body, step over them, rot where they fell',
      note: 'You left them where they were. They did not stay where they were.',
      does: 'Bones cover the floor and turn under your boots.',
      say: 'That one still has his lamp on.',
      then: 'haunt:haunted',
      fx: (k) => ({ props: { bone: k }, push: { stumble: 0.45 * k }, rock: { ash: 0.4 * k }, hear: { bones: k, wind: 0.3 * k }, light: { flicker: 0.3 * k } }),
    },
  ], [
    ['There is a body in the seam, and the best ore is under it. What do you do?', ['I move him with care', 'I dig round him', 'I dig']],
    ['Nobody is coming to bury them. How long do you spend?', ['As long as it takes', 'A minute', 'I walk on']],
  ]),

  family('hoard', 'Hoard', 'gold, rich, wealth, treasure, jewels, hoard, money, king, fake gold, fool, counterfeit, glitter, luxury, lottery', [
    {
      id: 'gilded',
      label: 'Gilded',
      keywords: 'gold, rich, wealth, treasure, king, millionaire, hoard, all mine, luxury, crown',
      note: 'You touch the wall and it goes to gold under your hand, and then it keeps going.',
      does: (k) => `Everything turns to gold, and gold is heavy. You jump ${pct(0.45 * k)}% lower.`,
      say: 'You are thirsty. The water has gone hard.',
      then: 'debt:owing',
      fx: (k) => ({ rock: { gilt: k }, props: { coin: k }, mods: { jump: 1 - 0.45 * k, gravity: 1 + 0.4 * k }, air: { motes: k }, see: { bloom: 0.5 * k }, hear: { coins: k }, light: { lamp: '#ffd873' } }),
    },
    {
      id: 'counterfeit',
      label: 'Fool\'s Gold',
      keywords: 'fake, counterfeit, fool, trick them, worthless, cheat, glitter, con, looks real, too good to be true',
      note: 'There is ore in every wall. You have never seen so much. You have never been so lucky.',
      does: 'All of the rock looks like ore. Most of it is lying.',
      say: 'Bite it. Go on. That is how you tell.',
      then: 'secret:buried',
      fx: (k) => ({ rock: { fools: 1, gilt: 0.2 * k }, air: { motes: 0.5 * k }, hear: { coins: 0.6 * k }, mods: { mine: 1 + 0.3 * k } }),
    },
  ], [
    ['You have found enough to never work again. What do you tell the crew?', ['Everything', 'Half of it', 'That the seam is dry']],
    ['It is worthless and they think it is gold. Do you sell it to them?', ['I sell it', 'I tell them', 'I give it away']],
  ]),

  family('compass', 'Compass', 'lost, direction, map, find the way, guide, path, compass, north, which way, wander, navigate, lead them out, astray', [
    {
      id: 'truenorth',
      label: 'The Guide',
      keywords: 'guide, map, find the way, lead them, path, direction, show me, follow the light, know the way',
      note: 'A small blue light comes up out of the floor and waits to see whether you will follow.',
      does: 'A light leads you to the nearest ore.',
      say: 'It goes a little way, and comes back for you.',
      then: 'company:companion',
      fx: (k) => ({ beings: { wisp: k }, mods: { speed: 1 + 0.1 * k, gloom: 1 + 0.2 * k }, air: { motes: 0.3 * k }, hear: { glass: 0.4 * k } }),
    },
    {
      id: 'astray',
      label: 'Led Astray',
      keywords: 'lost, wander, wrong way, astray, no idea where, confused, led them wrong, mislead, no map',
      note: 'A small red light comes up out of the floor and is very keen that you should follow.',
      does: 'A light leads you away from the ore, and straight lines bend under you.',
      say: 'You have passed that rock. You have passed it from the other side.',
      then: 'absence:lapse',
      fx: (k) => ({ beings: { wisp: -k }, push: { swerve: 0.6 * k }, mods: { gloom: 1 - 0.3 * k }, view: { drift: 0.3 * k }, hear: { radio: 0.4 * k } }),
    },
  ], [
    ['You are lost and they think you know the way. Do you tell them?', ['I tell them', 'I keep walking', 'I ask one of them']],
    ['Which way is home from here?', ['Up', 'Back', 'I have forgotten']],
  ]),

  family('song', 'Song', 'music, song, sing, dance, melody, hum, tune, play an instrument, lullaby, rhythm, whistle, funeral song, choir', [
    {
      id: 'musicbox',
      label: 'Music Box',
      keywords: 'sing, song, dance, hum, tune, whistle, music, lullaby, play',
      note: 'A small bright tune starts up inside the rock, slightly too slow, and you know all of it.',
      does: 'The cave plays. Every block you break adds a note to the tune.',
      say: 'There is a second verse. You would rather not.',
      then: 'laughter:carnival',
      fx: (k) => ({ hear: { musicbox: k }, air: { notes: k }, dig: { chime: 1 }, mods: { jump: 1 + 0.15 * k, mine: 1 + 0.3 * k }, rock: { rainbow: 0.35 * k } }),
    },
    {
      id: 'dirge',
      label: 'Dirge',
      keywords: 'sad song, funeral music, slow, mourning, low voice, hymn, sing for the dead, last song',
      note: 'Men are singing, a long way down, in a language made of vowels. They have been singing for some time.',
      does: (k) => `The singing drags at you. You walk ${pct(0.3 * k)}% slower and the walls sway in time.`,
      say: 'You find that you know the bass part.',
      then: 'grave:headstones',
      fx: (k) => ({ hear: { dirge: k }, rock: { wave: k }, mods: { speed: 1 - 0.3 * k }, see: { grey: 0.35 * k }, view: { tilt: 1.5 * k } }),
    },
  ], [
    ['They are frightened and it is dark. Do you sing to them?', ['I sing', 'I tell them to be quiet', 'I cannot sing']],
    ['There is a tune you cannot get rid of. Who taught it to you?', ['My mother', 'A stranger', 'The cave']],
  ]),

  family('bell', 'Bell', 'bell, ringing, alarm, deaf, loud noise, tolling, last call, time is up, ears, shout, explosion noise, church bell', [
    {
      id: 'toll',
      label: 'The Great Bell',
      keywords: 'bell, toll, alarm, ring it, call everyone, time is up, announce, sound the alarm',
      note: 'Somewhere under you there is a bell the size of a house. Somebody has just leaned on it.',
      does: 'Each time the bell rings, a wave goes through the rock and through you.',
      say: 'That was four. Or it was always going to be five.',
      then: 'bell:ringing',
      fx: (k) => ({ hear: { toll: k }, see: { shock: k }, rock: { rings: 0.6 * k }, view: { jolt: 0.4 * k } }),
    },
    {
      id: 'ringing',
      label: 'Ringing Ears',
      keywords: 'deaf, ears ringing, too loud, cannot hear, deafened, explosion, do not listen, block it out',
      note: 'There is one note left in the world and it is inside your head.',
      does: 'A high note covers everything, and your sight hums along with it.',
      say: 'Somebody is talking to you. Look at their mouth.',
      then: 'canary:hush',
      fx: (k) => ({ hear: { ring: k, muffle: 0.9 * k }, see: { hum: k }, mods: { sense: 1 - 0.15 * k } }),
    },
  ], [
    ['You rang the alarm and there was no fire. What do you tell them?', ['That I was wrong', 'That it is coming', 'That it was not me']],
    ['Somebody is shouting and you cannot make it out. Do you go closer?', ['I go closer', 'I wave', 'I pretend I heard']],
  ]),

  family('ink', 'Ink', 'write, letter, story, book, sign, contract, signature, note, draw, paper, diary, history, edit, lie on paper, ink', [
    {
      id: 'sketch',
      label: 'Pen and Ink',
      keywords: 'write it down, draw, story, book, diary, letter, tell the story, record, history',
      note: 'A pen goes round everything, quickly, as if whoever holds it is afraid of losing the light.',
      does: 'The cave becomes a drawing of itself.',
      say: 'They have got your nose wrong.',
      then: 'memory:sepia',
      fx: (k) => ({ see: { ink: k, film: 0.15 * k }, hear: { scratch: k }, mods: { gloom: 1 + 0.25 * k } }),
    },
    {
      id: 'blot',
      label: 'Spilled Ink',
      keywords: 'sign, contract, cross out, destroy the evidence, burn the letter, forge, blot, erase it, tear it up, redact',
      note: 'Somebody has knocked the bottle over. It runs towards you across whatever you are looking at.',
      does: 'Black ink spreads over your sight and drips.',
      say: 'Your name was under there somewhere.',
      then: 'name:nameless',
      fx: (k) => ({ see: { blots: k, grey: 0.25 * k }, air: { drips: 0.5 * k }, hud: { scramble: 0.5 * k }, hear: { scratch: 0.5 * k, mud: 0.3 * k } }),
    },
  ], [
    ['You may write one letter and only one will be delivered. Who gets it?', ['Someone I hurt', 'Someone I love', 'I send it blank']],
    ['You signed it without reading it. What did you agree to?', ['Everything', 'To stay', 'I would sign it again']],
  ]),

  family('game', 'Game', 'game, play, rules, cheat, win, lose, score, video game, level, fun, not serious, points, respawn, pretend', [
    {
      id: 'blocks',
      label: 'Fewer Pixels',
      keywords: 'game, video game, level, score, win, points, respawn, player, high score, play to win',
      note: 'The cave remembers that it is made of squares and stops trying to hide it.',
      does: 'The world drops to big square dots, and everything you hit beeps.',
      say: 'Insert coin. You pat your pockets.',
      then: 'game:palette',
      fx: (k) => ({ see: { pixel: k }, dig: { beep: 1 }, mods: { jump: 1 + 0.35 * k, grip: 1 + k }, hear: { chip: k } }),
    },
    {
      id: 'palette',
      label: 'Four Colours',
      keywords: 'cheat, lose, rules, not fair, break the rules, unfair, bored of this, quit the game, old game',
      note: 'The cave has been told it may only have four colours. It picks the ones you like least.',
      does: 'You see in four flat colours and a lot of dots.',
      say: 'Level two, it says. It looks exactly like level one.',
      then: 'machine:terminal',
      fx: (k) => ({ see: { dither: k }, mods: { time: 1 + 0.12 * k }, hear: { chip: 0.8 * k, pitch: 0.25 * k } }),
    },
  ], [
    ['You can cheat and nobody will ever know. Do you?', ['I cheat', 'I would know', 'Everybody else is']],
    ['If this were only a game, what would you do next?', ['Something cruel', 'The same', 'Put it down']],
  ]),

  family('door', 'Door', 'door, open, close, key, way out, opportunity, locked, threshold, enter, exit, shut them out, let them in, knock', [
    {
      id: 'ajar',
      label: 'Doors',
      keywords: 'open the door, way out, let them in, opportunity, key, enter, go through, unlock, try the handle',
      note: 'There are doors standing about in the cave, in their frames, in nothing. They are all ajar.',
      does: 'Doors stand around you. Walk through one and you come out of another.',
      say: 'Somebody on the other side is being very quiet.',
      then: 'absence:skip',
      fx: (k) => ({ props: { door: k }, hear: { creak: 0.7 * k, wind: 0.25 * k }, mods: { lamp: 1 + 0.15 * k } }),
    },
    {
      id: 'shut',
      label: 'Shut',
      keywords: 'close the door, lock it, shut them out, seal it, no way out, locked in, bar the door, keep them out',
      note: 'All the doors shut, one after another, and the last one is the one behind you.',
      does: (k) => `The cave closes in. You see ${pct(0.5 * k)}% less far through a narrow slot.`,
      say: 'It was not locked. It is now.',
      then: 'chains:shackled',
      fx: (k) => ({ see: { slot: k }, mods: { gloom: 1 - 0.5 * k, fov: 1 - 0.15 * k }, hear: { thud: k, muffle: 0.3 * k } }),
    },
  ], [
    ['Somebody is knocking and you know who it is. Do you open it?', ['I open it', 'I hold it shut', 'I ask what they want']],
    ['There is one key and a hundred doors. Where do you start?', ['The nearest', 'The one I am told not to', 'I sit down']],
  ]),

  family('chance', 'Chance', 'luck, gamble, bet, risk, coin toss, dice, random, chance, odds, lucky, unlucky, flip a coin, take a chance', [
    {
      id: 'lucky',
      label: 'Lucky Streak',
      keywords: 'lucky, bet, gamble, risk it, flip a coin, take a chance, roll the dice, win, try my luck',
      note: 'The cave flips a coin and lets you see it land. It is smiling. Coins do not, generally.',
      does: 'Every few seconds you are given something: speed, height, reach, or quick hands.',
      say: null,
      then: 'chance:unlucky',
      fx: (k) => ({ push: { chance: k }, air: { confetti: 0.3 * k, motes: 0.4 * k }, hear: { coins: 0.6 * k } }),
    },
    {
      id: 'unlucky',
      label: 'Snake Eyes',
      keywords: 'unlucky, lose, bad luck, random, could be anyone, draw straws, leave it to chance, jinx, cursed luck',
      note: 'Two dice roll out of the dark and stop against your boot. You knew before you looked.',
      does: 'Every few seconds something is taken: speed, height, reach, or your footing.',
      say: null,
      then: 'chance:lucky',
      fx: (k) => ({ push: { chance: -k }, air: { ash: 0.6 * k }, see: { grey: 0.45 * k }, hear: { bones: 0.6 * k } }),
    },
  ], [
    ['Heads they live, tails you do. Do you toss it?', ['I toss it', 'I do not toss', 'I check the coin']],
    ['You have been lucky so far. Who paid for it?', ['Nobody', 'Someone else', 'I have not been lucky']],
  ]),

  family('debt', 'Debt', 'debt, owe, pay back, price, bargain, deal, trade, loan, repay, settle up, cost of it, interest, borrow, favour', [
    {
      id: 'owing',
      label: 'Owing',
      keywords: 'owe, debt, borrow, loan, price, deal, bargain, trade, favour, what will it cost, on credit',
      note: 'Every stone you take out of the wall is written down somewhere, and the book goes in your pack.',
      does: 'Each block you break makes you heavier and slower until this is over.',
      say: 'There is interest. There was always going to be interest.',
      then: 'debt:settled',
      fx: (k) => ({ push: { ledger: k }, rock: { rust: 0.5 * k }, air: { letters: 0.5 * k }, hear: { coins: 0.5 * k, scratch: 0.5 * k }, see: { grey: 0.2 * k } }),
    },
    {
      id: 'settled',
      label: 'Settled Up',
      keywords: 'pay back, repay, settle, clear my debts, give it back, return what I took, square, make good',
      note: 'You put it down, all of it, in front of whoever it belonged to. Your hands come up by themselves.',
      does: 'Each block you break makes you lighter and quicker until this is over.',
      say: 'Paid, somebody writes, and draws a line under it.',
      then: 'wings:leap',
      fx: (k) => ({ push: { ledger: -k }, air: { motes: 0.5 * k }, see: { bloom: 0.3 * k }, hear: { coins: 0.7 * k, glass: 0.3 * k } }),
    },
  ], [
    ['They saved your life and now they want something. Is it too much?', ['Nothing is too much', 'It is too much', 'I never asked them to']],
    ['What do you owe that you will never pay?', ['Money', 'An explanation', 'Nothing']],
  ]),

  family('seam', 'Seam', 'seam, vein, ore, dig it all, more, enough, rich seam, strip it, leave some, find more, mother lode, mining everything', [
    {
      id: 'motherlode',
      label: 'Mother Lode',
      keywords: 'dig it all, every last bit, more, strip it, mother lode, rich seam, take everything, whole vein',
      note: 'You put the point in, and the whole seam comes away at once, as if it had been holding its breath.',
      does: (k) => `Hit ore and up to ${Math.round(2 + 4 * k)} pieces touching it come with it.`,
      say: 'The hole it leaves is the shape of something.',
      then: 'hoard:gilded',
      fx: (k) => ({ dig: { vein: Math.round(2 + 4 * k) }, rock: { seen: 0.55 * k }, hear: { coins: 0.5 * k, hum: 0.5 * k }, mods: { mine: 1 + 0.3 * k } }),
    },
    {
      id: 'barren',
      label: 'Barren Ground',
      keywords: 'leave it, enough, leave some, do not need it, walk away from the ore, empty, nothing left to take, conserve',
      note: 'The shine goes out of the walls. You said you could leave it, and the cave would like to see.',
      does: 'Ore stops shining and the rock turns pale and dead.',
      say: 'It is only stone. It was only ever stone.',
      then: 'stillness:statue',
      fx: (k) => ({ rock: { ash: 0.8 * k, buried: 1 }, mods: { speed: 1 + 0.2 * k, jump: 1 + 0.2 * k }, air: { dust: 0.4 * k }, hear: { wind: 0.4 * k } }),
    },
  ], [
    ['The seam goes on under somebody else\'s claim. Do you stop at the line?', ['I stop', 'I keep digging', 'I move the line']],
    ['You have all you can carry and there is more. What do you put down?', ['My lamp', 'My water', 'I leave the rest']],
  ]),

  family('temptation', 'Temptation', 'tempted, desire, want it, crave, resist, give in, lust, temptation, irresistible, self control, abstain, just one', [
    {
      id: 'lured',
      label: 'The Pull',
      keywords: 'tempted, want, crave, give in, cannot resist, desire, just one, irresistible, lust',
      note: 'Something in the rock has hold of the front of your shirt, gently, the way a friend would.',
      does: 'You are dragged towards the nearest ore, and your eyes go with you.',
      say: 'You can stop whenever you like. It agrees with you.',
      then: 'obsession:fixed',
      fx: (k) => ({ push: { lure: 2.6 * k }, see: { gold: 0.6 * k }, hear: { hum: 0.7 * k, heart: 0.3 * k }, rock: { seen: 0.3 * k } }),
    },
    {
      id: 'refused',
      label: 'Refusal',
      keywords: 'resist, refuse, say no, self control, abstain, turn it down, walk past it, do not want it',
      note: 'You said no. The ore hears you, and it takes it personally.',
      does: 'You are pushed away from ore, but everything else is easier.',
      say: 'It turns its back on you. Ore has a back, it turns out.',
      then: 'seam:barren',
      fx: (k) => ({ push: { lure: -2.2 * k }, mods: { speed: 1 + 0.25 * k, lamp: 1 + 0.4 * k, jump: 1 + 0.2 * k }, see: { halo: 0.35 * k }, hear: { choir: 0.3 * k } }),
    },
  ], [
    ['Nobody is looking and it is right there. Do you take it?', ['I take it', 'I walk on', 'I come back later']],
    ['What do you say no to every day?', ['A drink', 'A person', 'Nothing']],
  ]),

  family('laughter', 'Laughter', 'joke, funny, laugh, silly, humour, ridiculous, banana, lol, haha, clown, nonsense, prank, taking the mickey', [
    {
      id: 'carnival',
      label: 'Carnival',
      keywords: 'joke, funny, laugh, silly, clown, party, haha, lol, ridiculous, circus, fun',
      note: 'A barrel organ starts up. Somebody has hung paper in the tunnel, and somebody is throwing more of it.',
      does: 'Paper flies, the colours spin, and you bounce.',
      say: 'Everybody is having a lovely time. Count them.',
      then: 'laughter:hiccups',
      fx: (k) => ({ air: { confetti: k }, see: { hue: k, bulge: 0.35 * k }, rock: { rainbow: 0.5 * k }, push: { bounce: 0.35 * k }, hear: { organ: k } }),
    },
    {
      id: 'hiccups',
      label: 'Hiccups',
      keywords: 'nonsense, prank, mess around, burp, fart, banana, random, whatever, taking the mickey, daft',
      note: 'You laughed, and now something small is stuck in your chest and wants to get out at intervals.',
      does: (k) => `You hiccup every few seconds, and each one throws you ${k > 0.6 ? 'well ' : ''}off the floor.`,
      say: 'Hold your breath. No, longer.',
      then: 'karma:rebound',
      fx: (k) => ({ push: { hiccup: k }, air: { bubbles: 0.8 * k }, view: { shake: 0.04 * k }, hear: { boing: 0.6 * k } }),
    },
  ], [
    ['You made a joke at the wrong moment. Did anybody laugh?', ['Somebody did', 'Only me', 'It was the right moment']],
    ['What is so funny?', ['You are', 'Nothing', 'All of it']],
  ]),

  family('abyss', 'Abyss', 'deeper, bottom, go down, descend, deep, unknown, depth, abyss, how far down, pressure, what is down there, curious', [
    {
      id: 'lanternfish',
      label: 'The Deep Lights',
      keywords: 'deeper, go down, descend, curious, unknown, what is down there, keep going down, explore, bottom',
      note: 'Your lamp goes out, and it does not matter, because down here things bring their own.',
      does: (k) => `Your lamp drops ${pct(0.8 * k)}%. Things that glow drift past and light your way.`,
      say: 'That one was not a light. It was holding one.',
      then: 'abyss:pressure',
      fx: (k) => ({ mods: { lamp: 1 - 0.8 * k, gravity: 1 - 0.25 * k }, beings: { jelly: k }, air: { plankton: k }, rock: { stars: 0.45 * k }, hear: { whale: k, muffle: 0.3 * k }, light: { sky: '#020a18', dim: 0.6 * k } }),
    },
    {
      id: 'pressure',
      label: 'Depth',
      keywords: 'pressure, crushing, too deep, cannot go further, weight of it all, stress, strain, bottom of the sea',
      note: 'All of the rock above you remembers that it is above you.',
      does: (k) => `The walls lean in and your bones hum. You are ${pct(0.7 * k)}% heavier.`,
      say: 'Something in the roof goes tick.',
      then: 'collapse:cavein',
      fx: (k) => ({ mods: { gravity: 1 + 0.7 * k, gloom: 1 - 0.3 * k, fov: 1 - 0.12 * k }, see: { bulge: -0.7 * k, throb: 0.35 * k }, rock: { breathe: 0.7 * k }, hear: { creak: k, whale: 0.5 * k, muffle: 0.5 * k } }),
    },
  ], [
    ['There is something at the bottom. Do you want to know what?', ['I want to know', 'Leave it there', 'It already knows me']],
    ['How deep would you go for an answer?', ['All the way', 'As far as the light', 'This is deep enough']],
  ]),
];
