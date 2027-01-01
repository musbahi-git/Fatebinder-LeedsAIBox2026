// Fatebinder — local fate catalogue.
//
// Everything the Fate Weaver needs to know lives in this file: the intent
// lexicon the model reads player answers with, and the archetypes it can
// bind a fate to. No network, no keys, no dependencies.
//
// Each archetype carries an intent profile over seven axes. The model scores
// a player's answer on the same seven axes and picks the archetype whose
// profile sits closest to it, so the fate genuinely follows what was said.

export const AXES = ['mercy', 'greed', 'curiosity', 'aggression', 'caution', 'sacrifice', 'defiance'];

// Weighted lexicon. A token contributes its weights to the matching axes.
// Small on purpose: a few hundred entries is enough to read a moral answer.
export const LEXICON = {
  // mercy / kindness
  help: { mercy: 1 }, help_him: { mercy: 1.2 }, save: { mercy: 1.2, sacrifice: 0.4 },
  saved: { mercy: 1.1 }, saving: { mercy: 1.1, sacrifice: 0.3 }, rescue: { mercy: 1.2, sacrifice: 0.5 },
  forgive: { mercy: 1.3 }, forgiveness: { mercy: 1.2 }, mercy: { mercy: 1.4 }, merciful: { mercy: 1.3 },
  kind: { mercy: 0.9 }, kindness: { mercy: 1 }, spare: { mercy: 1.2 }, spared: { mercy: 1.1 },
  heal: { mercy: 1.1 }, healing: { mercy: 1 }, comfort: { mercy: 0.8 }, protect: { mercy: 1, sacrifice: 0.4 },
  share: { mercy: 0.8, sacrifice: 0.7 }, shared: { mercy: 0.8, sacrifice: 0.6 }, give: { mercy: 0.7, sacrifice: 0.8 },
  gave: { mercy: 0.7, sacrifice: 0.7 }, carry: { sacrifice: 0.8 }, carry_him: { sacrifice: 1.1 },
  trust: { mercy: 0.5, caution: -0.3 }, honest: { mercy: 0.6 }, fair: { mercy: 0.7 }, together: { mercy: 0.5, sacrifice: 0.4 },
  // greed / acquisition
  ore: { greed: 0.8 }, gold: { greed: 0.9 }, gems: { greed: 0.9 }, gem: { greed: 0.8 }, loot: { greed: 1 },
  take: { greed: 1 }, taking: { greed: 0.9 }, keep: { greed: 0.8 }, mine: { greed: 0.6 }, mining: { greed: 0.5 },
  rich: { greed: 0.9 }, profit: { greed: 1 }, sell: { greed: 0.8 }, sold: { greed: 0.8 }, claim: { greed: 0.9 },
  steal: { greed: 1.1, defiance: 0.4 }, stole: { greed: 1, defiance: 0.4 }, hoard: { greed: 1.1 },
  more: { greed: 0.5 }, mine_first: { greed: 1 }, worth: { greed: 0.4 },
  // curiosity / discovery
  explore: { curiosity: 1.1 }, look: { curiosity: 0.7 }, see: { curiosity: 0.5 }, find: { curiosity: 0.9 },
  found: { curiosity: 0.8 }, discover: { curiosity: 1.1 }, learn: { curiosity: 0.9 }, know: { curiosity: 0.6 },
  why: { curiosity: 0.8 }, wonder: { curiosity: 0.9 }, follow: { curiosity: 0.6 }, deeper: { curiosity: 0.9 },
  tunnel: { curiosity: 0.4 }, map: { curiosity: 0.7 }, read: { curiosity: 0.5 }, listen: { curiosity: 0.6 },
  investigate: { curiosity: 1 }, question: { curiosity: 0.7 }, curious: { curiosity: 1 },
  // aggression / force
  fight: { aggression: 1.1 }, kill: { aggression: 1.3 }, attack: { aggression: 1.2 }, hit: { aggression: 1 },
  strike: { aggression: 1 }, crush: { aggression: 1.1 }, break: { aggression: 0.9, defiance: 0.3 },
  destroy: { aggression: 1.2 }, burn: { aggression: 1.1 }, blast: { aggression: 1.1 }, dig: { aggression: 0.4, greed: 0.3 },
  force: { aggression: 0.9 }, threat: { aggression: 1 }, threaten: { aggression: 1.1 }, punish: { aggression: 1.1 },
  revenge: { aggression: 1.1, defiance: 0.5 }, war: { aggression: 1.2 },
  // caution / restraint
  wait: { caution: 1 }, careful: { caution: 1.2 }, safe: { caution: 1 }, safety: { caution: 1 },
  risk: { caution: -0.6, defiance: 0.4 }, danger: { caution: 0.8 }, warning: { caution: 0.9 },
  warn: { caution: 0.9 }, trap: { caution: 1 }, trapped: { caution: 0.7 }, retreat: { caution: 1.1 },
  back: { caution: 0.6 }, stop: { caution: 0.9 }, stay: { caution: 0.8 }, hide: { caution: 0.9 },
  think: { caution: 0.8 }, slow: { caution: 0.8 }, check: { caution: 0.7 }, measure: { caution: 0.7 },
  // sacrifice / cost
  sacrifice: { sacrifice: 1.4 }, sacrifice_self: { sacrifice: 1.4 }, die: { sacrifice: 1, aggression: 0.3 },
  death: { sacrifice: 0.7 }, trade: { sacrifice: 0.7, greed: 0.4 }, cost: { sacrifice: 0.8 },
  pay: { sacrifice: 0.8, greed: 0.3 }, price: { sacrifice: 0.8 }, burden: { sacrifice: 0.9 },
  myself: { sacrifice: 0.9 }, alone: { sacrifice: 0.6, defiance: 0.4 }, leave_me: { sacrifice: 1.2 },
  stay_behind: { sacrifice: 1.2 }, take_my: { sacrifice: 1.2 },
  // defiance / refusal
  no: { defiance: 1 }, never: { defiance: 1.1 }, refuse: { defiance: 1.3 }, wont: { defiance: 1.1 },
  wont_do: { defiance: 1.2 }, wont_go: { defiance: 1.1 }, defy: { defiance: 1.3 }, break_rules: { defiance: 1.2 },
  rules: { defiance: 0.4, caution: 0.3 }, against: { defiance: 0.8 }, wont_listen: { defiance: 1.1 },
  ignore: { defiance: 0.9 }, refuse_him: { defiance: 1.1 }, my_own: { defiance: 1 },
  // intensity modifiers
  very: { intensity: 0.5 }, really: { intensity: 0.4 }, always: { intensity: 0.4 }, all: { intensity: 0.3 },
  everything: { intensity: 0.5 }, nothing: { intensity: 0.4 }, completely: { intensity: 0.5 },
  absolutely: { intensity: 0.5 }, without: { intensity: 0.2 }, only: { intensity: 0.3 },
  maybe: { intensity: -0.4 }, perhaps: { intensity: -0.4 }, might: { intensity: -0.3 },
  unsure: { intensity: -0.3 }, dont_know: { intensity: -0.5 }, whatever: { intensity: -0.2 },
};

export const NEGATORS = new Set(['not', 'no', 'never', 'dont', 'doesnt', 'didnt', 'wont', 'cannot', 'cant', 'isnt', 'arent', 'without']);

// Severity bands. Five per archetype, which is what turns 24 archetypes into
// 120 distinct fates. `scale` drives the mechanical payload, `word` names the
// fate, `phrase` sets the tone of the telling.
export const SEVERITIES = [
  { key: 'whisper', word: 'Whispered', scale: 0.4, phrases: ['It is a small turn of the thread, and small turns still count.', 'Nobody will say it out loud, but it happened.', 'The tunnel records it quietly.'] },
  { key: 'murmur', word: 'Quiet', scale: 0.65, phrases: ['The crew will notice by the next shift.', 'Word of it will travel the shafts by morning.', 'It is the kind of thing that gets talked about.'] },
  { key: 'plain', word: 'Plain', scale: 1.0, phrases: ['There is no mistaking this one.', 'Everyone down here will hear about it.', 'This is the sort of thing that changes a shift.'] },
  { key: 'heavy', word: 'Heavy', scale: 1.4, phrases: ['The whole gallery will feel it.', 'The crew will be working around this for weeks.', 'The tunnels will carry this one for a while.'] },
  { key: 'ruin', word: 'Ruined', scale: 1.85, phrases: ['Nothing down here stays the same after this.', 'The mine will not forget it, and neither will the crew.', 'This is the one they will tell stories about.'] },
].map((s) => ({ ...s, phrase: s.phrases[0] }));

// hp is a base delta at plain severity, ore is a base percentage change.
// `bias` decides which other player the fate lands on.
export const ARCHETYPES = [
  {
    id: 'ledger-of-mercy', title: 'Ledger of Mercy', hp: 14, ore: -12, bias: 'weakest',
    profile: { mercy: 1, sacrifice: 0.6, greed: 0, curiosity: 0, aggression: 0, caution: 0.2, defiance: 0 },
    omen: '{target}\'s hands are shaking too badly to hold the pick.',
    consequence: 'The shift ends with {target} breathing easier and the cart lighter.',
    next: [
      'Someone has to go back for the tools. Do you?',
      'The cart is light but the crew is whole. Was that worth it?',
    ],
  },
  {
    id: 'greed-vein', title: 'Greed Vein', hp: -9, ore: 28, bias: 'richest',
    profile: { mercy: 0, sacrifice: 0, greed: 1, curiosity: 0.2, aggression: 0.3, caution: -0.2, defiance: 0.2 },
    omen: 'A seam of blue ore glints just past {target}\'s shoulder.',
    consequence: '{target} fills a sack and pays for it in blood.',
    next: [
      'There is more behind the seam. Do you cut deeper?',
      'The sack is heavy. Who carries it back?',
    ],
  },
  {
    id: 'hollow-lantern', title: 'Hollow Lantern', hp: 0, ore: -18, bias: 'weakest',
    profile: { mercy: 0.2, sacrifice: 0.2, greed: 0, curiosity: 0.3, aggression: 0, caution: 0.9, defiance: 0 },
    omen: 'The lamp on {target}\'s belt is burning low.',
    consequence: '{target} gropes through the dark and comes back with empty hands.',
    next: [
      'Do you lend a wick you cannot spare?',
      'The dark is patient. How long do you wait it out?',
    ],
  },
  {
    id: 'cartographers-debt', title: 'Cartographer\'s Debt', hp: -4, ore: -14, bias: 'richest',
    profile: { mercy: 0, sacrifice: 0.2, greed: 0.3, curiosity: 1, aggression: 0, caution: 0.2, defiance: 0.2 },
    omen: '{target} has been sketching tunnels that do not exist yet.',
    consequence: 'The map takes its price out of {target}\'s haul.',
    next: [
      'The map shows a way out that the cave denies. Which do you trust?',
      'Someone drew this before you. Do you look for them?',
    ],
  },
  {
    id: 'broken-vow', title: 'Broken Vow', hp: -16, ore: 0, bias: 'strongest',
    profile: { mercy: 0, sacrifice: 0, greed: 0, curiosity: 0, aggression: 0.4, caution: 0, defiance: 1 },
    omen: '{target} still wears the crew band from a promise they broke.',
    consequence: 'The cave collects on it.',
    next: [
      'A promise is being asked of you. What will you swear to?',
      'The band is still on their wrist. Do you cut it off?',
    ],
  },
  {
    id: 'shared-ration', title: 'Shared Ration', hp: 18, ore: -8, bias: 'weakest',
    profile: { mercy: 1, sacrifice: 0.9, greed: -0.2, curiosity: 0, aggression: 0, caution: 0, defiance: 0 },
    omen: '{target} has not eaten since the last collapse.',
    consequence: 'Warmth comes back into {target}\'s face.',
    next: [
      'There is one ration left. Who eats?',
      'Do you tell the crew how low the food is?',
    ],
  },
  {
    id: 'cave-in', title: 'Cave-In', hp: -26, ore: 6, bias: 'strongest',
    profile: { mercy: 0, sacrifice: 0, greed: 0.1, curiosity: 0, aggression: 1, caution: -0.3, defiance: 0.3 },
    omen: 'Dust is trickling from a crack above {target}.',
    consequence: 'The ceiling lets go, and {target} is under it.',
    next: [
      'Someone is still under the rubble. Do you dig?',
      'The tunnel is unstable. Push on or shore it up?',
    ],
  },
  {
    id: 'quiet-tunnel', title: 'Quiet Tunnel', hp: 6, ore: -10, bias: 'weakest',
    profile: { mercy: 0.3, sacrifice: 0.2, greed: 0, curiosity: 0, aggression: -0.2, caution: 1, defiance: 0 },
    omen: '{target} has stopped swinging at the seam.',
    consequence: 'Nothing is gained, and {target} keeps their fingers.',
    next: [
      'The seam is still there tomorrow. Do you wait for it?',
      'The crew calls it cowardice. Do you answer them?',
    ],
  },
  {
    id: 'claim-jumper', title: 'Claim Jumper', hp: -5, ore: -22, bias: 'richest',
    profile: { mercy: -0.2, sacrifice: 0, greed: 1, curiosity: 0, aggression: 0.5, caution: 0, defiance: 0.5 },
    omen: '{target}\'s claim stakes are leaning.',
    consequence: 'Someone else\'s mark lands on {target}\'s pile.',
    next: [
      'A stake has been moved in the night. Do you move it back?',
      'Someone is working your seam. Do you confront them?',
    ],
  },
  {
    id: 'buried-crew', title: 'Buried Crew', hp: -18, ore: 16, bias: 'weakest',
    profile: { mercy: 0.3, sacrifice: 1, greed: 0.2, curiosity: 0, aggression: 0, caution: 0, defiance: 0 },
    omen: 'There is a shape under the rubble near {target}.',
    consequence: '{target} digs it out and finds the ore still warm.',
    next: [
      'The body is still warm. Do you take the ore?',
      'Someone should be told. Do you send word up?',
    ],
  },
  {
    id: 'long-echo', title: 'Long Echo', hp: 0, ore: 12, bias: 'richest',
    profile: { mercy: 0, sacrifice: 0, greed: 0.2, curiosity: 1, aggression: 0, caution: 0.1, defiance: 0.1 },
    omen: '{target}\'s voice comes back from the tunnel wrong.',
    consequence: 'Whatever answers knows where the good seam is, and {target} listens.',
    next: [
      'Something echoes back that is not yours. Do you answer it?',
      'The voice knows your name. Do you follow it?',
    ],
  },
  {
    id: 'iron-tithe', title: 'Iron Tithe', hp: -2, ore: -20, bias: 'richest',
    profile: { mercy: 0, sacrifice: 0.2, greed: 0.8, curiosity: 0, aggression: 0.2, caution: 0.3, defiance: 0.3 },
    omen: 'A tally chalked beside {target}\'s bunk has grown teeth.',
    consequence: 'The tithe is taken out of {target}\'s cart.',
    next: [
      'The tally is short this month. Who covers it?',
      'Do you pay what is owed, or what is fair?',
    ],
  },
  {
    id: 'kindled-lamp', title: 'Kindled Lamp', hp: 12, ore: 0, bias: 'weakest',
    profile: { mercy: 0.9, sacrifice: 0.5, greed: 0, curiosity: 0.2, aggression: 0, caution: 0.3, defiance: 0 },
    omen: '{target}\'s lamp catches without being lit.',
    consequence: 'The light holds, and {target} stands straighter.',
    next: [
      'The lamp is burning without fuel. Do you tell anyone?',
      'Do you carry the strange light deeper?',
    ],
  },
  {
    id: 'rusted-blade', title: 'Rusted Blade', hp: -13, ore: 0, bias: 'strongest',
    profile: { mercy: 0, sacrifice: 0, greed: 0.2, curiosity: 0, aggression: 1, caution: -0.2, defiance: 0.2 },
    omen: '{target}\'s pick head is pitted with rust.',
    consequence: 'It turns in the swing and bites the wrong way.',
    next: [
      'The pick is failing. Do you swing anyway?',
      'Someone left this tool to rot. Do you find out who?',
    ],
  },
  {
    id: 'second-mouth', title: 'Second Mouth', hp: -3, ore: 20, bias: 'richest',
    profile: { mercy: 0, sacrifice: 0, greed: 0.7, curiosity: 0.5, aggression: 0.2, caution: 0, defiance: 0.3 },
    omen: 'A second tunnel has opened behind {target}.',
    consequence: '{target} comes back rich and will not say from where.',
    next: [
      'They will not say where the ore came from. Do you press?',
      'The new tunnel is not on any map. Do you enter it?',
    ],
  },
  {
    id: 'slow-flood', title: 'Slow Flood', hp: -7, ore: -16, bias: 'weakest',
    profile: { mercy: 0.1, sacrifice: 0.1, greed: 0, curiosity: 0, aggression: 0, caution: 0.9, defiance: 0 },
    omen: 'Water is seeping along {target}\'s boot line.',
    consequence: 'The lower gallery floods and {target}\'s haul goes with it.',
    next: [
      'The water is rising slowly. Do you move the cart now or later?',
      'Someone left the lower gate open. Do you close it?',
    ],
  },
  {
    id: 'name-in-dust', title: 'Name in the Dust', hp: 9, ore: -4, bias: 'weakest',
    profile: { mercy: 0.8, sacrifice: 0.6, greed: 0, curiosity: 0.1, aggression: 0, caution: 0.1, defiance: 0 },
    omen: 'Someone has written {target}\'s name in the dust, gently, twice.',
    consequence: '{target} wakes with a steadier heart.',
    next: [
      'Who would write your name down here? Do you look?',
      'The writing is fresh. Do you wait for whoever made it?',
    ],
  },
  {
    id: 'poisoned-seam', title: 'Poisoned Seam', hp: -20, ore: 18, bias: 'richest',
    profile: { mercy: -0.2, sacrifice: 0, greed: 0.7, curiosity: 0.1, aggression: 0.7, caution: -0.2, defiance: 0.3 },
    omen: '{target} is cutting into a seam that bleeds green.',
    consequence: 'The ore comes easily and {target}\'s lungs do not.',
    next: [
      'The seam is rich and wrong. Do you keep cutting?',
      'Someone is coughing in the lower tunnel. Do you go?',
    ],
  },
  {
    id: 'wanderers-map', title: 'Wanderer\'s Map', hp: 2, ore: 22, bias: 'richest',
    profile: { mercy: 0.1, sacrifice: 0, greed: 0.3, curiosity: 1, aggression: 0, caution: 0.1, defiance: 0.2 },
    omen: '{target} has been walking tunnels no one else can find.',
    consequence: '{target} returns with a full cart and no explanation.',
    next: [
      'The tunnel is not where it was yesterday. Do you follow it anyway?',
      'Do you ask where the map came from?',
    ],
  },
  {
    id: 'broken-compass', title: 'Broken Compass', hp: -5, ore: -12, bias: 'strongest',
    profile: { mercy: 0, sacrifice: 0, greed: 0.1, curiosity: 0.2, aggression: 0.2, caution: -0.1, defiance: 0.9 },
    omen: '{target}\'s compass points at the wall again.',
    consequence: 'They trust it anyway, and the good seam stays lost.',
    next: [
      'The compass is lying. Do you trust it one more time?',
      'Someone has been turning the needle. Do you find them?',
    ],
  },
  {
    id: 'debt-collector', title: 'Debt Collector', hp: -8, ore: -26, bias: 'richest',
    profile: { mercy: -0.4, sacrifice: 0, greed: 1, curiosity: 0, aggression: 0.6, caution: 0, defiance: 0.2 },
    omen: 'The crew ledger has {target}\'s name at the bottom of a long column.',
    consequence: 'The column is settled out of {target}\'s cart.',
    next: [
      'The ledger says you owe more than you have. What do you do?',
      'Someone has been paying your debt quietly. Do you ask who?',
    ],
  },
  {
    id: 'watchfire', title: 'Watchfire', hp: 16, ore: -6, bias: 'weakest',
    profile: { mercy: 0.6, sacrifice: 0.4, greed: 0, curiosity: 0, aggression: 0, caution: 0.9, defiance: 0 },
    omen: '{target} keeps the watchfire burning though no one asked.',
    consequence: 'The heat keeps the cold out of {target}\'s bones.',
    next: [
      'The watchfire needs fuel. Do you give up your share?',
      'No one has relieved the watch. Do you take it?',
    ],
  },
  {
    id: 'ninth-miner', title: 'Ninth Miner', hp: -22, ore: 4, bias: 'weakest',
    profile: { mercy: 0, sacrifice: 1, greed: 0, curiosity: 0, aggression: 0.2, caution: 0.1, defiance: 0.3 },
    omen: 'There are eight names on the board and {target} is the ninth.',
    consequence: 'The cave takes what the board promised.',
    next: [
      'The board lists nine. Do you write the ninth name?',
      'Someone has erased a name from the board. Do you restore it?',
    ],
  },
  {
    id: 'unmarked-grave', title: 'Unmarked Grave', hp: -24, ore: 14, bias: 'strongest',
    profile: { mercy: -0.2, sacrifice: 0.3, greed: 0.4, curiosity: 0.3, aggression: 0.6, caution: -0.4, defiance: 1 },
    omen: '{target} has been digging where the markers say not to.',
    consequence: 'They find the old seam, and something finds them.',
    next: [
      'The marker says do not dig. Do you dig?',
      'There is a grave under the seam. Do you take from it?',
    ],
  },
];
