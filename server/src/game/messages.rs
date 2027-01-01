use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;
use super::player::Player;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ClientMessage {
    Join {
        room_id: String,
        name: String,
        /// A random number this copy of the game made up for itself. Only ever
        /// used to work out the player's tag.
        #[serde(default)]
        device: String,
        /// Who this player was on a connection that has just dropped, in case
        /// the server has not noticed yet.
        #[serde(default)]
        was: Option<Uuid>,
    },
    /// Everybody this player has blocked, by tag. Replaces the last list.
    Block { tags: Vec<String> },
    /// Report a player, or with no player, a line the cave spoke.
    Report {
        #[serde(default)]
        player_id: Option<Uuid>,
        reason: String,
        #[serde(default)]
        line: String,
    },
    Move { position: [f32; 3], rotation: [f32; 2] },
    Mine { chunk_x: i32, chunk_y: i32, chunk_z: i32, x: usize, y: usize, z: usize },
    RequestChunk { chunk_x: i32, chunk_y: i32, chunk_z: i32 },
    /// Ask what an answer means. The id comes back on the reply.
    ReadAnswer { id: u32, text: String },
    ResolvedMoralChoice {
        player_id: Uuid,
        title: String,
        effect: FateEffect,
        next_question: String,
        player_answer: String,
        /// The player whose answer produced the fate. Older clients omit this;
        /// in that case the target is treated as the source.
        #[serde(default)]
        source_id: Option<Uuid>,
        #[serde(default)]
        source_name: String,
        #[serde(default)]
        source_question: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FateEffect {
    pub hp_delta: i32,
    pub ore_multiplier: f32,
    pub world_note: String,
    /// Category chosen by the weaver (e.g. "hp_gain", "ore_loss", "world_event")
    pub effect_type: String,
    /// Numeric magnitude for the effect category
    pub effect_amount: i32,
    /// Suggested answers for the next question
    pub suggested_choices: Vec<String>,
    /// Local effect family chosen by the weaver (e.g. "stride", "vitality")
    #[serde(default)]
    pub local_kind: String,
    /// Which way the effect turns within its family
    #[serde(default)]
    pub local_pole: String,
    /// Strength of the local effect, as the client should read it
    #[serde(default)]
    pub local_magnitude: f32,
    /// How long the local effect lasts, in seconds
    #[serde(default)]
    pub local_duration: f32,
    /// Which strength band the weaver chose, 1-5
    #[serde(default)]
    pub local_tier: u8,
    /// The short authored note for this fate, used in the cave's telling
    #[serde(default)]
    pub local_note: String,
}

fn one_f32() -> f32 { 1.0 }

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StateSyncData {
    pub players: HashMap<Uuid, Player>,
    pub chunk_deltas: Vec<ChunkDelta>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChunkDelta {
    pub chunk_x: i32,
    pub chunk_y: i32,
    pub chunk_z: i32,
    pub x: usize,
    pub y: usize,
    pub z: usize,
    pub solid: bool,
    pub ore: bool,
    pub gem: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ServerMessage {
    Welcome { id: Uuid },
    PlayerJoined(Player),
    PlayerLeft { id: Uuid },
    StateSync(StateSyncData),
    ChunkData { chunk: [i32; 3], voxels: Vec<u8> },
    ChunkDelta { chunk: [i32; 3], changes: Vec<[u8; 4]> },
    FatePrompt { question: String, choices: Vec<String> },
    /// How close an answer came to each fate family and, keyed "family:pole",
    /// to each way it can turn. Empty when the answer could not be read.
    AnswerRead { id: u32, families: HashMap<String, f32>, poles: HashMap<String, f32> },
    /// A consequence that lands on one player's own client: controls, sight,
    /// light, the feel of the cave. Everyone sees it, only the target feels it.
    FateStrike {
        target_id: Uuid,
        kind: String,
        pole: String,
        magnitude: f32,
        duration: f32,
        label: String,
        /// Who spoke the fate into being. Equal to target_id when the cave
        /// turns a player's own answer back on them.
        #[serde(default)]
        source_id: Option<Uuid>,
        #[serde(default)]
        source_name: String,
        #[serde(default)]
        source_answer: String,
        #[serde(default)]
        source_question: String,
        /// The exact body change the server applied, so the telling cannot
        /// promise a wound the game does not open.
        #[serde(default)]
        hp_delta: i32,
        #[serde(default = "one_f32")]
        ore_multiplier: f32,
        #[serde(default)]
        tier: u8,
        #[serde(default)]
        note: String,
        /// The cave's own line for the answer behind this, if it has one.
        #[serde(default)]
        cave_line: String,
    },
    ResolvedFate {
        player_id: Uuid,
        title: String,
        effect: FateEffect,
        next_question: Option<String>,
        player_answer: String,
        #[serde(default)]
        source_id: Option<Uuid>,
        #[serde(default)]
        source_name: String,
        #[serde(default)]
        source_question: String,
    },
    /// A report was passed on. The reference is empty if there was nothing in it
    /// to pass on.
    ReportReceived { reference: String },
    Error(String),
}
