# Fatebinder: A 3D Multiplayer Roguelike Hackathon Game

`This hackathon was plagued by some of the worst case scenarios, my laptop breaking and the university R/W filesystem thinking I was going to manifest ongoing feud with eduroam. Thankfully I had a desktop at home which I could use through the night. I have never been prouder of a hackathon submission.`

## Overview

Fatebinder 2066 is a 3D multiplayer roguelike game, built with:

 -  Backend: Rust for game logic, procedural generation, physics)
  - Frontend: Three.js for the 3d Rendering (and some vanilla js)
  - Multiplayer: Rust WebSocket server with an authoritative tick loop
 
Players mine procedural Martian caves in first-person with VR support. The cave sets small tasks that pay in gear, and crew actions are linked by fates woven by a small local model: someone answers the cave's question, and somebody else in the party pays for it.

## Tech Stack

### Backend (Rust)

- Tokio: Async runtime for concurrency
- tokio-tungstenite: websocket support 
- noise: perlin noise for procedural cave generation
- nalgebra: 3d math for positions, collisions and physics
- serde/serde.json: serialization for networking sync up
- tracing: for logging and debug

### Frontend js
- Three.js for 3d rendering, fp camera and raycasting
- native WebSocket for realtime multiplayer sync
- regular js

### Assets 
- free mars voxels from kenney.nl and sketchfab
- flat shaders (mostly just red tones for the mars aesthetic lol)
- orbitron font for that retro hud look


## How to play

### Core controls
1. *WASD* to move around
1. *Space* to jump
1. Mouse or VR direction to look around
1. left click to mine
1. right click to attack enemies

## World

Procedural Martian Caves (3D Perlin noise)
16X16X16 voxel chunks served by the game server on request, so every player sees
the same rock
red walls, ore deposits, gems, hazards
ore and gems sit on open rock faces rather than buried in solid stone, so they can
be spotted and reached

### The cave's deeds

The cave asks for things one at a time, in its own order, and pays in gear. A
panel in the top right shows what it wants and how far along you are; finishing
one gets a few lines of narration and a tool that changes how the cave plays.

The first nine asks:

- Break ten blocks, which earns the Stone Pick and a longer reach.
- Bring back three ore, which earns the Cave Wick and a brighter lamp.
- Answer the cave once, which earns the Chalk Mark: ore glows in the rock.
- Break thirty blocks, which earns the Deep Boots: quicker feet, a higher jump.
- Free one gem, which earns the Gem Edge and another step of reach.
- Go twelve blocks deeper, which earns the Deep Lantern.
- Carry fifteen ore, which earns the Iron Pick.
- Break a hundred blocks, which earns the Ember Pick.
- Bring a hundred ore to the mouth, which is the way out.

Deeds count what the player actually does: blocks broken, ore held, gems freed,
answers given, depth reached. They are paid in the order the cave tells them, so
work done early is remembered and paid the moment its turn comes. The counters
and the gear live in `fate/deeds.js`, which is plain data and pure functions, so
the whole chain can be tested without a browser:

```
node --test fate/deeds.test.mjs
```

### Multiplayer
- Socket.io rooms (share the regular qr code to join)
- server-authoritative at 30fps ticks, comes highly and very forcibly suggested
- sync positions, rotations voxel changes, health, inventory etc

#### Fates

The first ore a player finds, and every third one after that, the cave asks a
question. Answer it in your own words and the cave reads the answer and answers
back with a consequence that lands on somebody in the party.

Reading the answer is done by a small model that runs in the browser: a
22M-parameter sentence encoder, quantised to about 23MB, fetched from a public
CDN the first time a question comes up and cached after that. It runs on WASM on
the player's own machine, needs no API key and costs nothing to host. If it
cannot load within five seconds the game falls back to scoring keywords, so a
slow connection never stalls a session.

The model picks one of 25 families (stride, spring, weight, reach, lamp, gloom,
tremor, sway, invert, blur, fov, sense, ember, brine, moss, violet, vignette,
pulse, static, mirror, whisper, glitch, vitality, fortune, lucid), one of two
directions in that family, one of five severities and one of two durations.
25 x 2 x 5 x 2 is 500 fates, each with its own wording, length and payload, so
no two answers resolve the same way.

Consequences are felt rather than only printed: the lamp shrinks, the fog closes
in, the ground gets heavier, strides lengthen, controls invert, the view blurs or
bleeds colour, whispers start, ore and health move. Health and ore are settled by
the server so every HUD agrees; the rest is applied on the client that was struck.

A fate lands on the weakest other player in the crew by default. Sometimes,
roughly one in three, it builds on something a teammate said earlier in the
session instead: the cave quotes them, develops what they said, and the effect
follows them.

Every fate is narrated and appended to a chronicle, so a session reads as one
story rather than a pile of unrelated events, and `summariseChronicle` gives the
recap. The same answer always produces the same fate.

The cave's spoken narration is written by a second, separate model: Llama 3.2 1B
Instruct, quantised to q4f16 (about 1.1GB) and pinned to an exact commit on
Hugging Face. It runs in a Web Worker on the player's own machine, starts
loading only after they begin a game, and is cached by the browser after the
first visit. It is asked for one short line at a time; the game keeps a few
ready and takes one when a fate lands, so a telling never waits for a token.
Every generated line is checked before it is shown: numbers, mechanics, names,
markup, assistant talk and anything that breaks the cave's voice are thrown
away, and the written voice speaks instead. If the download fails, the device
runs out of memory, or the tab is a test run, the game plays exactly the same
with the authored narration.

A cloud weaver (BrowserPod + Gemini, in `browserpod/`) is still wired up in
`client/main.js` but is off by default. Set `USE_CLOUD_WEAVER` in
`client/config.local.js` to send fates through it instead.

### Roguelike ( not normally play roguelikes but I got inspired by the Pokemon TCG convention held at uni here)
- PERMADEATH
- loot upgrades that can drop from enemies
- simple AI enemies that chase the nearest player

### Win condition is to collect 100 ore + escape the cave together
### Lose condition is all players are unalived.

### Prereqs

Rust 1.70+
node.js 18+ for browserpod
npm

## Running it

Build and start the game server:

```
cargo build --release -p fatebinder-server
./target/release/fatebinder-server
```

It listens on 4000 unless `PORT` says otherwise. Serve the repo root as static
files (`python3 -m http.server 3000`) and open `http://localhost:3000`. The page
loads three.js from a CDN, so it needs an internet connection.

### Playing with other people

The browser keeps the connection to whatever address `client/config.js` gives it.
Empty means the same host on port 4000, which only works on your own machine.
Point it at a public server and everyone can join:

```js
window.FATEBINDER_CONFIG = { WS_URL: 'wss://your-server.example' };
```

`wss://` is required when the page itself is served over https.
`client/config.local.js` is not loaded automatically; to use it, add a script
tag for it before `client/config.js` in `index.html`.

Two free ways to get that address:

- Render runs Rust directly from the repo, and `render.yaml` already describes both
  services, so a Blueprint deploy is mostly clicking through. Render passes `PORT`
  in for you. The free plan gives 750 instance hours a month and sleeps after
  fifteen minutes without traffic, so the first visit after a quiet spell waits
  about a minute. Seven dollars a month keeps it awake.
- Your own machine plus a tunnel, if you would rather not pay or wait. Run the
  server and static files as above, then expose them with something like a
  Cloudflare or Tailscale tunnel. Free, no cold start, but only up while the
  machine is.

Either way the static files need a home too: GitHub Pages serves this repo as-is.
Whichever host you use, put its https address in `client/config.js` as `wss://`
before you publish. On Render the static build writes that file for you from the
server's address.

The page only reconnects while someone is playing, or on a first load that might
be a cold start. An idle tab left open will not keep waking a sleeping server.

## Tests

The fate engine, narration, physics and local models have Node tests:

```
npm test
```

That runs `node --test fate/ client/physics.test.mjs` and needs no browser.

The browser tests use Playwright against the real client and the Rust server:

```
npm install
npx playwright install chromium
npm run test:e2e
```

They start both servers if they are not already running, walk, jump, mine, take
a fate, and check the narration card and the downed state. The `?e2e=` query the
tests use disables the narrator download, so the suite never fetches 1GB of
weights.