// Other people, living and otherwise, and the things that hunt them.

import { family, pct } from './build.js';

export const PEOPLE = [
  family('company', 'Company', 'alone, lonely, company, friend, together, with someone, by myself, companion, stay together, walk with me, solitude', [
    {
      id: 'companion',
      label: 'The Other Lamp',
      keywords: 'together, friend, company, not alone, stay with, walk with, help each other, team',
      note: 'A second lamp comes round the corner and falls in beside you. Nobody is holding it.',
      does: (k) => `A lantern walks with you and lights ${pct(0.6 * k)}% more of the cave.`,
      say: 'It waits for you when you stop.',
      then: 'kin:twin',
      fx: (k) => ({ beings: { lantern: k }, mods: { lamp: 1 + 0.3 * k, speed: 1 + 0.08 * k }, hear: { steps: 0.6 * k, fire: 0.25 * k } }),
    },
    {
      id: 'follower',
      label: 'Second Footsteps',
      keywords: 'alone, lonely, by myself, nobody, on my own, leave me alone, do not need anyone, solitary',
      note: 'You count your steps, and there are too many of them.',
      does: 'Somebody walks behind you. They stop when you turn round.',
      say: 'They are wearing your boots. You can tell by the left one.',
      then: 'haunt:haunted',
      fx: (k) => ({ beings: { follower: k }, hear: { steps: k }, mods: { lamp: 1 - 0.3 * k, gloom: 1 - 0.2 * k } }),
    },
  ], [
    ['You could go faster without them. Do you?', ['I go alone', 'I stay with them', 'I carry them']],
    ['Somebody is walking behind you. Do you slow down?', ['I slow down', 'I speed up', 'I turn round']],
  ]),

  family('kin', 'Kin', 'brother, sister, twin, sibling, blood relative, family member, same as me, divided, torn between two people, split, share', [
    {
      id: 'twin',
      label: 'Twin',
      keywords: 'brother, sister, twin, sibling, same as me, just like me, blood, one of us',
      note: 'There is another miner down here with your walk. They do everything you do, the other way round.',
      does: 'Your twin walks the far side of the cave and copies every step you take.',
      say: 'They raise a hand. You had not decided to yet.',
      then: 'kin:divided',
      fx: (k) => ({ beings: { twin: k }, hear: { steps: 0.5 * k, choir: 0.2 * k }, mods: { mine: 1 + 0.3 * k } }),
    },
    {
      id: 'divided',
      label: 'Divided',
      keywords: 'torn, both, cannot choose, split, half, two sides, between them, share equally, divide',
      note: 'You could not choose, so the cave has cut you down the middle and given you both halves.',
      does: 'You see the same tunnel twice, side by side.',
      say: 'The one on the left is slower. Do not tell it.',
      then: 'doubt:hesitant',
      fx: (k) => ({ see: { halves: k }, mods: { fov: 1 + 0.15 * k }, hear: { repeats: 0.5 * k } }),
    },
  ], [
    ['Your brother did it and you know he did. What do you tell them?', ['The truth', 'That it was me', 'Nothing']],
    ['Two of them are hanging on and you have two hands. What if one slips?', ['I hold the other', 'I let both go', 'I go with them']],
  ]),

  family('heart', 'Heart', 'love, heart, wife, husband, girlfriend, boyfriend, partner, romance, heartbreak, broken heart, marry, kiss, in love', [
    {
      id: 'beating',
      label: 'Full Heart',
      keywords: 'love, in love, wife, husband, partner, adore, for love, marry, heart, kiss',
      note: 'The whole cave takes one beat, then another. It has your rhythm exactly.',
      does: (k) => `The cave beats like a heart and carries you. You walk ${pct(0.25 * k)}% faster.`,
      say: 'You would know those footsteps anywhere. They are not here.',
      then: 'heart:broken',
      hp: (k) => Math.round(2 + 6 * k),
      fx: (k) => ({ rock: { breathe: k }, see: { throb: 0.6 * k, bloom: 0.5 * k }, view: { dolly: 0.05 * k }, mods: { speed: 1 + 0.25 * k }, air: { petals: 0.5 * k }, hear: { heart: k }, light: { lamp: '#ff9a9a' } }),
    },
    {
      id: 'broken',
      label: 'Broken Heart',
      keywords: 'heartbreak, broke up, left me, divorce, do not love them, unloved, broken, betrayed by a lover, cheated',
      note: 'It goes down the middle with a sound you feel in your teeth, and the halves do not go back.',
      does: 'Your sight is torn in two and the halves slide past each other.',
      say: 'You have kept the key. It does not open anything now.',
      then: 'grief:weeping',
      fx: (k) => ({ see: { rift: k, grey: 0.35 * k }, mods: { speed: 1 - 0.15 * k, jump: 1 - 0.15 * k }, hear: { heart: 0.5 * k, glass: 0.4 * k } }),
    },
  ], [
    ['They love you and you do not love them. Do you say so?', ['I say so', 'I let them hope', 'I leave']],
    ['Who did you think of just now?', ['Someone I love', 'Someone I lost', 'Nobody']],
  ]),

  family('home', 'Home', 'home, family, mother, father, house, hearth, go home, belong, children, kitchen, homesick, miss home, my own bed', [
    {
      id: 'hearth',
      label: 'Hearth',
      keywords: 'home, family, mother, kids, warm house, belong, kitchen, fireside, come home, safe',
      note: 'Somebody has lit a fire in a grate that is not there. You can smell supper.',
      does: 'The cave turns warm and close, and it lets you heal a little.',
      say: 'Wipe your feet, says nobody.',
      then: 'hunger:feast',
      hp: (k) => Math.round(4 + 10 * k),
      fx: (k) => ({ mods: { lamp: 1 + 0.4 * k, gloom: 1 - 0.2 * k }, see: { bloom: 0.5 * k }, rock: { rust: 0.3 * k }, props: { candle: 0.5 * k }, air: { embers: 0.4 * k }, hear: { fire: k }, light: { lamp: '#ffb45e', flicker: 0.25 * k } }),
    },
    {
      id: 'homesick',
      label: 'Homesick',
      keywords: 'miss home, far away, want to go home, homesick, take me back, long way from, never going back',
      note: 'There is a hook in your chest, and the line runs back up the way you came.',
      does: 'You are tugged, always, towards where you first came in.',
      say: 'They will have your chair at the table still. Or they will not.',
      then: 'memory:sepia',
      fx: (k) => ({ push: { homeward: 1.9 * k }, see: { sepia: 0.45 * k, drops: 0.25 * k }, hear: { musicbox: 0.5 * k, wind: 0.3 * k } }),
    },
  ], [
    ['They are waiting up for you at home. Who is?', ['My mother', 'My children', 'Nobody']],
    ['You could go home now with nothing. Do you?', ['I go home', 'Not with nothing', 'There is no home']],
  ]),

  family('name', 'Name', 'name, identity, who I am, stranger, unknown, reputation, remembered, anonymous, call me, famous, nobody, known for', [
    {
      id: 'nameless',
      label: 'Nameless',
      keywords: 'nobody, anonymous, no name, unknown, stranger, forget me, does not matter who, just a number',
      note: 'The cave puts a thumb on your name and rubs. What is left does not say anything.',
      does: 'Your readings are gone. You will have to guess how you are.',
      say: 'You sign something. You look at what you have signed.',
      then: 'mask:masked',
      fx: (k) => ({ hud: { hide: 1 }, see: { fade: 0.4 * k, holes: 0.3 * k }, hear: { hush: 0.3 * k, radio: 0.2 * k } }),
    },
    {
      id: 'called',
      label: 'Called by Name',
      keywords: 'my name, remember me, known, famous, reputation, call me, I am, be somebody, legacy, tell them who',
      note: 'The cave has learned how to say you. It is practising.',
      does: 'Your name is called from the dark, and you cannot help but look.',
      say: null,
      then: 'watchers:stare',
      fx: (k) => ({ hud: { called: k }, view: { drift: 0.45 * k }, hear: { choir: 0.6 * k, repeats: 0.4 * k } }),
    },
  ], [
    ['They will write one line about you. What should it say?', ['That I tried', 'That I was rich', 'Nothing at all']],
    ['You gave a false name when you came down. Why?', ['To be safe', 'To be new', 'I gave my own']],
  ]),

  family('oath', 'Oath', 'promise, oath, swear, word, vow, give my word, keep my promise, break a promise, honour, liar, said I would, speak', [
    {
      id: 'carved',
      label: 'Carved Word',
      keywords: 'promise, swear, vow, my word, honour, keep it, I will, oath, mean it',
      note: 'You said it, so it is written. It hangs in the air wherever you look, in letters as tall as your arm.',
      does: 'The words of the answer hang in the dark around you.',
      say: 'Read it again. It has not changed. Have you?',
      then: 'vigil:candles',
      fx: (k) => ({ words: k, rock: { hot: 0.35 * k }, hear: { bell: 0.35 * k, choir: 0.3 * k }, mods: { grip: 1 + 0.5 * k } }),
    },
    {
      id: 'swallowed',
      label: 'Swallowed Words',
      keywords: 'break my promise, take back my word, never said that, cannot say it, lost for words, bite my tongue, unsaid',
      note: 'The words go back down. They are bigger than they were when they came up.',
      does: 'Letters drift loose in the air, and everything you read comes apart.',
      say: 'Yuo konw waht yuo siad.',
      then: 'canary:hush',
      fx: (k) => ({ hud: { scramble: 1 }, air: { letters: k }, see: { blots: 0.5 * k }, hear: { muffle: 0.5 * k, growl: 0.3 * k } }),
    },
  ], [
    ['You promised, and keeping it will cost you everything. Do you?', ['I keep it', 'I break it', 'I ask them to release me']],
    ['What is your word worth down here?', ['More than ore', 'Nothing', 'Ask the last one']],
  ]),

  family('mask', 'Mask', 'lie, pretend, disguise, mask, fake, deceive, honest, truthful, act like, put on a face, hypocrite, bare, sincere', [
    {
      id: 'masked',
      label: 'Masked',
      keywords: 'lie, pretend, fake, disguise, deceive, trick, put on a face, hide who I am, cover story',
      note: 'Something cool and light settles over your face, and it fits. It fits better than the last one.',
      does: 'You look out through two holes. There is a good deal you cannot see.',
      say: 'Try to take it off. Go on. Find the edge.',
      then: 'mask:barefaced',
      fx: (k) => ({ see: { holes: k }, hear: { breath: 0.7 * k, muffle: 0.3 * k }, mods: { fov: 1 - 0.1 * k } }),
    },
    {
      id: 'barefaced',
      label: 'Barefaced',
      keywords: 'honest, truth, sincere, admit it, tell it straight, nothing to hide, open, no lies, confess',
      note: 'The cave takes your face off, politely, and shows you what you were keeping under it.',
      does: 'Every line of the cave is drawn in hard ink, and your words are left hanging in it.',
      say: 'You look younger without it.',
      then: 'secret:revealed',
      fx: (k) => ({ see: { ink: 0.8 * k }, words: 0.7 * k, mods: { gloom: 1 + 0.5 * k }, hear: { ring: 0.15 * k } }),
    },
  ], [
    ['Everybody believed you. Did that make it easier or worse?', ['Easier', 'Worse', 'I believed me too']],
    ['A lie would save them some pain. Do you tell it?', ['I tell it', 'I tell the truth', 'I say nothing']],
  ]),

  family('judgement', 'Judgement', 'guilty, innocent, judge, justice, law, punish, trial, deserve punishment, pardon, forgive, verdict, blame, sentence, fair', [
    {
      id: 'guilty',
      label: 'Guilty',
      keywords: 'guilty, punish, blame, deserve it, my fault, justice, sentence, condemn, crime, no excuse',
      note: 'A single light comes down on you from a long way up. The rest of the room goes dark to watch.',
      does: (k) => `A hard light follows you and everything outside it is black. You walk ${pct(0.15 * k)}% slower.`,
      say: 'How do you plead? It is only being polite.',
      then: 'chains:shackled',
      fx: (k) => ({ see: { spot: k }, beings: { eyes: 0.7 * k }, mods: { speed: 1 - 0.15 * k }, hear: { bell: 0.5 * k, drone: 0.4 * k } }),
    },
    {
      id: 'pardoned',
      label: 'Pardoned',
      keywords: 'forgive, pardon, innocent, mercy, let off, absolve, not guilty, second chance, clemency',
      note: 'The sentence is read out, and it is over, and you are still standing there with your hat in your hands.',
      does: (k) => `You are let off. You heal, and you jump ${pct(0.35 * k)}% higher.`,
      say: 'You keep waiting for the rest of it. There is no rest of it.',
      then: 'chains:loosed',
      hp: (k) => Math.round(4 + 10 * k),
      fx: (k) => ({ see: { halo: 0.6 * k, bloom: 0.5 * k }, mods: { jump: 1 + 0.35 * k, gloom: 1 + 0.4 * k }, air: { feathers: 0.6 * k }, hear: { bell: 0.5 * k, choir: 0.5 * k } }),
    },
  ], [
    ['You get to decide their punishment. What is it?', ['None', 'The same as they did', 'Worse']],
    ['Somebody else was blamed for what you did. Do you speak up?', ['I speak up', 'I stay quiet', 'It is too late']],
  ]),

  family('watchers', 'Watchers', 'watched, seen, eyes, judged by others, witness, shame, embarrassed, look away, spy, caught, somebody saw me, stared at', [
    {
      id: 'stare',
      label: 'A Hundred Eyes',
      keywords: 'watched, seen, eyes, stare, caught, witness, they know, judged, spy, surveillance',
      note: 'Eyes open in the dark, two at a time, and they are all pointing the same way.',
      does: 'Eyes watch you from the rock. They shut when you look straight at them.',
      say: 'They do not blink together. That would be rude.',
      then: 'watchers:averted',
      fx: (k) => ({ beings: { eyes: k }, mods: { lamp: 1 - 0.2 * k }, hear: { drone: 0.5 * k, insects: 0.2 * k } }),
    },
    {
      id: 'averted',
      label: 'Averted Eyes',
      keywords: 'look away, shame, embarrassed, cannot face, turn my back, ashamed, hide my face, ignore them',
      note: 'You would rather not see. The cave takes you at your word.',
      does: 'Your eyes slide off whatever you look at, and a dark spot sits in the middle.',
      say: 'Everybody else is pretending not to look as well.',
      then: 'judgement:guilty',
      fx: (k) => ({ see: { blindspot: k }, view: { drift: 0.5 * k }, hear: { muffle: 0.25 * k, heart: 0.3 * k } }),
    },
  ], [
    ['Somebody saw what you did. What do you say to them?', ['Please', 'You saw nothing', 'I am glad you did']],
    ['Would you have done it if they had been watching?', ['Yes', 'No', 'They were watching']],
  ]),

  family('haunt', 'Haunting', 'ghost, spirit, haunted, possessed, demon, soul, the dead return, curse, dead person following me, unfinished business, seance', [
    {
      id: 'haunted',
      label: 'The Visitor',
      keywords: 'ghost, haunt, spirit, dead come back, curse, follows me, cannot rest, unfinished',
      note: 'There is somebody standing at the end of the tunnel. There was not, and now there is.',
      does: 'A dark figure keeps coming back, nearer each time, and is gone when you reach it.',
      say: 'They are not angry. They only want to ask you one thing.',
      then: 'grave:headstones',
      fx: (k) => ({ beings: { visitor: k }, mods: { lamp: 1 - 0.35 * k }, light: { flicker: 0.6 * k }, see: { film: 0.25 * k, grey: 0.35 * k }, hear: { breath: 0.5 * k, drone: 0.7 * k } }),
    },
    {
      id: 'possessed',
      label: 'Borrowed Body',
      keywords: 'possessed, demon, not in control, something made me, took over, voice in my head, devil made me, not myself',
      note: 'Something tries your arms on, like a coat in a shop.',
      does: 'Your head turns by itself and your pick swings when you have not asked it to.',
      say: 'It has worked out the knees.',
      then: 'outside:puppet',
      fx: (k) => ({ view: { drift: 0.9 * k }, held: { possessed: k }, see: { negative: 0.25 * k, split: 0.3 * k }, hear: { growl: 0.7 * k, drone: 0.5 * k, pitch: -0.3 * k } }),
    },
  ], [
    ['A dead man asks you for one thing. What is it?', ['My coat', 'The truth', 'To take his place']],
    ['Something spoke and it used your mouth. What did it say?', ['My secret', 'Run', 'Thank you']],
  ]),

  family('hunt', 'Hunt', 'hunt, hunter, prey, chase, predator, kill an animal, tracked, pursued, stalk, wolf, catch them, get away from it', [
    {
      id: 'predator',
      label: 'Hunter',
      keywords: 'hunt, chase, stalk, catch, predator, track, wolf, go after them, pursue',
      note: 'Your nose wakes up. After that you can see heat.',
      does: (k) => `You see warmth instead of light, and run ${pct(0.3 * k)}% faster.`,
      say: 'There. Something small just held its breath.',
      then: 'beast:jaws',
      fx: (k) => ({ see: { thermal: k }, mods: { speed: 1 + 0.3 * k, sense: 1 + 0.25 * k, jump: 1 + 0.15 * k }, hear: { heart: 0.5 * k, growl: 0.5 * k } }),
    },
    {
      id: 'prey',
      label: 'Hunted',
      keywords: 'prey, chased, hunted, run from it, being followed, hide from, escape it, pursued, rabbit',
      note: 'Behind you, something stops when you stop.',
      does: (k) => `Eyes keep pace with you. You run ${pct(0.35 * k)}% faster and cannot keep your view still.`,
      say: 'Do not run. It likes it when you run. Run.',
      then: 'watchers:stare',
      fx: (k) => ({ beings: { eyes: 0.6 * k, follower: 0.7 * k }, mods: { speed: 1 + 0.35 * k, gloom: 1 - 0.35 * k }, view: { shake: 0.1 * k }, hear: { breath: k, heart: 0.8 * k } }),
    },
  ], [
    ['It is hurt and it cannot get away. Do you finish it?', ['I finish it', 'I let it go', 'I nurse it']],
    ['Something has followed you since the last tunnel. Do you lead it to the others?', ['No', 'There are more of us', 'I face it here']],
  ]),

  family('vermin', 'Vermin', 'rat, betray, traitor, informer, snitch, sneaky, thief, cowardly, filthy, stab in the back, tell on them, steal food', [
    {
      id: 'scurry',
      label: 'Rats',
      keywords: 'betray, traitor, snitch, rat, inform, sell them out, sneak, turn them in, stab in the back',
      note: 'They come out of the walls all at once, low and quick, and they know you.',
      does: 'Rats run past your boots, towards wherever you are going.',
      say: 'One stops, sits up, and nods.',
      then: 'vermin:gnawed',
      fx: (k) => ({ beings: { rats: k }, push: { stumble: 0.35 * k }, mods: { lamp: 1 - 0.15 * k }, hear: { rats: k } }),
    },
    {
      id: 'gnawed',
      label: 'Gnawed',
      keywords: 'steal, thief, pick pockets, take from them, nibble, petty, scavenge, gnaw, take their share',
      note: 'Something has been at your pack, and your bootlaces, and the edges of what you can see.',
      does: (k) => `Your pick handle is chewed short. You reach ${pct(0.4 * k)}% less far.`,
      say: 'They left the bread. They took the photograph.',
      then: 'debt:owing',
      ore: (k) => 1 - 0.1 * k,
      fx: (k) => ({ mods: { reach: 1 - 0.4 * k }, see: { gnaw: k }, beings: { rats: 0.5 * k }, held: { size: 1 - 0.3 * k }, hear: { rats: 0.8 * k } }),
    },
  ], [
    ['They will let you go if you give them a name. Whose?', ['Nobody\'s', 'A guilty man\'s', 'My own']],
    ['You took something small and they never noticed. Do you put it back?', ['I put it back', 'I keep it', 'I take a little more']],
  ]),

  family('swarm', 'Swarm', 'crowd, many, swarm, bats, chaos, flock, mob, everyone at once, panic of a crowd, majority, drawn to the light, join them', [
    {
      id: 'bats',
      label: 'Bats',
      keywords: 'chaos, panic, scatter, mob, everyone running, stampede, disturb, wake them, noise',
      note: 'You have woken the roof. All of it leaves at once, through you.',
      does: 'Bats pour past your face in waves and you flinch each time.',
      say: 'One of them was carrying something.',
      then: 'collapse:cavein',
      fx: (k) => ({ beings: { bats: k }, view: { jolt: 0.45 * k }, mods: { lamp: 1 - 0.2 * k }, hear: { bats: k } }),
    },
    {
      id: 'moths',
      label: 'Moths',
      keywords: 'drawn to, light, follow the crowd, join in, attracted, gather round, everyone else did, belong to the group',
      note: 'They come for your lamp, soft and brown and hundreds, and they mean it no harm at all.',
      does: (k) => `Moths crowd your lamp and take ${pct(0.35 * k)}% of its light.`,
      say: 'One of them lands on your hand and looks at it with interest.',
      then: 'courage:brave',
      fx: (k) => ({ beings: { moths: k }, mods: { lamp: 1 - 0.35 * k }, light: { flicker: 0.8 * k }, air: { dust: 0.3 * k }, hear: { insects: 0.5 * k } }),
    },
  ], [
    ['Everybody voted and you were the only one against. What do you do?', ['What they voted for', 'What I think is right', 'I change my vote']],
    ['They are all running and nobody has said why. Do you run?', ['I run', 'I ask', 'I walk the other way']],
  ]),

  family('insect', 'Insect', 'insect, spider, crawl, web, skin crawling, disgust, creepy, bug, caught in a web, tangled, trap, revolting', [
    {
      id: 'compound',
      label: 'Compound Eyes',
      keywords: 'insect, bug, fly, disgusting, creepy, crawl, skin crawling, revolting, many eyes',
      note: 'Your eyes come apart into little rooms, and there is a small cave in every one.',
      does: 'You see through a hundred small lenses at once.',
      say: 'You are rubbing your hands together. You should stop.',
      then: 'insect:webbed',
      fx: (k) => ({ see: { facets: k }, mods: { fov: 1 + 0.2 * k, jump: 1 + 0.3 * k }, hear: { insects: k } }),
    },
    {
      id: 'webbed',
      label: 'Webbed',
      keywords: 'web, spider, tangled, trap, caught, sticky, wrapped up in, lies upon lies, stuck in it',
      note: 'You walk into it face first, and then there is more of it behind that.',
      does: (k) => `Web across your sight and on your hands. You turn ${pct(0.45 * k)}% slower.`,
      say: 'It has stopped pulling. It is waiting for you to do that.',
      then: 'footing:mire',
      fx: (k) => ({ see: { web: k }, mods: { sense: 1 - 0.45 * k, speed: 1 - 0.2 * k }, beings: { spider: k }, hear: { insects: 0.4 * k, creak: 0.4 * k } }),
    },
  ], [
    ['It is on your arm and it has not bitten you. Do you crush it?', ['I crush it', 'I let it walk off', 'I keep very still']],
    ['How many lies are holding up the first one?', ['One or two', 'I have lost count', 'It was not a lie']],
  ]),

  family('beast', 'Beast', 'monster, beast, devour, eaten, mouth, teeth, swallow, throat, creature, feed it, sacrifice to, belly, bite', [
    {
      id: 'jaws',
      label: 'Jaws',
      keywords: 'monster, teeth, bite, devour, eat, beast, creature, feed, tear apart, savage',
      note: 'The tunnel has teeth at this end. You had taken them for stone.',
      does: 'Teeth close on the edges of your sight, and open, and close.',
      say: 'It has not decided whether to chew.',
      then: 'beast:swallowed',
      fx: (k) => ({ see: { jaws: k }, rock: { breathe: 0.7 * k, flesh: 0.5 * k }, hear: { growl: k, breath: 0.5 * k }, mods: { mine: 1 + 0.3 * k } }),
    },
    {
      id: 'swallowed',
      label: 'Swallowed',
      keywords: 'swallow, belly, inside, eaten, sacrifice, give myself to it, go in willingly, consumed, throat',
      note: 'The walls are wet and warm, and they have begun to move you along.',
      does: 'The cave is flesh. It squeezes, and it pushes you on.',
      say: 'It is not personal. It is peristalsis.',
      then: 'venom:bite',
      fx: (k) => ({ rock: { flesh: k, breathe: k }, push: { tail: 1.4 * k }, mods: { gloom: 1 - 0.3 * k }, air: { drips: 0.6 * k }, hear: { heart: 0.6 * k, growl: 0.5 * k, muffle: 0.3 * k }, light: { sky: '#4a0a10', lamp: '#ff8f7a' } }),
    },
  ], [
    ['It will let everyone go if one of you stays. Who stays?', ['I stay', 'We draw lots', 'Nobody stays']],
    ['You have been feeding it. What with?', ['Scraps', 'Other people', 'Myself']],
  ]),
];
