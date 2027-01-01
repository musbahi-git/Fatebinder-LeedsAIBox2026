use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::RwLock;
use uuid::Uuid;

use super::player::Player;
use crate::world::{Chunk, ChunkManager, chunk::Voxel};
use super::messages::{StateSyncData, ChunkDelta};

/// How long a miner stays on the floor, and what they get up with. The client
/// plays the same numbers, so both sides agree on who is standing.
pub const DOWNED_FOR: Duration = Duration::from_millis(4600);
pub const REVIVE_HEALTH: u32 = 30;
/// Free text from players is shown to other players, so it has a size.
pub const MAX_NAME: usize = 20;
pub const MAX_ROOM: usize = 32;
pub const MAX_ANSWER: usize = 280;
/// Far enough to dig for hours, near enough that block coordinates stay sane.
const MAX_CHUNK_COORD: i32 = 4096;

/// Trim, drop control characters and cap the length of player text.
pub fn clean_text(text: &str, max: usize) -> String {
    text.chars().filter(|c| !c.is_control()).collect::<String>().trim().chars().take(max).collect()
}

pub struct GameState {
    pub players: HashMap<Uuid, Player>,
    /// Each room digs its own copy of the cave. It closes over again once the
    /// last miner leaves, so nobody starts in somebody else's empty quarry.
    caves: HashMap<String, ChunkManager>,
    downed: HashMap<Uuid, Instant>,
    pub player_rooms: HashMap<Uuid, String>,
    pub rooms: HashMap<String, Vec<Uuid>>,
    pub room_chunk_deltas: HashMap<String, Vec<ChunkDelta>>,
    dirty_rooms: HashSet<String>,
    pub pending_fate_prompts: HashMap<Uuid, (String, Vec<String>)>,
    pub pending_next_question: HashMap<String, String>,
}

impl GameState {
    pub fn new() -> Self {
        Self {
            players: HashMap::new(),
            caves: HashMap::new(),
            downed: HashMap::new(),
            player_rooms: HashMap::new(),
            rooms: HashMap::new(),
            room_chunk_deltas: HashMap::new(),
            dirty_rooms: HashSet::new(),
            pending_fate_prompts: HashMap::new(),
            pending_next_question: HashMap::new(),
        }
    }

    pub fn join_player(&mut self, room: String, id: Uuid, name: String) -> Player {
        let player = Player::new(id, name);
        self.players.insert(id, player.clone());
        self.player_rooms.insert(id, room.clone());
        self.dirty_rooms.insert(room.clone());
        self.rooms.entry(room).or_default().push(id);
        player
    }

    pub fn mark_room_dirty(&mut self, room: &str) {
        self.dirty_rooms.insert(room.to_string());
    }

    pub fn room_dirty(&self, room: &str) -> bool {
        self.dirty_rooms.contains(room)
    }

    pub fn move_player(&mut self, id: Uuid, pos: [f32; 3], rot: [f32; 2]) {
        if let Some(player) = self.players.get_mut(&id) {
            player.position = pos;
            player.rotation = rot;
        }
        if let Some(room) = self.player_rooms.get(&id) {
            self.dirty_rooms.insert(room.clone());
        }
    }

    pub fn mine(&mut self, player_id: Uuid, chunk_coords: (i32, i32, i32), vx: usize, vy: usize, vz: usize) -> bool {
        let (cx, cy, cz) = chunk_coords;
        if !chunk_in_bounds(cx, cy, cz) { return false; }
        let Some(room) = self.player_rooms.get(&player_id).cloned() else { return false };
        let chunk = self.caves.entry(room.clone()).or_insert_with(ChunkManager::new).get_or_generate(cx, cy, cz);

        let mut got_ore = false;
        if let Some(voxel) = chunk.get_voxel(vx, vy, vz) {
            if voxel.solid {
                got_ore = voxel.ore || voxel.gem;
                chunk.set_voxel(vx, vy, vz, Voxel::empty());
                self.room_chunk_deltas.entry(room).or_default().push(ChunkDelta {
                    chunk_x: cx, chunk_y: cy, chunk_z: cz,
                    x: vx, y: vy, z: vz,
                    solid: false, ore: false, gem: false,
                });
            }
        }

        if got_ore {
            if let Some(player) = self.players.get_mut(&player_id) {
                player.ore_count += 1;
            }
        }
        got_ore
    }

    /// Flat voxel volume for one chunk: 0 empty, 1 wall, 2 ore, 3 gem.
    /// Indexed x + y*CHUNK_SIZE + z*CHUNK_SIZE*CHUNK_SIZE to match the client.
    /// Untouched chunks are generated on demand and not kept: only the ones a
    /// room has dug into are worth remembering.
    pub fn chunk_voxels(&self, room: &str, cx: i32, cy: i32, cz: i32) -> Vec<u8> {
        use crate::world::chunk::CHUNK_SIZE;
        if !chunk_in_bounds(cx, cy, cz) { return vec![0; CHUNK_SIZE * CHUNK_SIZE * CHUNK_SIZE]; }
        let fresh;
        let chunk = match self.caves.get(room).and_then(|cave| cave.get(cx, cy, cz)) {
            Some(dug) => dug,
            None => { fresh = Chunk::generate(cx, cy, cz); &fresh }
        };
        let mut out = Vec::with_capacity(CHUNK_SIZE * CHUNK_SIZE * CHUNK_SIZE);
        for z in 0..CHUNK_SIZE {
            for y in 0..CHUNK_SIZE {
                for x in 0..CHUNK_SIZE {
                    let v = chunk.get_voxel(x, y, z).unwrap();
                    out.push(if v.gem { 3 } else if v.ore { 2 } else if v.solid { 1 } else { 0 });
                }
            }
        }
        out
    }

    pub fn snapshot_room(&mut self, room: &str) -> StateSyncData {
        self.dirty_rooms.remove(room);
        let mut room_players = HashMap::new();
        if let Some(player_ids) = self.rooms.get(room) {
            for id in player_ids {
                if let Some(player) = self.players.get(id) {
                    room_players.insert(*id, player.clone());
                }
            }
        }
        let chunk_deltas = self.room_chunk_deltas.remove(room).unwrap_or_default();
        StateSyncData { players: room_players, chunk_deltas }
    }

    pub fn remove_player(&mut self, id: Uuid) {
        self.players.remove(&id);
        self.pending_fate_prompts.remove(&id);
        self.downed.remove(&id);
        if let Some(room) = self.player_rooms.remove(&id) {
            let mut empty = false;
            if let Some(room_players) = self.rooms.get_mut(&room) {
                room_players.retain(|&p_id| p_id != id);
                empty = room_players.is_empty();
            }
            if empty {
                self.rooms.remove(&room);
                self.room_chunk_deltas.remove(&room);
                self.dirty_rooms.remove(&room);
                self.pending_next_question.remove(&room);
                self.caves.remove(&room);
            } else {
                self.dirty_rooms.insert(room);
            }
        }
    }

    pub fn queue_fate_prompt(&mut self, player_id: Uuid, question: String, choices: Vec<String>) {
        self.pending_fate_prompts.insert(player_id, (question, choices));
    }

    pub fn next_question_seed(&self, room: &str) -> Option<String> {
        self.pending_next_question.get(room).cloned()
    }

    /// Settle a fate on a body and return the health change that actually
    /// landed after clamping, so the telling cannot promise more than it took.
    pub fn apply_body_change(&mut self, player_id: Uuid, hp_delta: i32, ore_multiplier: f32) -> i32 {
        let Some(player) = self.players.get_mut(&player_id) else { return 0 };
        let before = player.health as i32;
        player.health = (before + hp_delta.clamp(-100, 100)).clamp(0, 100) as u32;
        let applied = player.health as i32 - before;
        let multiplier = if ore_multiplier.is_finite() { ore_multiplier.clamp(0.0, 4.0) } else { 1.0 };
        player.ore_count = ((player.ore_count as f32) * multiplier).round().min(99_999.0) as u32;

        if player.health == 0 {
            self.downed.entry(player_id).or_insert_with(Instant::now);
        } else {
            self.downed.remove(&player_id);
        }
        if let Some(room) = self.player_rooms.get(&player_id) {
            self.dirty_rooms.insert(room.clone());
        }
        applied
    }

    /// Put anyone who has been on the floor long enough back on their feet.
    pub fn revive_downed(&mut self, now: Instant) {
        if self.downed.is_empty() { return; }
        let ready: Vec<Uuid> = self.downed.iter()
            .filter(|(_, since)| now.duration_since(**since) >= DOWNED_FOR)
            .map(|(id, _)| *id)
            .collect();
        for id in ready {
            self.downed.remove(&id);
            if let Some(player) = self.players.get_mut(&id) { player.health = REVIVE_HEALTH; }
            if let Some(room) = self.player_rooms.get(&id) { self.dirty_rooms.insert(room.clone()); }
        }
    }

    pub fn set_next_question(&mut self, room: &str, question: String) {
        tracing::info!(room, ?question, "Setting pending next question for room");
        self.pending_next_question.insert(room.to_string(), question);
    }
}

fn chunk_in_bounds(x: i32, y: i32, z: i32) -> bool {
    [x, y, z].iter().all(|c| (-MAX_CHUNK_COORD..=MAX_CHUNK_COORD).contains(c))
}

pub type SharedGameState = Arc<RwLock<GameState>>;

#[cfg(test)]
mod tests {
    use super::*;

    fn ore_in_spawn(state: &GameState, room: &str) -> (usize, usize, usize, (i32, i32, i32)) {
        for cy in -1..=1 { for cx in -1..=1 { for cz in -1..=1 {
            if let Some(i) = state.chunk_voxels(room, cx, cy, cz).iter().position(|v| *v == 2) {
                return (i % 16, (i / 16) % 16, i / 256, (cx, cy, cz));
            }
        }}}
        panic!("no ore near spawn");
    }

    #[test]
    fn digging_in_one_room_leaves_the_others_whole() {
        let mut state = GameState::new();
        let (a, b) = (Uuid::new_v4(), Uuid::new_v4());
        state.join_player("one".into(), a, "A".into());
        state.join_player("two".into(), b, "B".into());
        let (x, y, z, c) = ore_in_spawn(&state, "one");
        let i = x + y * 16 + z * 256;
        assert!(state.mine(a, c, x, y, z));
        assert_eq!(state.chunk_voxels("one", c.0, c.1, c.2)[i], 0);
        assert_eq!(state.chunk_voxels("two", c.0, c.1, c.2)[i], 2);
    }

    #[test]
    fn an_empty_room_closes_over() {
        let mut state = GameState::new();
        let a = Uuid::new_v4();
        state.join_player("one".into(), a, "A".into());
        let (x, y, z, c) = ore_in_spawn(&state, "one");
        state.mine(a, c, x, y, z);
        state.remove_player(a);
        assert_eq!(state.chunk_voxels("one", c.0, c.1, c.2)[x + y * 16 + z * 256], 2);
    }

    #[test]
    fn a_downed_miner_gets_up_on_the_server_too() {
        let mut state = GameState::new();
        let a = Uuid::new_v4();
        state.join_player("one".into(), a, "A".into());
        assert_eq!(state.apply_body_change(a, i32::MIN, f32::NAN), -100);
        state.revive_downed(Instant::now());
        assert_eq!(state.players[&a].health, 0);
        state.revive_downed(Instant::now() + DOWNED_FOR);
        assert_eq!(state.players[&a].health, REVIVE_HEALTH);
    }

    #[test]
    fn wild_coordinates_and_text_are_contained() {
        let mut state = GameState::new();
        let a = Uuid::new_v4();
        state.join_player("one".into(), a, "A".into());
        assert!(!state.mine(a, (i32::MAX, 0, i32::MIN), 0, 0, 0));
        assert!(state.chunk_voxels("one", i32::MAX, 0, 0).iter().all(|v| *v == 0));
        assert_eq!(clean_text("  a\nb\u{7} ", 20), "ab");
        assert_eq!(clean_text(&"x".repeat(500), MAX_ANSWER).len(), MAX_ANSWER);
    }
}
