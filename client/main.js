// client/main.js — Fatebinder browser client
//
// The cave asks; the player answers; the answer is read and a consequence is
// woven for someone in the room. Everything runs in the browser and the game
// server, with no third-party service in the loop.

import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { weaveFateWithModel, warmModel } from '../fate/weaver.js';
import {
  createProgress, currentDeed, gearFrom, noteEvent, progressLabel,
  progressTowards, rewardNames,
} from '../fate/deeds.js';
import {
  createBodyState, stepBody, applyImpulse, speedOf,
} from './physics.js';
import { readAnswer } from '../fate/reading.js';
import {
  narrate, witnessNarration, hiddenNarration, shouldTellSource,
} from '../fate/voice.js';
import { warmNarrator, takeCaveLine, narratorStatus } from '../fate/narrator.js';
import {
  createMinerModel, animateMiner, createPickaxe, animatePickaxe, swingPickaxe, disposeModel,
} from './models.js';
import { cutsceneFor } from '../fate/cutscenes.js';

const CFG = window.FATEBINDER_CONFIG ?? {};

// ─────────────────────────────────────────────────────────────
//  GLOBAL STATE
// ─────────────────────────────────────────────────────────────
const ROOM_ID = 'test';
let ws             = null;
let myId           = null;
let myName         = 'Miner_' + Math.floor(Math.random() * 1000);
let otherPlayers   = {};
const otherVoices  = {};   // the last thing each teammate said to the cave
let chunks         = {};
const CHUNK_SIZE   = 16;

let oreCount        = 0;
// The cave's list of small tasks, and the gear earned from it so far.
let deedProgress    = createProgress();
let gear            = gearFrom(deedProgress);
let spawnY          = null;
let deedClock       = 0;
let dilemmaActive   = false;   // true while fate modal is shown
let currentQuestion = '';       // question text for the active modal
let pendingFateQuestion = null; // question the weaver wrote for the next prompt
let pendingFateChoices  = null; // its answers, if it supplied any
let moralHistory    = [];       // local cache of past questions/answers
let fateChronicle   = [];       // every fate woven this session, in order
let cutsceneActive  = false;    // true while a cinematic holds the screen
let cutsceneSpec    = null;
let cutsceneStarted = 0;
let cutsceneVoice   = '';

// ─────────────────────────────────────────────────────────────
//  THREE.JS SETUP
// ─────────────────────────────────────────────────────────────
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x440000);
scene.fog        = new THREE.Fog(0x440000, 12, 70);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
// A second camera for cutscenes, so a cinematic never fights the body camera.
const cineCamera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
// A soft key light riding with the cutscene camera, so the body reads against
// the rock instead of turning into a dark slab.
const cineLight = new THREE.PointLight(0xffd9b0, 0, 22, 1.3);
cineLight.position.set(0.95, 1.15, 0.05);
cineCamera.add(cineLight);
scene.add(cineCamera);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xff6600, 0x440000, 1.0));
const dirLight = new THREE.DirectionalLight(0xffffff, 0.5);
dirLight.position.set(10, 20, 10);
scene.add(dirLight);

// A lamp on the player, so rock close enough to mine is always readable.
const helmetLight = new THREE.PointLight(0xffd2a1, 1.6, 26, 1.6);
helmetLight.position.set(0.2, 0.1, 0);
camera.add(helmetLight);

// The pick in your hands, replaced whenever a deed pays out a better one.
let pickaxe = createPickaxe([]);
pickaxe.name = 'held-pickaxe';
pickaxe.visible = false;
camera.add(pickaxe);

// The body the cutscenes see. In first person you never see your own miner,
// so this stands in for you whenever the camera steps outside your eyes.
const selfModel = createMinerModel(myName);
selfModel.name = 'self-body';
selfModel.visible = false;
// You know your own name; keep it out of your cutscenes.
if (selfModel.userData.parts.tag) selfModel.userData.parts.tag.visible = false;
scene.add(selfModel);

scene.add(camera);

// ─────────────────────────────────────────────────────────────
//  PLAYER SETTINGS
//  Kept in localStorage so the cave feels the same on the next visit. Bad or
//  missing values fall back to the defaults rather than breaking the controls.
// ─────────────────────────────────────────────────────────────
const SETTINGS_KEY = 'fatebinder.settings.v1';
const DEFAULT_SETTINGS = { sensitivity: 1, fov: 75, invertY: false };

function clampNumber(value, lo, hi, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
}

function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    return {
      sensitivity: clampNumber(raw.sensitivity, 0.35, 2.2, DEFAULT_SETTINGS.sensitivity),
      fov: clampNumber(raw.fov, 65, 100, DEFAULT_SETTINGS.fov),
      invertY: raw.invertY === true,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

let settings = loadSettings();

function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* private mode */ }
}

const controls = new PointerLockControls(camera, document.body);
const instructions = document.getElementById('instructions');
const pausePanel = document.getElementById('pause');
let hasStarted = false;
let resumeAfterDilemma = false;

// Look is handled here rather than by PointerLockControls so sensitivity and
// inverted pitch are independent, and so a fate can turn the view inside out
// without touching the player's own settings.
const LOOK_BASE = 0.00215;
const lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');

document.addEventListener('mousemove', (e) => {
  if (!controls.isLocked || cutsceneActive || dilemmaActive) return;
  e.stopImmediatePropagation();
  const scale = LOOK_BASE * settings.sensitivity * fateMods.sense
    * (fateMods.invertLook ? -1 : 1);
  lookEuler.setFromQuaternion(camera.quaternion);
  lookEuler.y -= e.movementX * scale;
  lookEuler.x -= e.movementY * scale * (settings.invertY ? -1 : 1);
  const limit = Math.PI / 2 - 0.01;
  lookEuler.x = Math.max(-limit, Math.min(limit, lookEuler.x));
  camera.quaternion.setFromEuler(lookEuler);
}, true);

function syncSettingsUI() {
  const sens = document.getElementById('set-sens');
  const sensVal = document.getElementById('set-sens-val');
  const fov = document.getElementById('set-fov');
  const fovVal = document.getElementById('set-fov-val');
  const invert = document.getElementById('set-invert');
  if (sens) sens.value = String(settings.sensitivity);
  if (sensVal) sensVal.textContent = settings.sensitivity.toFixed(2);
  if (fov) fov.value = String(settings.fov);
  if (fovVal) fovVal.textContent = `${Math.round(settings.fov)}°`;
  if (invert) invert.checked = settings.invertY;
}

document.getElementById('set-sens')?.addEventListener('input', (e) => {
  settings.sensitivity = clampNumber(e.target.value, 0.35, 2.2, 1);
  saveSettings();
  syncSettingsUI();
});
document.getElementById('set-fov')?.addEventListener('input', (e) => {
  settings.fov = clampNumber(e.target.value, 65, 100, 75);
  saveSettings();
  syncSettingsUI();
  refreshFateStatics();
});
document.getElementById('set-invert')?.addEventListener('change', (e) => {
  settings.invertY = e.target.checked;
  saveSettings();
});
document.getElementById('pause-resume')?.addEventListener('click', () => controls.lock());

instructions.addEventListener('click', () => {
  if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) connect();
  hasStarted = true;
  controls.lock();
  // The cave's voice writes itself in the background from here. The game is
  // already playable; narration falls back to the written voice until a line
  // is ready, and keeps falling back if the download never finishes.
  warmNarrator();
});
controls.addEventListener('lock', () => {
  instructions.style.display = 'none';
  pausePanel.classList.remove('show');
  document.body.classList.add('playing');
});
controls.addEventListener('unlock', () => {
  document.body.classList.remove('playing');
  if (pickaxe) pickaxe.visible = false;
  if (cutsceneActive) endCutscene();

  // A fate question unlocks the mouse so it can be answered. That is not a
  // pause, so neither the menu nor the start screen should appear over it.
  if (dilemmaActive) {
    instructions.style.display = 'none';
    pausePanel.classList.remove('show');
    return;
  }
  if (hasStarted) {
    instructions.style.display = 'none';
    pausePanel.classList.add('show');
    document.getElementById('pause-resume')?.focus();
  } else {
    instructions.style.display = 'flex';
    pausePanel.classList.remove('show');
  }
});

syncSettingsUI();

// ─────────────────────────────────────────────────────────────
//  PROCEDURAL WORLD
// ─────────────────────────────────────────────────────────────
const voxelGeometry = new THREE.BoxGeometry(1, 1, 1);
const voxelDummy = new THREE.Object3D();
// The server owns the world. 0 = empty, 1 = wall, 2 = ore, 3 = gem.
const VOXEL_MATERIALS = [
  null,
  new THREE.MeshLambertMaterial({ color: 0xcc4400 }),
  new THREE.MeshLambertMaterial({ color: 0xffc23d, emissive: 0x8a5200 }),
  new THREE.MeshLambertMaterial({ color: 0x4fe3ff, emissive: 0x0a4a55 }),
];
const CHUNK_VOLUME = CHUNK_SIZE * CHUNK_SIZE * CHUNK_SIZE;
const voxelVisible = new Uint8Array(CHUNK_VOLUME);

class Chunk {
  constructor(cx, cy, cz) {
    this.cx = cx; this.cy = cy; this.cz = cz;
    this.voxels = new Uint8Array(CHUNK_VOLUME);
    this.meshes = [];
    this.requested = false;
    this.loaded = false;
    this.request();
  }

  request() {
    if (this.requested || !ws || ws.readyState !== WebSocket.OPEN) return;
    this.requested = true;
    ws.send(JSON.stringify({
      RequestChunk: { chunk_x: this.cx, chunk_y: this.cy, chunk_z: this.cz },
    }));
  }

  applyData(voxels) {
    this.voxels = Uint8Array.from(voxels);
    this.requested = true;
    this.loaded = true;
    this.buildMesh();
  }

  buildMesh() {
    for (const m of this.meshes) { scene.remove(m); m.dispose(); }
    this.meshes = [];
    const voxels = this.voxels;

    // A block with all six neighbours solid can never be seen. Leaving those
    // blocks out of the instance buffer removes most of the cave's hidden
    // geometry. Chunk-edge blocks stay visible because their far neighbour is
    // not in this chunk; a rebuild after any break restores exposed blocks.
    const solidLocal = (x, y, z) => (
      x >= 0 && x < CHUNK_SIZE && y >= 0 && y < CHUNK_SIZE && z >= 0 && z < CHUNK_SIZE
      && voxels[x + y * CHUNK_SIZE + z * CHUNK_SIZE * CHUNK_SIZE] >= 1
    );
    const buried = (x, y, z) => (
      solidLocal(x - 1, y, z) && solidLocal(x + 1, y, z)
      && solidLocal(x, y - 1, z) && solidLocal(x, y + 1, z)
      && solidLocal(x, y, z - 1) && solidLocal(x, y, z + 1)
    );

    voxelVisible.fill(0);
    const counts = [0, 0, 0];
    for (let z = 0; z < CHUNK_SIZE; z++) {
      for (let y = 0; y < CHUNK_SIZE; y++) {
        for (let x = 0; x < CHUNK_SIZE; x++) {
          const idx = x + y * CHUNK_SIZE + z * CHUNK_SIZE * CHUNK_SIZE;
          const t = voxels[idx];
          if (t < 1 || t > 3 || buried(x, y, z)) continue;
          voxelVisible[idx] = 1;
          counts[t - 1]++;
        }
      }
    }
    if (counts[0] + counts[1] + counts[2] === 0) return;

    const built = [null, null, null];
    for (let t = 0; t < 3; t++) {
      if (counts[t] === 0) continue;
      built[t] = new THREE.InstancedMesh(voxelGeometry, VOXEL_MATERIALS[t + 1], counts[t]);
      built[t].userData.voxelType = t + 1;
    }

    const placed = [0, 0, 0];
    for (let z = 0; z < CHUNK_SIZE; z++) {
      for (let y = 0; y < CHUNK_SIZE; y++) {
        for (let x = 0; x < CHUNK_SIZE; x++) {
          const idx = x + y * CHUNK_SIZE + z * CHUNK_SIZE * CHUNK_SIZE;
          if (!voxelVisible[idx]) continue;
          const t = voxels[idx];
          voxelDummy.position.set(
            this.cx * CHUNK_SIZE + x,
            this.cy * CHUNK_SIZE + y,
            this.cz * CHUNK_SIZE + z,
          );
          voxelDummy.updateMatrix();
          built[t - 1].setMatrixAt(placed[t - 1]++, voxelDummy.matrix);
        }
      }
    }
    for (const m of built) {
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
      scene.add(m);
      this.meshes.push(m);
    }
  }

  setVoxel(x, y, z, type) {
    if (x < 0 || y < 0 || z < 0 || x >= CHUNK_SIZE || y >= CHUNK_SIZE || z >= CHUNK_SIZE) return;
    this.voxels[x + y * CHUNK_SIZE + z * CHUNK_SIZE * CHUNK_SIZE] = type;
  }

  removeVoxel(x, y, z) {
    const idx = x + y * CHUNK_SIZE + z * CHUNK_SIZE * CHUNK_SIZE;
    if (this.voxels[idx] >= 1) { this.voxels[idx] = 0; this.buildMesh(); return true; }
    return false;
  }
}

let worldCx = NaN, worldCy = NaN, worldCz = NaN;

function updateWorld(force = false) {
  const pcx = Math.floor(camera.position.x / CHUNK_SIZE);
  const pcy = Math.floor(camera.position.y / CHUNK_SIZE);
  const pcz = Math.floor(camera.position.z / CHUNK_SIZE);
  if (!force && pcx === worldCx && pcy === worldCy && pcz === worldCz) return;
  worldCx = pcx; worldCy = pcy; worldCz = pcz;
  const activeChunks = new Set();
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        const key = `${pcx + x},${pcy + y},${pcz + z}`;
        activeChunks.add(key);
        if (!chunks[key]) chunks[key] = new Chunk(pcx + x, pcy + y, pcz + z);
        else chunks[key].request();
      }
    }
  }
  for (const key in chunks) {
    if (!activeChunks.has(key)) {
      for (const m of chunks[key].meshes) { scene.remove(m); m.dispose(); }
      delete chunks[key];
    }
  }
}

// ─────────────────────────────────────────────────────────────
//  INPUT
// ─────────────────────────────────────────────────────────────
let moveForward = false, moveBackward = false, moveLeft = false, moveRight = false;
let jumpQueued = false, jumpHeld = false, sprintHeld = false, crouchHeld = false;
let prevTime = performance.now();

document.addEventListener('keydown', e => {
  if (cutsceneActive) {
    e.preventDefault();
    endCutscene();
    return;
  }
  if (e.code === 'Space' && controls.isLocked) e.preventDefault();
  switch (e.code) {
    case 'ArrowUp':    case 'KeyW': moveForward  = true; break;
    case 'ArrowLeft':  case 'KeyA': moveLeft     = true; break;
    case 'ArrowDown':  case 'KeyS': moveBackward = true; break;
    case 'ArrowRight': case 'KeyD': moveRight    = true; break;
    case 'ShiftLeft':  case 'ShiftRight': sprintHeld = true; break;
    case 'KeyC':       crouchHeld = true; break;
    case 'Space':
      if (controls.isLocked && !e.repeat) jumpQueued = true;
      jumpHeld = true;
      break;
    default: break;
  }
});
document.addEventListener('keyup', e => {
  switch (e.code) {
    case 'ArrowUp':    case 'KeyW': moveForward  = false; break;
    case 'ArrowLeft':  case 'KeyA': moveLeft     = false; break;
    case 'ArrowDown':  case 'KeyS': moveBackward = false; break;
    case 'ArrowRight': case 'KeyD': moveRight    = false; break;
    case 'ShiftLeft':  case 'ShiftRight': sprintHeld = false; break;
    case 'KeyC':       crouchHeld = false; break;
    case 'Space':      jumpHeld = false; break;
    default: break;
  }
});

// ─────────────────────────────────────────────────────────────
//  WEBSOCKET + MESSAGE DISPATCHER
// ─────────────────────────────────────────────────────────────
let retries = 0;
let hasConnected = false;
let lastMoveX = NaN, lastMoveY = NaN, lastMoveZ = NaN;
const RETRY_DELAYS = [2000, 4000, 8000, 15000, 30000];

function connect() {
  // The game server listens on port 4000. Match the page's protocol: an https
  // page needs wss, a plain http page needs ws. Set WS_URL in client/config.js
  // to point somewhere else entirely.
  const wsHost   = window.location.hostname;
  const wsScheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
  const wsUrl    = CFG.WS_URL || `${wsScheme}://${wsHost}:4000`;
  ws = new WebSocket(wsUrl);

  ws.onopen = () => {
    hasConnected = true;
    retries = 0;
    document.getElementById('hud-room').innerText = `Room: ${ROOM_ID}`;
    ws.send(JSON.stringify({ Join: { room_id: ROOM_ID, name: myName } }));
    lastMoveX = lastMoveY = lastMoveZ = NaN;
    updateWorld(true);
  };

  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);

    // ── FatePrompt ──────────────────────────────────────────────
    if (msg.FatePrompt) {
      const { question, choices } = msg.FatePrompt;
      // The cave asks what the weaver decided to ask, based on the last answer.
      const asked = pendingFateQuestion || question;
      const answers = pendingFateQuestion ? (pendingFateChoices || choices) : choices;
      pendingFateQuestion = null;
      pendingFateChoices = null;
      currentQuestion = asked;
      warmModel();
      showFateModal(asked, answers);
      return;
    }

    // ── FateStrike (a consequence that lands on one screen) ────
    if (msg.FateStrike) {
      const strike = msg.FateStrike;
      if (strike.target_id === myId) {
        handleFateStrike(strike);
      } else {
        const who = otherPlayers[strike.target_id]?.name || 'another miner';
        showEchoNotification(`${who} takes what the cave made.`);
      }
      return;
    }

    // ── FateResult ─────────────────────────────────────────────
    if (msg.FateResult) {
      const { effect } = msg.FateResult;
      return;
    }

    // ── ResolvedFate (full AI resolution) ──────────────────────
    if (msg.ResolvedFate) {
      const rf = msg.ResolvedFate;
      // The consequence itself arrives as a FateStrike, which carries the
      // exact body change and the words that caused it. This message is for
      // the chronicle and for remembering what other players said.
      if (rf.player_id !== myId) {
        moralHistory.push({
          question:  rf.next_question || sourceQuestion(rf),
          answer:    rf.player_answer,
          title:     rf.title,
          world_note: rf.effect?.world_note ?? '',
          timestamp:  Date.now(),
        });
      }
      // Remember a teammate's words, keyed by the player who actually spoke.
      const sourceId = rf.source_id ?? rf.player_id;
      if (sourceId !== myId && rf.player_answer) {
        otherVoices[sourceId] = {
          id:       sourceId,
          name:     rf.source_name || otherPlayers[sourceId]?.name || 'Another miner',
          answer:   rf.player_answer,
          question: sourceQuestion(rf),
          at:       Date.now(),
        };
      }
      return;
    }

    // ── ChunkData (server terrain) ──────────────────────────────
    if (msg.ChunkData) {
      const cd = msg.ChunkData;
      const [cx, cy, cz] = cd.chunk;
      const key = `${cx},${cy},${cz}`;
      const chunk = chunks[key] ?? (chunks[key] = new Chunk(cx, cy, cz));
      chunk.applyData(cd.voxels);
      return;
    }

    // ── StateSync ───────────────────────────────────────────────
    if (msg.StateSync) {
      const sync = msg.StateSync;
      let crewCount = 0;
      for (const uuid in sync.players) {
        const pData = sync.players[uuid];
        crewCount += 1;
        if (uuid === myId) {
          const nextOre = pData.ore_count ?? oreCount;
          if (nextOre !== oreCount) {
            oreCount = nextOre;
            recordDeedEvent({ type: 'ore', value: oreCount });
            hudOreEl.textContent = `Ore: ${oreCount}`;
          }
          continue;
        }
        if (!otherPlayers[uuid]) {
          const mesh = createMinerModel(pData.name);
          mesh.name = `miner:${uuid}`;
          // The server speaks in eye height; the model stands on its feet.
          mesh.position.set(pData.position[0], pData.position[1] - EYE_HEIGHT, pData.position[2]);
          scene.add(mesh);
          otherPlayers[uuid] = {
            mesh,
            targetPos: new THREE.Vector3(pData.position[0], pData.position[1] - EYE_HEIGHT, pData.position[2]),
            heading: 0,
            name: pData.name,
            health: pData.health ?? 100,
            ore: pData.ore_count ?? 0,
          };
        } else {
          const p = otherPlayers[uuid];
          p.targetPos.set(pData.position[0], pData.position[1] - EYE_HEIGHT, pData.position[2]);
          p.name   = pData.name ?? p.name;
          p.health = pData.health ?? p.health;
          p.ore    = pData.ore_count ?? p.ore;
        }
      }
      for (const uuid in otherPlayers) {
        if (!sync.players[uuid]) {
          scene.remove(otherPlayers[uuid].mesh);
          disposeModel(otherPlayers[uuid].mesh);
          delete otherPlayers[uuid];
        }
      }
      const crewText = `Crew: ${crewCount}`;
      if (hudCrewEl.textContent !== crewText) hudCrewEl.textContent = crewText;

      if (sync.chunk_deltas && sync.chunk_deltas.length > 0) {
        const grouped = new Map();
        for (const d of sync.chunk_deltas) {
          const key = `${d.chunk_x},${d.chunk_y},${d.chunk_z}`;
          (grouped.get(key) ?? (grouped.set(key, []), grouped.get(key))).push(d);
        }
        for (const [key, changes] of grouped.entries()) {
          if (!chunks[key]) {
            const [cx, cy, cz] = key.split(',').map(Number);
            chunks[key] = new Chunk(cx, cy, cz);
          }
          const c = chunks[key];
          for (const ch of changes) c.setVoxel(ch.x, ch.y, ch.z, ch.solid ? 1 : 0);
          c.buildMesh();
        }
      }
      return;
    }

    // ── Welcome ─────────────────────────────────────────────────
    if (msg.Welcome) {
      myId = msg.Welcome.id;
      body = createBodyState();
      spawned = false;
      return;
    }

    // ── FateEvent ───────────────────────────────────────────────
    if (msg.FateEvent) {
      const msgDiv = document.getElementById('hud-msg');
      msgDiv.innerText = msg.FateEvent.msg;
      let shakeTime = 0.5;
      const iv = setInterval(() => {
        if (shakeTime <= 0) { clearInterval(iv); setTimeout(() => { msgDiv.innerText = ''; }, 3000); return; }
        camera.position.x += (Math.random() - 0.5) * 0.5;
        camera.position.y += (Math.random() - 0.5) * 0.5;
        camera.position.z += (Math.random() - 0.5) * 0.5;
        shakeTime -= 0.05;
      }, 50);
      return;
    }

    // ── Error ───────────────────────────────────────────────────
    if (msg.Error) {
      console.error('[WS] Server error:', msg.Error);
    }
  };

  ws.onclose = () => {
    // A hosted server sleeps when nobody is using it, and every reconnection
    // wakes it again. So only retry while somebody is actually playing, or on
    // the first load where a cold start looks exactly like a failure.
    const worthRetrying = controls.isLocked || !hasConnected;
    if (!worthRetrying || retries >= RETRY_DELAYS.length) {
      document.getElementById('hud-room').innerText = 'Disconnected. Click to rejoin.';
      return;
    }
    document.getElementById('hud-room').innerText = 'Disconnected. Retrying…';
    setTimeout(connect, RETRY_DELAYS[retries++]);
  };
}

connect();

// ─────────────────────────────────────────────────────────────
//  FATE MODAL
// ─────────────────────────────────────────────────────────────
function showFateModal(question, choices) {
  dilemmaActive = true;
  miningHeld = false;
  // The mouse has to come back to answer. Remember whether the player was in
  // the cave so the pointer can be returned the moment they submit.
  resumeAfterDilemma = controls.isLocked;
  if (resumeAfterDilemma) document.exitPointerLock();

  const modal      = document.getElementById('fate-modal');
  const questionEl = document.getElementById('fate-question');
  const choicesEl  = document.getElementById('fate-choices');

  questionEl.textContent = question;
  choicesEl.innerHTML = '';

  // Quick-choice buttons pre-fill the textarea
  for (const choice of choices) {
    const btn = document.createElement('button');
    btn.className = 'fate-btn';
    btn.textContent = choice;
    btn.addEventListener('click', () => {
      document.getElementById('fate-answer').value = choice;
    });
    choicesEl.appendChild(btn);
  }

  modal.classList.add('show');
  document.getElementById('fate-answer').value = '';
  document.getElementById('fate-answer').focus();
}

// Submit button from index.html — bound once here so it works even if the
// script module runs before the DOM is fully painted.
document.getElementById('fate-answer').addEventListener('input', (e) => {
  e.target.placeholder = 'Answer in your own words...';
});

document.getElementById('fate-submit').addEventListener('click', async () => {
  if (!dilemmaActive) return;
  const answerEl = document.getElementById('fate-answer');
  const answer = answerEl.value.trim();
  if (!answer) {
    answerEl.placeholder = 'The cave needs an answer first.';
    answerEl.focus();
    return;
  }
  const question = currentQuestion;
  dilemmaActive = false;
  document.getElementById('fate-modal').classList.remove('show');
  if (resumeAfterDilemma) {
    resumeAfterDilemma = false;
    controls.lock();
  }
  await submitFateQuestion(question, answer);
});

function showEchoNotification(text) {
  const n = document.getElementById('echoNotif');
  n.textContent = text;
  n.style.display = 'block';
  setTimeout(() => { n.style.display = 'none'; }, 6000);
}

function hudLog(text) {
  const el = document.getElementById('hud-msg');
  if (el) el.innerText = text;
}

function sourceQuestion(msg) {
  return msg?.source_question || msg?.next_question || '(AI next)';
}

function clampHealth(value) {
  return Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
}

function setHealth(value) {
  health = clampHealth(value);
  const hpEl = document.getElementById('hud-hp');
  if (hpEl) hpEl.innerText = `HP: ${health}`;
  if (health <= 0) downedUntil = performance.now() + 4600;
  else downedUntil = 0;
  updateCondition();
}

function updateCondition() {
  const bleed = document.getElementById('bleed-overlay');
  if (bleed) {
    const hurt = health < 55 ? (55 - health) / 55 : 0;
    bleed.style.opacity = String(Math.min(0.72, hurt * 0.85));
  }
  document.body.classList.toggle('downed', health <= 0);
}

function queueCaveVoice(text) {
  const clean = String(text ?? '').trim();
  if (!clean) return;
  caveVoiceQueue.push(clean);
  pumpCaveVoice();
}

function pumpCaveVoice() {
  if (caveVoiceBusy || caveVoiceQueue.length === 0) return;
  const card = document.getElementById('cave-voice');
  const textEl = card?.querySelector('.cave-voice-text');
  if (!card || !textEl) return;
  caveVoiceBusy = true;
  const text = caveVoiceQueue.shift();
  textEl.textContent = text;
  card.classList.add('show');
  clearTimeout(caveVoiceTimer);
  const dwell = Math.min(15000, 5600 + text.length * 28);
  caveVoiceTimer = setTimeout(() => {
    card.classList.remove('show');
    caveVoiceBusy = false;
    if (caveVoiceQueue.length) setTimeout(pumpCaveVoice, 420);
  }, dwell);
}

// ─────────────────────────────────────────────────────────────
//  CUTSCENES
//  A large fate steps outside your eyes for a moment. The player body is
//  visible, the camera moves, and the cave's telling waits until the scene is
//  over so the words and the picture do not talk over each other.
// ─────────────────────────────────────────────────────────────
function clearHeldInput() {
  moveForward = moveBackward = moveLeft = moveRight = false;
  sprintHeld = false;
  crouchHeld = false;
  jumpHeld = false;
  jumpQueued = false;
}

function playCutscene(spec, voiceLine) {
  if (!spec || cutsceneActive || dilemmaActive || !spawned || health <= 0) {
    queueCaveVoice(voiceLine);
    return;
  }

  cutsceneActive = true;
  cutsceneSpec = spec;
  cutsceneStarted = performance.now();
  cutsceneVoice = voiceLine || '';
  clearHeldInput();

  selfModel.position.set(body.x, body.y - 1.6, body.z);
  selfModel.rotation.y = camera.rotation.y;
  selfModel.visible = true;
  if (pickaxe) pickaxe.visible = false;

  const eyebrow = document.querySelector('#cutscene .cutscene-eyebrow');
  const caption = document.querySelector('#cutscene .cutscene-caption');
  if (eyebrow) eyebrow.textContent = spec.eyebrow;
  if (caption) caption.textContent = spec.caption;
  document.body.classList.add('cutscene');
  cineLight.intensity = 8;
}

function endCutscene() {
  if (!cutsceneActive) return;
  cutsceneActive = false;
  cutsceneSpec = null;
  selfModel.visible = false;
  cineLight.intensity = 0;
  document.body.classList.remove('cutscene');
  const line = cutsceneVoice;
  cutsceneVoice = '';
  if (line) queueCaveVoice(line);
}

// Walk out from the subject and stop short of the first solid voxel, so a
// cutscene never ends up buried in a wall.
function clearCameraDistance(fx, fy, fz, x, y, z) {
  const dx = x - fx, dy = y - fy, dz = z - fz;
  const want = Math.hypot(dx, dy, dz);
  if (want < 0.001) return { x, y, z };
  const ux = dx / want, uy = dy / want, uz = dz / want;
  let clear = 0;
  for (let d = 0.5; d <= want; d += 0.15) {
    const px = fx + ux * d, py = fy + uy * d, pz = fz + uz * d;
    if (solidAt(Math.round(px), Math.round(py), Math.round(pz))) break;
    clear = d;
  }
  if (clear === 0) return { x: fx + ux * 0.4, y: fy + uy * 0.4, z: fz + uz * 0.4 };
  const d = Math.min(want, Math.max(0.5, clear - 0.25));
  return { x: fx + ux * d, y: fy + uy * d, z: fz + uz * d };
}

function tickCutscene(now) {
  if (!cutsceneActive || !cutsceneSpec) return;
  const spec = cutsceneSpec;
  const elapsed = (now - cutsceneStarted) / 1000;
  const duration = spec.duration / 1000;
  const t = Math.min(1, elapsed / duration);
  const ease = t * t * (3 - 2 * t);

  // The body stands where the eyes are, one eye-height below them.
  const feetY = body.y - 1.6;
  const focusY = feetY + 1.15;
  camera.getWorldDirection(forwardVec);
  forwardVec.y = 0;
  if (forwardVec.lengthSq() < 0.0001) forwardVec.set(0, 0, -1);
  forwardVec.normalize();
  const fx = forwardVec.x, fz = forwardVec.z;
  const rx = -fz, rz = fx;

  let x = 0, y = 0, z = 0, lookY = focusY, roll = 0, fov = 60;

  if (spec.kind === 'dark') {
    const r = 4.0 - 1.1 * ease;
    x = body.x + fx * r + rx * Math.sin(ease * 1.4) * 0.35;
    z = body.z + fz * r + rz * Math.sin(ease * 1.4) * 0.35;
    y = focusY + 0.5 - 0.15 * ease;
    lookY = focusY + 0.05;
    fov = 44 + 6 * ease;
    roll = Math.sin(elapsed * 1.3) * 0.006;
  } else if (spec.kind === 'motion') {
    const r = 3.4 - 1.1 * ease;
    x = body.x + rx * r + fx * (1.4 - ease * 0.5);
    z = body.z + rz * r + fz * (1.4 - ease * 0.5);
    y = feetY + 0.35 + 0.55 * ease;
    lookY = focusY + 0.35;
    fov = 62 + 6 * ease;
    const shake = Math.sin(elapsed * 34) * 0.045 * (1 - ease);
    x += shake; y += shake * 0.7;
  } else if (spec.kind === 'colour') {
    const angle = 0.7 + ease * 2.6;
    const r = 2.9 - 0.5 * ease;
    x = body.x + Math.cos(angle) * r;
    z = body.z + Math.sin(angle) * r;
    y = focusY + 0.35 + Math.sin(ease * Math.PI) * 0.25;
    fov = 52 + 8 * ease;
    roll = Math.sin(ease * Math.PI * 2) * 0.04;
  } else {
    // deep: start close behind the shoulder, then pull away into the tunnel.
    const r = 1.8 + 3.4 * ease;
    x = body.x - fx * r + rx * (0.7 + ease * 0.8);
    z = body.z - fz * r + rz * (0.7 + ease * 0.8);
    y = focusY + 0.55 + 0.5 * ease;
    fov = 56 - 6 * ease;
  }

  const cam = clearCameraDistance(body.x, focusY, body.z, x, y, z);
  cineCamera.position.set(cam.x, cam.y, cam.z);
  cineCamera.lookAt(body.x, lookY, body.z);
  cineCamera.rotation.z += roll;
  if (Math.abs(cineCamera.fov - fov) > 0.01) {
    cineCamera.fov = fov;
    cineCamera.updateProjectionMatrix();
  }

  if (elapsed >= duration) endCutscene();
}

function strikeEffect(strike) {
  return {
    id: `${strike.kind}:${strike.pole}:${strike.tier}:${strike.magnitude}`,
    family: strike.kind,
    pole: strike.pole,
    tier: Number(strike.tier) || 3,
    magnitude: Number(strike.magnitude) || 0,
    duration: Number(strike.duration) || 20,
    note: strike.note || '',
  };
}

// A consequence landing on this screen. The client already knows the exact
// body change the server applied, so the cave's telling and the game agree.
function handleFateStrike(strike) {
  applyFateStrike(strike);

  const hpDelta = Number(strike.hp_delta) || 0;
  const oreMultiplier = Number.isFinite(Number(strike.ore_multiplier))
    ? Number(strike.ore_multiplier) : 1;
  let healthAfter = health;
  if (hpDelta) {
    healthAfter = clampHealth(health + hpDelta);
    setHealth(healthAfter);
  }

  const sourceId = strike.source_id ?? strike.target_id;
  const fromOther = Boolean(sourceId && sourceId !== strike.target_id);
  const sourceAnswer = strike.source_answer || '';
  const effect = strikeEffect(strike);
  const reading = readAnswer(sourceAnswer);
  const seed = `${sourceId}|${sourceAnswer}|${strike.target_id}|${strike.kind}|${strike.pole}|${strike.tier}|${strike.magnitude}`;

  // A line the cave wrote for itself, if one is ready. Empty otherwise, in
  // which case the authored opening speaks instead.
  const caveOpening = takeCaveLine();

  let telling = '';
  if (fromOther && shouldTellSource(seed)) {
    telling = witnessNarration({
      sourceName: strike.source_name || otherPlayers[sourceId]?.name || 'Another miner',
      sourceAnswer,
      effect,
      hpDelta,
      oreMultiplier,
      healthAfter,
      seed,
      opening: caveOpening,
    });
  } else if (fromOther) {
    telling = hiddenNarration({ effect, hpDelta, oreMultiplier, healthAfter, seed, opening: caveOpening });
  } else {
    telling = narrate({
      answer: sourceAnswer,
      effect,
      reading,
      hpDelta,
      oreMultiplier,
      seed,
      opening: caveOpening,
    });
  }

  // Big consequences get a scene; the telling waits until it is over. Small
  // ones go straight to the cave's voice, where they belong.
  const cinematic = cutsceneFor({ reading, effect, healthAfter, fromOther });
  if (cinematic) playCutscene(cinematic, telling);
  else queueCaveVoice(telling);

  // A wound is physical: the view kicks and the body is shoved back.
  if (hpDelta < 0) {
    const harm = Math.abs(hpDelta);
    viewShake = Math.max(viewShake, Math.min(1, 0.25 + harm / 24));
    camera.getWorldDirection(forwardVec);
    forwardVec.y = 0;
    if (forwardVec.lengthSq() > 0) forwardVec.normalize();
    const push = Math.min(7, 1.1 + harm * 0.12);
    body = applyImpulse(
      body,
      -forwardVec.x * push,
      Math.min(4.8, 1.1 + harm * 0.06),
      -forwardVec.z * push,
    );
    camera.position.set(body.x, body.y, body.z);
  }
}

// ─────────────────────────────────────────────────────────────
//  THE CAVE'S DEEDS
//  Small tasks, told in order, each one paying out gear. The counters live in
//  fate/deeds.js so the same list can be tested without a browser.
// ─────────────────────────────────────────────────────────────
function refreshDeedPanel() {
  const panel = document.getElementById('deed-panel');
  if (!panel) return;
  const titleEl = panel.querySelector('.deed-title');
  const lineEl  = panel.querySelector('.deed-line');
  const countEl = panel.querySelector('.deed-count');
  const fillEl  = panel.querySelector('.deed-bar-fill');
  const deed    = currentDeed(deedProgress);

  if (!deed) {
    titleEl.textContent = 'Nothing left to ask';
    lineEl.textContent  = 'The cave is quiet. Take the ore and go home.';
    countEl.textContent = '';
    fillEl.style.width  = '100%';
    return;
  }

  const { have, need } = progressTowards(deedProgress, deed);
  titleEl.textContent = deed.title;
  lineEl.textContent  = deed.line;
  countEl.textContent = progressLabel(deed, have, need);
  fillEl.style.width  = `${Math.round((have / need) * 100)}%`;
}

let deedToastBusy = false;
const deedToastQueue = [];

function showDeedToast(deed) {
  deedToastQueue.push(deed);
  pumpDeedToasts();
}

function pumpDeedToasts() {
  if (deedToastBusy || deedToastQueue.length === 0) return;
  const deed = deedToastQueue.shift();
  const toast = document.getElementById('deed-toast');
  if (!toast) return;
  toast.querySelector('.deed-toast-text').textContent = deed.done;
  toast.querySelector('.deed-toast-reward').textContent =
    deed.id === 'hundred-ore' ? 'The cave has nothing left to ask.' : `You earned: ${deed.reward.name}`;
  toast.classList.add('show');
  deedToastBusy = true;
  setTimeout(() => {
    toast.classList.remove('show');
    deedToastBusy = false;
    setTimeout(pumpDeedToasts, 600);
  }, 7500);
}

function refreshOreGlow() {
  const ore = VOXEL_MATERIALS[2];
  const gem = VOXEL_MATERIALS[3];
  if (ore) ore.emissiveIntensity = gear.oreGlow;
  if (gem) gem.emissiveIntensity = gear.oreGlow;
}

function applyGear() {
  gear = gearFrom(deedProgress);
  recomputeFates();
  refreshOreGlow();
  const names = rewardNames(deedProgress);
  const el = document.getElementById('hud-gear');
  if (el) el.innerText = `Gear: ${names.length ? names[names.length - 1] : 'bare hands'}`;

  // Swap the model in your hands for the pick the new gear describes.
  if (pickaxe) {
    camera.remove(pickaxe);
    disposeModel(pickaxe);
  }
  pickaxe = createPickaxe(names);
  pickaxe.visible = controls.isLocked && spawned && !cutsceneActive;
  camera.add(pickaxe);
}

// Every deed-relevant thing a player does comes through here.
function recordDeedEvent(event) {
  const { progress, completed } = noteEvent(deedProgress, event);
  deedProgress = progress;
  refreshDeedPanel();
  if (completed.length === 0) return;

  for (const deed of completed) {
    hudLog(`The cave marks it done: ${deed.title.toLowerCase()}.`);
    showDeedToast(deed);
  }
  applyGear();
}

// ─────────────────────────────────────────────────────────────
//  FATE WEAVING
// ─────────────────────────────────────────────────────────────
function hudNumber(id, fallback) {
  const raw = document.getElementById(id)?.innerText ?? '';
  const n = parseInt(raw.replace(/[^0-9-]/g, ''), 10);
  return Number.isFinite(n) ? n : fallback;
}

async function submitFateQuestion(question, answer) {

  // Everyone in the room, us included. The fate is going to land on somebody
  // else, so the party has to be accurate about who is still standing.
  const party = [
    { id: myId, name: myName, health: hudNumber('hud-hp', 100), ore: hudNumber('hud-ore', 0) },
    ...Object.entries(otherPlayers).map(([id, p]) => ({
      id, name: p.name, health: p.health ?? 100, ore: p.ore ?? 0,
    })),
  ];

  let result = null;

  try {
    result = await weaveFateWithModel({
      answer,
      question,
      actor:   { id: myId, name: myName },
      party,
      chronicle: fateChronicle,
      others:    Object.values(otherVoices).filter((v) => Date.now() - v.at < 30 * 60 * 1000),
      seed:      myId ?? 'solo',
    });
  } catch (e) {
    console.error('[FATE] weave failed:', e);
    hudLog('The thread will not take. Answer again.');
    return;
  }

  if (result.chronicle) fateChronicle = result.chronicle;
  moralHistory.push({ question, answer, title: result.title, timestamp: Date.now() });

  // Hold the weaver's next question until the cave is ready to ask it.
  pendingFateQuestion = result.next_question ?? null;
  pendingFateChoices  = result.next_choices ?? result.effect?.suggested_choices ?? null;

  // Whoever the engine picked carries the consequence. Alone in the dark, that
  // is us, and the engine says so itself.
  const targetId = result.target.id ?? myId;

  const fateEffect = {
    hp_delta:          result.effect.hp_delta,
    ore_multiplier:    result.effect.ore_multiplier,
    world_note:        result.effect.world_note,
    effect_type:       result.effect.effect_type,
    effect_amount:     0,   // payload rides on the deltas, not a second channel
    suggested_choices: result.effect.suggested_choices,
    local_kind:        result.effect.local_kind ?? '',
    local_pole:        result.effect.local_pole ?? '',
    local_magnitude:   result.effect.local_magnitude ?? 0,
    local_duration:    result.effect.local_duration ?? 0,
    local_tier:        result.effect.local_tier ?? result.meta?.tier ?? 3,
    local_note:        result.effect.local_note ?? result.effect.world_note ?? '',
  };


  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      ResolvedMoralChoice: {
        player_id:       targetId,
        title:           result.title,
        effect:          fateEffect,
        next_question:   result.next_question,
        player_answer:   answer,
        source_id:       myId,
        source_name:     myName,
        source_question: question,
      },
    }));
    recordDeedEvent({ type: 'answer' });
  }

  hudLog(`${result.title} — ${result.target.name ?? 'you'}`);
  // When the fate turns on the speaker, wait for the cave's own telling from
  // the server so the same consequence is not announced twice.
  if (targetId !== myId) {
    showEchoNotification(`${result.title}: ${result.narrative}`);
  }
}

// ─────────────────────────────────────────────────────────────
//  POSITION BROADCAST (~10 Hz)
// ─────────────────────────────────────────────────────────────
setInterval(() => {
  if (ws && ws.readyState === WebSocket.OPEN && controls.isLocked) {
    const p = camera.position;
    if (p.x === lastMoveX && p.y === lastMoveY && p.z === lastMoveZ) return;
    lastMoveX = p.x; lastMoveY = p.y; lastMoveZ = p.z;
    ws.send(JSON.stringify({ Move: { position: [p.x, p.y, p.z], rotation: [0, 0] } }));
  }
}, 100);

// ─────────────────────────────────────────────────────────────
//  MINING
// ─────────────────────────────────────────────────────────────
const raycaster = new THREE.Raycaster();
const particles = [];

const MINE_COLOURS = { rock: 0xcc4400, ore: 0xffc23d, gem: 0x63e6ff };

function createMineParticles(pos, kind = 'rock') {
  const count = kind === 'gem' ? 26 : 20;
  const positions = new Float32Array(count * 3);
  const velocities = [];
  for (let i = 0; i < count; i++) {
    positions[i * 3]     = pos.x;
    positions[i * 3 + 1] = pos.y;
    positions[i * 3 + 2] = pos.z;
    velocities.push(new THREE.Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5));
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const pts = new THREE.Points(geom, new THREE.PointsMaterial({
    color: MINE_COLOURS[kind] ?? MINE_COLOURS.rock,
    size: kind === 'gem' ? 0.24 : 0.2,
  }));
  scene.add(pts);
  particles.push({ mesh: pts, velocities, age: 0 });
}

// True when the middle of the screen is on rock close enough to break. Walks
// the voxel grid instead of raycasting meshes, which is far cheaper per frame.
function voxelInReach() {
  camera.getWorldDirection(forwardVec);
  for (let d = 0.4; d <= 8 * fateMods.reach; d += 0.25) {
    const bx = Math.round(camera.position.x + forwardVec.x * d);
    const by = Math.round(camera.position.y + forwardVec.y * d);
    const bz = Math.round(camera.position.z + forwardVec.z * d);
    if (solidAt(bx, by, bz)) return true;
  }
  return false;
}

let miningHeld = false;
let mineCooldown = 0;

// Break whatever solid block the middle of the screen is on, if it is close
// enough. Returns true when a block actually came away.
function mineAtCrosshair() {
  if (!controls.isLocked || dilemmaActive || cutsceneActive) return false;
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  let bestDst = Infinity, best = null, bestChunk = null;
  for (const key in chunks) {
    for (const mesh of chunks[key].meshes) {
      const hits = raycaster.intersectObject(mesh);
      if (hits.length > 0 && hits[0].distance < 8 * fateMods.reach && hits[0].distance < bestDst) {
        bestDst = hits[0].distance; best = hits[0]; bestChunk = chunks[key];
      }
    }
  }
  if (!bestChunk || !best) return false;

  const p = best.point.clone().sub(best.face.normal.clone().multiplyScalar(0.5));
  const gx = Math.round(p.x), gy = Math.round(p.y), gz = Math.round(p.z);
  const lx = ((gx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
  const ly = ((gy % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
  const lz = ((gz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
  const blockIndex = lx + ly * CHUNK_SIZE + lz * CHUNK_SIZE * CHUNK_SIZE;
  const blockType = bestChunk.voxels[blockIndex];
  if (!bestChunk.removeVoxel(lx, ly, lz)) return false;

  const kind = blockType === 3 ? 'gem' : blockType === 2 ? 'ore' : 'rock';
  recordDeedEvent({ type: 'mine', block: kind });
  createMineParticles(new THREE.Vector3(gx, gy, gz), kind);
  swingPickaxe(pickaxe);
  viewShake = Math.max(viewShake, kind === 'gem' ? 0.1 : 0.05);

  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      Mine: { chunk_x: bestChunk.cx, chunk_y: bestChunk.cy, chunk_z: bestChunk.cz, x: lx, y: ly, z: lz },
    }));
  }
  return true;
}

document.addEventListener('mousedown', e => {
  if (cutsceneActive) { endCutscene(); return; }
  if (!controls.isLocked || e.button !== 0 || dilemmaActive) return;
  // The first click always bites immediately; holding the button keeps the
  // pick working at a steady rhythm instead of asking for a click per block.
  miningHeld = true;
  mineCooldown = 0.2;
  mineAtCrosshair();
});

document.addEventListener('mouseup', (e) => {
  if (e.button === 0) miningHeld = false;
});
window.addEventListener('blur', () => { miningHeld = false; });
document.addEventListener('contextmenu', (e) => e.preventDefault());

// ─────────────────────────────────────────────────────────────
//  WALKING THE WORLD
// ─────────────────────────────────────────────────────────────
const UP            = new THREE.Vector3(0, 1, 0);
const forwardVec    = new THREE.Vector3();
const rightVec      = new THREE.Vector3();
const PLAYER_RADIUS = 0.35;
const EYE_HEIGHT    = 1.6;
let spawned         = false;
let aimClock        = 0;
let body            = createBodyState();
let viewBob         = 0;
let viewBobX        = 0;
let viewBobY        = 0;
let viewLean        = 0;
let landingDip      = 0;
let viewShake       = 0;
let caveVoiceTimer  = null;
let caveVoiceQueue  = [];
let caveVoiceBusy   = false;
let health          = 100;
let downedUntil     = 0;
let downedTilt      = 0;

const crosshairEl = document.getElementById('crosshair');
const hudOreEl = document.getElementById('hud-ore');
const hudCrewEl = document.getElementById('hud-ping');

// The server owns the voxels, so ask it rather than guessing at noise.
function solidAt(bx, by, bz) {
  const size = CHUNK_SIZE;
  const cx = Math.floor(bx / size), cy = Math.floor(by / size), cz = Math.floor(bz / size);
  const chunk = chunks[`${cx},${cy},${cz}`];
  if (!chunk) return false;
  const lx = bx - cx * size, ly = by - cy * size, lz = bz - cz * size;
  return chunk.voxels[lx + ly * size + lz * size * size] >= 1;
}

function chunkLoadedAt(x, y, z) {
  const size = CHUNK_SIZE;
  const chunk = chunks[`${Math.floor(x / size)},${Math.floor(y / size)},${Math.floor(z / size)}`];
  return !!chunk && chunk.loaded;
}

// Nearest patch of open floor with room to stand and step, so nobody starts
// wedged in a pocket of rock. Waits for a decent slice of terrain first, so a
// few early chunks cannot decide where a player begins.
function findSpawn() {
  const loaded = Object.values(chunks).filter(c => c.loaded);
  if (loaded.length < 12) return null;

  const floors = [];
  for (const c of loaded) {
    for (let i = 0; i < c.voxels.length; i++) {
      if (c.voxels[i] < 1) continue;
      const x = i % CHUNK_SIZE, y = Math.floor(i / CHUNK_SIZE) % CHUNK_SIZE, z = Math.floor(i / (CHUNK_SIZE * CHUNK_SIZE));
      const wx = c.cx * CHUNK_SIZE + x, wy = c.cy * CHUNK_SIZE + y, wz = c.cz * CHUNK_SIZE + z;
      if (solidAt(wx, wy + 1, wz) || solidAt(wx, wy + 2, wz)) continue;
      floors.push([wx, wy, wz, wx * wx + wz * wz]);
    }
  }
  if (floors.length === 0) return null;
  floors.sort((a, b) => a[3] - b[3]);
  const fallback = [floors[0][0], floors[0][1] + 2.1, floors[0][2]];

  let best = null, bestScore = -1;
  for (const [wx, wy, wz] of floors.slice(0, 24)) {
    let roomy = true;
    for (let dx = -1; dx <= 1 && roomy; dx++)
      for (let dz = -1; dz <= 1 && roomy; dz++)
        for (let dy = 1; dy <= 2 && roomy; dy++)
          if (solidAt(wx + dx, wy + dy, wz + dz)) roomy = false;
    if (!roomy) continue;
    let score = 0;
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++)
        for (let dy = 1; dy <= 3; dy++)
          if (!solidAt(wx + dx, wy + dy, wz + dz)) score++;
    if (score > bestScore) { bestScore = score; best = [wx, wy + 2.1, wz]; }
  }
  return best ?? fallback;
}

// Start looking at open cave rather than a wall six inches from your face.
function faceOpenSpace(x, y, z) {
  const eye = Math.round(y);
  let bestDir = null, bestRun = -1;
  for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]]) {
    let run = 0;
    for (let i = 1; i <= 6; i++) {
      if (solidAt(Math.round(x) + dx * i, eye, Math.round(z) + dz * i)) break;
      if (solidAt(Math.round(x) + dx * i, eye - 1, Math.round(z) + dz * i)) break;
      run++;
    }
    if (run > bestRun) { bestRun = run; bestDir = [dx, dz]; }
  }
  if (bestRun > 0) camera.rotation.set(0, Math.atan2(-bestDir[0], -bestDir[1]), 0);
}

// Nearest air above a point inside rock.
function liftOut(x, y, z) {
  for (let dy = 0; dy <= 10; dy += 0.25) {
    if (!bodyHits(x, y + dy, z)) return y + dy;
  }
  return y;
}

// True if a body standing at eye height y would overlap rock.
function bodyHits(x, y, z) {
  const minX = Math.round(x - PLAYER_RADIUS), maxX = Math.round(x + PLAYER_RADIUS);
  const minY = Math.round(y - EYE_HEIGHT + 0.05), maxY = Math.round(y + 0.15);
  const minZ = Math.round(z - PLAYER_RADIUS), maxZ = Math.round(z + PLAYER_RADIUS);
  for (let bx = minX; bx <= maxX; bx++)
    for (let by = minY; by <= maxY; by++)
      for (let bz = minZ; bz <= maxZ; bz++)
        if (solidAt(bx, by, bz)) return true;
  return false;
}

// ─────────────────────────────────────────────────────────────
//  FATE CONSEQUENCES
//  The weaver decides which of the 500 fates lands on whom. These are the
//  hands and eyes it changes: speed, weight, reach, light, sight, and the
//  feel of the cave around the player who carries the consequence.
// ─────────────────────────────────────────────────────────────
function makeFateLayer(id, extra) {
  const el = document.createElement('div');
  el.id = id;
  Object.assign(el.style, {
    position: 'fixed',
    inset: '0',
    pointerEvents: 'none',
    zIndex: '5',
    opacity: '0',
    transition: 'opacity 0.45s ease',
  }, extra || {});
  document.body.appendChild(el);
  return el;
}

const fateTintEl     = makeFateLayer('fate-tint', { mixBlendMode: 'overlay' });
const fateVignetteEl = makeFateLayer('fate-vignette', {
  background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 30%, #000 100%)',
});
const fatePulseEl    = makeFateLayer('fate-pulse', { background: '#000' });
const fateGrainEl    = makeFateLayer('fate-grain', {
  backgroundRepeat: 'repeat',
  opacity: '0',
});
{
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140">'
    + '<filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/></filter>'
    + '<rect width="140" height="140" filter="url(#n)" opacity="0.55"/></svg>';
  fateGrainEl.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const TINT_COLOURS = {
  ember:  { crimson: '#ff3b1f', amber: '#ffa62b' },
  brine:  { cyan: '#38d6ff', indigo: '#4b5bff' },
  moss:   { jade: '#3ddc84', acid: '#b6ff2e' },
  violet: { violet: '#a35bff', magenta: '#ff3bd0' },
};

const WHISPERS = {
  plead: [
    'Someone asks for water. There is none left.',
    'A voice says your name, then thinks better of it.',
    'Please, it says. Just this once.',
    'Something small is crying two tunnels over.',
  ],
  mock: [
    'Something laughs at the back of the tunnel.',
    'The dark repeats your answer in a bad impression.',
    'It says you were always this honest.',
    'A voice mimics your breathing, slightly wrong.',
  ],
};

function baseFateMods() {
  return {
    speed: 1, jump: 1, gravity: 1, reach: 1, lamp: 1, gloom: 1, fov: 1, sense: 1,
    tremor: 0, tremorAxis: 'lateral', swayRoll: 0, swayPitch: 0,
    invertLook: false, invertStride: false, blur: 0, tint: null,
    vignette: 0, pulse: null, static: 0, mirror: null, whisper: null,
    glitch: 0, lucid: null,
  };
}

let fateMods = baseFateMods();
const activeFates = new Map();
let nextWhisperAt = 0;

function applyFateKnob(kind, pole, mag) {
  switch (kind) {
    case 'stride':   fateMods.speed = mag; break;
    case 'spring':   fateMods.jump = mag; break;
    case 'weight':   fateMods.gravity = mag; break;
    case 'reach':    fateMods.reach = mag; break;
    case 'lamp':     fateMods.lamp = mag; break;
    case 'gloom':    fateMods.gloom = mag; break;
    case 'fov':      fateMods.fov = mag; break;
    case 'sense':    fateMods.sense = mag; break;
    case 'tremor':
      fateMods.tremor = Math.max(fateMods.tremor, mag);
      fateMods.tremorAxis = pole === 'vertical' ? 'vertical' : 'lateral';
      break;
    case 'sway':
      if (pole === 'roll') fateMods.swayRoll = Math.max(fateMods.swayRoll, mag);
      else fateMods.swayPitch = Math.max(fateMods.swayPitch, mag);
      break;
    case 'invert':
      if (pole === 'look') fateMods.invertLook = true;
      else fateMods.invertStride = true;
      break;
    case 'blur':     fateMods.blur = Math.max(fateMods.blur, mag); break;
    case 'ember':
    case 'brine':
    case 'moss':
    case 'violet': {
      const colour = TINT_COLOURS[kind] && TINT_COLOURS[kind][pole];
      if (colour) fateMods.tint = { color: colour, alpha: Math.min(0.5, mag) };
      break;
    }
    case 'vignette': fateMods.vignette = Math.max(fateMods.vignette, mag); break;
    case 'pulse':
      fateMods.pulse = { amp: Math.min(0.55, mag), period: pole === 'heartbeat' ? 2.4 : 0.45 };
      break;
    case 'static':   fateMods.static = Math.max(fateMods.static, mag); break;
    case 'mirror':   fateMods.mirror = pole; break;
    case 'whisper':  fateMods.whisper = pole; break;
    case 'glitch':   fateMods.glitch = Math.max(fateMods.glitch, mag); break;
    case 'lucid':    fateMods.lucid = { type: pole, mul: mag }; break;
    default: break; // vitality and fortune are applied by the server
  }
}

function refreshFateStatics() {
  helmetLight.intensity = 1.6 * fateMods.lamp;
  helmetLight.distance = 26 * Math.max(0.35, fateMods.lamp);
  scene.fog.near = Math.max(3, 12 * fateMods.gloom);
  scene.fog.far = Math.max(20, 70 * fateMods.gloom);
  camera.fov = Math.min(118, Math.max(52, settings.fov * fateMods.fov));
  camera.updateProjectionMatrix();
  fateTintEl.style.backgroundColor = fateMods.tint ? fateMods.tint.color : 'transparent';
  fateTintEl.style.opacity = fateMods.tint ? String(fateMods.tint.alpha) : '0';
  fateVignetteEl.style.opacity = String(fateMods.vignette);
  fateGrainEl.style.opacity = String(fateMods.static);
}

function recomputeFates() {
  fateMods = baseFateMods();
  for (const fate of activeFates.values()) {
    applyFateKnob(fate.kind, fate.pole, fate.magnitude);
  }
  // Earned gear sits under the fates: a bad turn can blunt a good pick, but it
  // cannot take the pick out of your hands.
  fateMods.reach *= gear.reach;
  fateMods.lamp  *= gear.lamp;
  fateMods.speed *= gear.speed;
  fateMods.jump  *= gear.jump;
  refreshFateStatics();
}

function applyFateStrike(strike) {
  const now = performance.now();
  const duration = Math.max(4, Number(strike.duration) || 20);
  activeFates.set(`${strike.kind}:${strike.pole}:${now}`, {
    kind: strike.kind,
    pole: strike.pole,
    magnitude: Number(strike.magnitude) || 0,
    until: now + duration * 1000,
    label: strike.label || '',
  });
  recomputeFates();
  hudLog('The cave answers.');
}

function tickFates(now) {
  let changed = false;
  for (const [key, fate] of activeFates) {
    if (now >= fate.until) {
      activeFates.delete(key);
      changed = true;
    }
  }
  if (changed) recomputeFates();

  if (fateMods.whisper && now >= nextWhisperAt) {
    const lines = WHISPERS[fateMods.whisper] || WHISPERS.plead;
    hudLog(lines[Math.floor(now / 4200) % lines.length]);
    nextWhisperAt = now + 4200;
  }
}

let lastCanvasTransform = null;
let lastCanvasFilter = null;

function renderFateVisuals(now) {
  const t = now / 1000;
  let transform = '';
  if (fateMods.tremor > 0) {
    const amp = fateMods.tremor;
    if (fateMods.tremorAxis === 'vertical') {
      transform += `translateY(${Math.sin(t * 41) * amp}px) `;
    } else {
      transform += `translateX(${Math.sin(t * 37) * amp}px) `;
    }
  }
  if (fateMods.swayRoll > 0) transform += `rotate(${Math.sin(t * 1.1) * fateMods.swayRoll}deg) `;
  if (fateMods.swayPitch > 0) transform += `translateY(${Math.sin(t * 1.4) * fateMods.swayPitch * 2}px) `;
  if (downedTilt > 0.01) {
    transform += `rotate(${(downedTilt * 7).toFixed(2)}deg) translateY(${(downedTilt * 42).toFixed(1)}px) `;
  }
  if (Math.abs(viewLean) > 0.01) transform += `rotate(${viewLean.toFixed(2)}deg) `;
  if (Math.abs(viewBobX) + Math.abs(viewBobY) > 0.05) {
    transform += `translate(${viewBobX.toFixed(2)}px, ${(viewBobY + landingDip * 140).toFixed(2)}px) `;
  }
  if (viewShake > 0.01) {
    transform += `translate(${(Math.sin(t * 73) * viewShake * 9).toFixed(2)}px, ${(Math.cos(t * 61) * viewShake * 7).toFixed(2)}px) `;
  }
  if (fateMods.mirror === 'flip') transform += 'scaleX(-1) ';
  if (fateMods.mirror === 'roll') transform += 'rotate(180deg) ';
  if (fateMods.glitch > 0 && Math.sin(t * 23) > 0.965) {
    transform += `translate(${Math.sin(t * 91) * fateMods.glitch * 14}px, ${Math.cos(t * 77) * fateMods.glitch * 8}px) `;
  }
  const nextTransform = transform.trim();
  if (nextTransform !== lastCanvasTransform) {
    renderer.domElement.style.transform = nextTransform;
    lastCanvasTransform = nextTransform;
  }

  let filter = '';
  if (fateMods.blur > 0) filter += `blur(${fateMods.blur}px) `;
  if (fateMods.lucid) {
    filter += fateMods.lucid.type === 'contrast'
      ? `contrast(${fateMods.lucid.mul}) `
      : `saturate(${fateMods.lucid.mul}) `;
  }
  const nextFilter = filter.trim();
  if (nextFilter !== lastCanvasFilter) {
    renderer.domElement.style.filter = nextFilter;
    lastCanvasFilter = nextFilter;
  }

  if (fateMods.pulse) {
    const p = fateMods.pulse;
    fatePulseEl.style.opacity = String(p.amp * (0.5 + 0.5 * Math.sin((t * 2 * Math.PI) / p.period)));
  } else if (fatePulseEl.style.opacity !== '0') {
    fatePulseEl.style.opacity = '0';
  }
}

// ─────────────────────────────────────────────────────────────
//  RENDER LOOP
// ─────────────────────────────────────────────────────────────
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const delta = Math.min((now - prevTime) / 1000, 0.1);
  prevTime = now;

  updateWorld();
  tickFates(now);

  mineCooldown = Math.max(0, mineCooldown - delta);
  if (miningHeld && mineCooldown === 0 && !dilemmaActive && !cutsceneActive) {
    if (mineAtCrosshair()) mineCooldown = 0.2;
    else mineCooldown = 0.08;
  }
  if (health <= 0 && downedUntil && now >= downedUntil) {
    setHealth(30);
    queueCaveVoice('The cave lets you up. It expects you to keep going.');
  }
  downedTilt += ((health <= 0 ? 1 : 0) - downedTilt) * Math.min(1, delta * 4.5);
  renderFateVisuals(now);

  if (!spawned) {
    // Wait for the voxels, then take the nearest patch of open floor.
    const spot = findSpawn();
    if (spot) {
      body = createBodyState({ x: spot[0], y: spot[1], z: spot[2], onGround: true });
      camera.position.set(body.x, body.y, body.z);
      if (spawnY === null) spawnY = spot[1];
      faceOpenSpace(spot[0], spot[1], spot[2]);
      viewBob = viewBobX = viewBobY = viewLean = landingDip = 0;
      spawned = true;
    }
  }

  if (controls.isLocked && spawned && !cutsceneActive) {
    if (bodyHits(body.x, body.y, body.z)) {
      // Caught inside rock (bad spawn, or terrain arrived late): step out.
      body.y = liftOut(body.x, body.y, body.z);
      body.vx = body.vy = body.vz = 0;
    } else {
      // Movement is a body with weight, not a camera with a cursor: it
      // accelerates, keeps momentum through a jump, slides along walls and
      // steps off ledges with a short grace period to jump back.
      const incapacitated = health <= 0;
      const fwd = incapacitated ? 0 : Number(moveForward) - Number(moveBackward);
      const strafe = incapacitated ? 0 : Number(moveRight) - Number(moveLeft);
      camera.getWorldDirection(forwardVec);
      forwardVec.y = 0;
      forwardVec.normalize();
      rightVec.crossVectors(forwardVec, UP).normalize();
      let wishX = forwardVec.x * fwd + rightVec.x * strafe;
      let wishZ = forwardVec.z * fwd + rightVec.z * strafe;
      if (fateMods.invertStride) { wishX = -wishX; wishZ = -wishZ; }

      const step = stepBody(body, {
        wishX, wishZ,
        jump: incapacitated ? false : jumpQueued,
        jumpHeld,
        sprint: sprintHeld && !incapacitated,
        crouch: crouchHeld || incapacitated,
      }, delta, { bodyHits, loadedAt: chunkLoadedAt }, {
        speed: fateMods.speed,
        jump: fateMods.jump,
        gravity: fateMods.gravity,
      });
      body = step.state;
      jumpQueued = false;
      camera.position.set(body.x, body.y, body.z);

      // Landing has weight on the screen as well as in the solver.
      if (step.events.landed) {
        landingDip = Math.min(0.16, step.events.fallSpeed * 0.009);
        viewShake = Math.max(viewShake, Math.min(0.5, step.events.fallSpeed * 0.018));
      }

      // Through a hole in the world: put the player back on solid ground.
      if (body.y < -70) spawned = false;
    }
  } else {
    jumpQueued = false;
  }

  // Head bob follows the ground you are actually covering, and the camera
  // leans into a strafe. Both are small on purpose: you should feel them
  // before you notice them.
  const planar = speedOf(body);
  const bobStrength = Math.min(1, planar / 6) * (body.onGround ? 1 : 0.25);
  viewBob += delta * (2.6 + planar * 0.85);
  if (bobStrength > 0.01) {
    viewBobX = Math.cos(viewBob) * 1.35 * bobStrength;
    viewBobY = Math.sin(viewBob * 2) * 1.8 * bobStrength;
  } else {
    viewBobX *= Math.exp(-9 * delta);
    viewBobY *= Math.exp(-9 * delta);
  }
  const wantedLean = -((Number(moveRight) - Number(moveLeft)) || 0) * Math.min(1, planar / 6) * 1.35;
  viewLean += (wantedLean - viewLean) * Math.min(1, delta * 9);
  landingDip *= Math.exp(-9 * delta);
  viewShake *= Math.exp(-7 * delta);

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += delta;
    if (p.age > 0.5) {
      scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      particles.splice(i, 1);
    } else {
      const pos = p.mesh.geometry.attributes.position.array;
      for (let j = 0; j < pos.length; j += 3) {
        pos[j]     += p.velocities[j / 3].x * delta;
        pos[j + 1] += p.velocities[j / 3].y * delta;
        pos[j + 2] += p.velocities[j / 3].z * delta;
        p.velocities[j / 3].y -= 9.8 * delta;
      }
      p.mesh.geometry.attributes.position.needsUpdate = true;
    }
  }

  for (const uuid in otherPlayers) {
    const p = otherPlayers[uuid];
    const dx = p.targetPos.x - p.mesh.position.x;
    const dz = p.targetPos.z - p.mesh.position.z;
    const gap = Math.hypot(dx, dz);
    p.mesh.position.lerp(p.targetPos, 0.2);
    if (gap > 0.06) {
      const wanted = Math.atan2(-dx, -dz);
      let turn = wanted - p.heading;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      p.heading += turn * Math.min(1, delta * 10);
      p.mesh.rotation.y = p.heading;
    }
    animateMiner(p.mesh, delta, gap / Math.max(delta, 0.001));
    // Never let a teammate standing on top of you fill the first-person view.
    const nearX = camera.position.x - p.mesh.position.x;
    const nearZ = camera.position.z - p.mesh.position.z;
    const eyeY = camera.position.y - p.mesh.position.y;
    p.mesh.visible = !(Math.hypot(nearX, nearZ) < 0.6 && eyeY > -0.3 && eyeY < 2.1);
  }

  animatePickaxe(pickaxe, delta, now);
  if (pickaxe) pickaxe.visible = controls.isLocked && spawned && !cutsceneActive;
  if (cutsceneActive) animateMiner(selfModel, delta, 0);

  deedClock += delta;
  if (deedClock > 0.5 && spawnY !== null) {
    deedClock = 0;
    const depth = Math.floor(spawnY - camera.position.y);
    if (depth > deedProgress.counters.depth) recordDeedEvent({ type: 'depth', value: depth });
  }

  aimClock += delta;
  if (aimClock > 0.12) {
    aimClock = 0;
    // No reticle over the start screen, and none while a fate is being decided.
    const aiming = controls.isLocked && !dilemmaActive;
    crosshairEl.style.display = controls.isLocked ? 'block' : 'none';
    crosshairEl.classList.toggle('can-mine', aiming && voxelInReach());
  }

  tickCutscene(now);
  renderer.render(scene, cutsceneActive ? cineCamera : camera);
}

window.addEventListener('resize', () => {
  const aspect = window.innerWidth / window.innerHeight;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  cineCamera.aspect = aspect;
  cineCamera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

refreshDeedPanel();
applyGear();

// A small read-only window into the running game, used by the browser tests
// and useful when diagnosing a live session from the console.
window.__fatebinder = {
  snapshot: () => ({
    id: myId,
    health,
    ore: oreCount,
    body: {
      x: body.x, y: body.y, z: body.z,
      vx: body.vx, vy: body.vy, vz: body.vz,
      onGround: body.onGround,
    },
    activeFates: activeFates.size,
    aim: {
      yaw: camera.rotation.y,
      pitch: camera.rotation.x,
      canMine: controls.isLocked && !dilemmaActive && voxelInReach(),
    },
    deed: currentDeed(deedProgress)?.id ?? null,
    deedCounters: { ...deedProgress.counters },
    gear: rewardNames(deedProgress),
    downed: health <= 0,
    downedClass: document.body.classList.contains('downed'),
    narrator: narratorStatus(),
    cutscene: cutsceneActive ? (cutsceneSpec?.id ?? 'active') : null,
    cutsceneClass: document.body.classList.contains('cutscene'),
    playing: document.body.classList.contains('playing'),
    settings: { ...settings },
    models: {
      pickaxeVisible: Boolean(pickaxe?.visible),
      selfVisible: selfModel.visible,
      remote: Object.keys(otherPlayers).length,
    },
  }),
  injectStrike: (strike) => handleFateStrike(strike),
  speak: (text) => queueCaveVoice(text),
  skipCutscene: () => endCutscene(),
  // Turn the view towards a solid line in the cave. Used by the browser test
  // so mining can be exercised through the real click path without depending
  // on where a random cave spawn happens to look.
  aimAtSolid: () => {
    const origin = camera.position.clone();
    const dir = new THREE.Vector3();
    const limit = 8 * fateMods.reach - 0.2;
    const rockAt = (bx, by, bz) => {
      const size = CHUNK_SIZE;
      const chunk = chunks[`${Math.floor(bx / size)},${Math.floor(by / size)},${Math.floor(bz / size)}`];
      if (!chunk) return false;
      const lx = bx - Math.floor(bx / size) * size;
      const ly = by - Math.floor(by / size) * size;
      const lz = bz - Math.floor(bz / size) * size;
      return chunk.voxels[lx + ly * size + lz * size * size] === 1;
    };
    for (const pitch of [0, -0.35, 0.35, -0.7, 0.7]) {
      for (let step = 0; step < 24; step += 1) {
        const yaw = (step / 24) * Math.PI * 2;
        dir.set(
          Math.sin(yaw) * Math.cos(pitch),
          Math.sin(pitch),
          -Math.cos(yaw) * Math.cos(pitch),
        ).normalize();
        // Pick plain rock with more rock behind it. A held pick then has
        // something to bite without an ore find opening a fate question.
        let lastRock = null;
        let rocks = 0;
        for (let d = 0.6; d <= limit; d += 0.25) {
          const bx = Math.round(origin.x + dir.x * d);
          const by = Math.round(origin.y + dir.y * d);
          const bz = Math.round(origin.z + dir.z * d);
          if (!rockAt(bx, by, bz)) continue;
          const key = `${bx},${by},${bz}`;
          if (key === lastRock) continue;
          lastRock = key;
          rocks += 1;
          if (rocks >= 2) {
            camera.lookAt(origin.x + dir.x * d, origin.y + dir.y * d, origin.z + dir.z * d);
            return true;
          }
        }
      }
    }
    return false;
  },
};

animate();
