# Fatebinder: A 3D Multiplayer Roguelike Hackathon Game

`This hackathon was plagued by some of the worst case scenarios, my laptop breaking and the university R/W filesystem thinking I was going to manifest ongoing feud with eduroam. Thankfully I had a desktop at home which I could use through the night. I have never been prouder of a hackathon submission.`

## Overview

Fatebinder 2066 is a 3D multiplayer roguelike game, built with:

 -  Backend: Rust for game logic, procedural generation, physics)
  - Frontend: Three.js for the 3d Rendering (and some vanilla js)
  - Multiplayer: Browserpod node.js with Socket.io
 
Players mine procedural Martian caves in first-person with VR support. Crew actions are linked by fates woven by a small local model: someone answers the cave's question, and somebody else in the party pays for it.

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
- socket.io-client for realtime multiplayer sync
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

### Multiplayer
- Socket.io rooms (share the regular qr code to join)
- server-authoritative at 30fps ticks, comes highly and very forcibly suggested
- sync positions, rotations voxel changes, health, inventory etc

#### Fates

Every third ore pickup the cave asks a question and one player answers it. What
they say is read by the local model in `fate/` and turned into a consequence
that lands on somebody else in the party. The player who answered usually walks
away untouched while a crewmate pays for it.

How an answer is read:

- tokenised and scored across seven axes: mercy, greed, curiosity, aggression,
  caution, sacrifice, defiance. Negation is handled, so "I won't share" does not
  read as generosity.
- matched against 24 archetypes by cosine similarity, with a small seeded jitter
  so the same words do not always summon the same fate.
- how forcefully it was said picks one of five severities: whispered, quiet,
  plain, heavy, ruined.

24 archetypes x 5 severities is 120 fates, and each one carries its own health
and ore payload, so no two resolve the same way. The archetype also decides who
it lands on: the weakest, the richest, or the strongest of the other players.

Every fate is narrated, naming who spoke, what the cave did, and who it happened
to. Each one is appended to a chronicle so a session reads as one story rather
than a pile of unrelated events, and `summariseChronicle` gives the recap.

The engine is plain JavaScript with no dependencies, no API keys and no network
calls, and the same answer always produces the same fate. To run the tests:

```
node --test fate/
```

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