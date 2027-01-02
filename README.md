# Fatebinder: A 3D Multiplayer Roguelike Hackathon Game

`This hackathon was plagued by some of the worst case scenarios, my laptop breaking and the university R/W filesystem thinking I was going to manifest ongoing feud with eduroam. Thankfully I had a desktop at home which I could use through the night. I have never been prouder of a hackathon submission.`

## Overview

Fatebinder 2066 is a 3D multiplayer roguelike game, built with:

- Backend: Rust for game logic, procedural generation and physics
- Frontend: Three.js for the 3D rendering, plus some vanilla JS
- Multiplayer: Rust WebSocket server with an authoritative tick loop

Players mine procedural Martian caves in first person. The cave sets small tasks that pay in gear, and crew actions are linked by fates woven with the help of a small language model on the server: someone answers the cave's question, and somebody else in the party pays for it.

## Tech Stack

### Backend (Rust)

- Tokio: Async runtime for concurrency
- tokio-tungstenite: WebSocket support
- noise: Perlin noise for procedural cave generation
- tract and tokenizers: run the sentence model that reads answers, in plain Rust
- custom body physics: acceleration, momentum, wall sliding and ledges
- serde/serde_json: serialization for the network sync
- tracing: for logging and debug

### Frontend JS
- Three.js for 3D rendering, first-person camera and raycasting
- native WebSocket for realtime multiplayer sync
- procedural miners and pickaxes built from primitives, with a small walk cycle and a swing
- regular js

### Assets 
- no downloaded 3D models: the miners, the pickaxe and the body you see in cutscenes are built at runtime
- only the block faces somebody could see are drawn, with darker corners where blocks meet
- frames are paced, menus idle, and the picture softens by itself only where that helps a slow machine
- sixteen-pixel block faces painted at start-up, mostly red tones for the Mars aesthetic
- every sound is synthesised with Web Audio, and the cave speaks with the voices your system already has
- system fonts only, so the HUD never waits on a webfont


## How to play

### Core controls
1. *WASD* to move around
1. *Space* to jump, *Shift* to sprint, *C* to crouch
1. Mouse to look; sensitivity, field of view and vertical look live in the Esc menu
1. Hold left click to mine. The first click bites immediately and the pick keeps swinging while you hold
1. *Esc* pauses and opens the settings: look, sound, the cave's spoken voice, and less shaking and flicker. They are kept for the next visit
1. On a phone or tablet: left thumb walks and sprints at the rim, dragging the right side looks, a tap strikes, and there are buttons for mine, jump, crouch and the menu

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
- *Enter alone* opens a private cave; *Enter with others* joins the open one, or whichever cave name you type
- each cave is dug separately and closes over once the last miner leaves
- a dropped connection keeps its cave, ore and health for ten minutes, because phones drop theirs all the time
- nothing connects until somebody presses a button, so an open tab never wakes a sleeping server
- raw WebSockets with an authoritative server that only sends what changed
- sync positions, rotations, voxel changes, health and inventory

#### Keeping it decent

Strangers can read each other's names and answers, so shared caves come with a
few rules. People agree to them once (`rules.html`), and `privacy.html` says what
is kept and for how long.

- slurs, sexual words, strong swearing, links and phone numbers are starred out before anybody else sees them
- the menu has *People and reports*: report somebody, or block them so that nothing they say or do arrives
- a block lasts, because each copy of the game makes up a random number for itself and the server shows others a code worked out from it
- three different people reporting the same player stops everybody hearing them until the server restarts

Reports go to the server's log. Two optional settings on the server do more:

- `REPORT_WEBHOOK`: an address to send each report to as well. A Discord or Slack webhook works as it is.
- `QUIET_TAGS`: the codes of players nobody should hear from again, separated by commas. The code is in brackets after the name in each report.

The rules are in `server/src/game/conduct.rs` and `client/conduct.js`.

#### Fates

The first ore a player finds, and every third one after that, the cave asks a
question. Answer it in your own words and the cave reads the answer and answers
back with a consequence that lands on somebody in the party.

The answer is read on the game server by a small sentence model,
all-MiniLM-L6-v2: 22 million parameters, 23MB, part of the server binary. It
says how close the answer came to each thing the cave can do, and the client
picks the fate from that. An answer takes about ten milliseconds on a laptop and
the server needs under 100MB of memory, so a free host is enough and the page
runs on anything with a browser: no model to download, nothing for a phone to
work out. If a reply takes longer than five seconds the game scores keywords
instead, so a slow connection never stalls a session.

The model picks one of a hundred families, from stride, lamp and gloom to rot,
echo, debt and the second pair of footsteps behind you. Each has two directions,
five severities and two lengths: 100 x 2 x 5 x 2 is 2,000 fates, each with its
own wording and payload. Ordinary answers sit nearer some families than others,
so each one is weighed against a list of them first (`fate/balance.js`) and has
to earn its place.

Consequences are felt rather than only printed. A fate is written as data in
`fate/families/`, and `client/fates/` turns that into the real thing:

- what you see: about fifty ways of redrawing the finished picture, from frost and double vision to ink, pixels and somebody else's eyes
- the cave itself: rock that breathes, sweats, rusts, grows moss or turns to gold
- what is in it with you: rising water, flowers, graves, doors that lead to other doors, rats, a twin, something with a lantern
- your body: wind, ropes, borrowed wings, hiccups, wrong hands, a few seconds taken back
- your hands: a blunt pick, a whole seam at once, a swing you did not ask for
- what you hear, all of it made on the spot

Health and ore are settled by the server so every HUD agrees; the rest is
applied on the client that was struck. Up to four can have hold of somebody at
once, listed on the HUD with the time each has left.

The fates are tied together. Every one of the 200 has a thread to another, and
an answer with some force behind it pulls that thread: when the first fate lifts
it turns into the next, and the cave's next question may follow the same line.
The pause menu keeps a map of the web, with every fate you have met lit up.

*Less shaking and flicker* in the menu takes out the flashing and most of the
movement without taking out the fate.

The largest fates step outside your eyes. The camera moves, the body you play
becomes visible, and a short letterboxed scene plays with one line from the cave
over it. The scene is picked from the fate's family and from how the answer read,
so a cold answer and a warm one stage different pictures. Any key or click skips
it, and the spoken telling waits until the scene is over.

A fate lands on the weakest other player in the crew by default. Sometimes,
roughly one in three, it builds on something a teammate said earlier in the
session instead: the cave quotes them, develops what they said, and the effect
follows them.

Every fate is narrated and appended to a chronicle, so a session reads as one
story rather than a pile of unrelated events. The same answer always produces
the same fate.

The cave opens many of its tellings with a line of its own. Those lines were
written ahead of time by Llama 3.2 3B Instruct (`scripts/write-cave-lines.py`),
read through by hand, and ship with the server in `server/model/cave-lines.txt`.
When an answer comes in, the same sentence model finds the line closest to what
was said that this player has not heard lately. Built with Llama.

Editing the catalogue, the lines or the sample answers in `scripts/answers.txt`
means working out the vectors and the weighing again:

```
node scripts/model-texts.mjs
cargo run --release -p fatebinder-server --example embed
```

### The run
- the cave asks for blocks, ore, gems, answers and depth, one ask at a time
- gear from those asks changes reach, speed, jump, light and what you can see in the rock
- the last ask is a hundred ore at the mouth
- a downed miner gets up again after a short spell on the floor

### Prereqs

Rust 1.70+
Node.js 18+ for the tests and tooling
npm

## Running it

Build and start the game server:

```
cargo build --release -p fatebinder-server
./target/release/fatebinder-server
```

It listens on 4000 unless `PORT` says otherwise. Serve the repo root as static
files (`python3 -m http.server 3000`) and open `http://localhost:3000`. three.js
is kept in `vendor/`, so that is enough to play. `HOST` picks the address the
server listens on, which is every interface unless you say otherwise.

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

The page only reconnects while someone is playing or waiting to get in. An idle
tab left open will not keep waking a sleeping server.

## Desktop and store builds

`desktop/` wraps the same game in Electron. The app runs its own copy of the game
server on a private local port, so playing alone works with no connection, and
it joins the hosted server for shared caves.

```
rustup target add x86_64-pc-windows-gnu     # plus MinGW, for the Windows server
cd desktop && npm install && npm run build
```

That writes `dist/web`, `dist/windows` and `dist/linux`, and a zip of each ready
for itch.io. Name any of the three to build only that one. To play the first
minute of a finished build automatically, unzip it and point the smoke test at it:

```
node desktop/smoke.mjs desktop path/to/Fatebinder.exe
node desktop/smoke.mjs web http://localhost:8080/
```

## Android

`android/` is a small app around the same files. It fills the screen, answers the
Back button, and lends the game the phone's own voice. Answers are still read on
the server, so the app is a few megabytes and needs a connection.

```
export JAVA_HOME=... ANDROID_HOME=...        # JDK 17 or later, and SDK platform 36
node desktop/build.mjs android               # dist/*.aab for Google Play, *.apk for a phone
node desktop/build.mjs android-debug         # one a test can look inside
node android/smoke.mjs dist/fatebinder-android-1.4.0-debug.apk
```

The release build is signed when `android/keystore.properties` says where the
upload key is: `storeFile`, `storePassword`, `keyAlias` and `keyPassword`. Keep
both out of the repo. The smoke test plays the first minutes by thumb on whatever
phone or emulator `adb` can see, and the Android workflow does the same on GitHub.

## Tests

The fate engine, narration, physics and controls have Node tests:

```
npm test
```

That needs no browser. The server has its own, which
also check the model against its stored vectors: `cargo test --release`.

The browser tests use Playwright against the real client and the Rust server:

```
npm install
npx playwright install chromium
npm run test:e2e
```

They start both servers if they are not already running, then walk, jump, mine,
hold the pick, take a fate, check the narration card and the downed state, change
the settings and reload, listen for sound and speech, meet another miner in a
shared cave, report and block somebody, drop the connection and come back, and
stage a cutscene through to its skip, run one fate into the next, and draw every
kind of effect. One of them plays by touch.
