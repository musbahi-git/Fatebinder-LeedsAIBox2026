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