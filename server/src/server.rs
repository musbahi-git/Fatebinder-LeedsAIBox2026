use anyhow::Result;
use futures::{SinkExt, StreamExt};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{mpsc, RwLock};
use tokio::time::MissedTickBehavior;
use tokio_tungstenite::{accept_async_with_config, tungstenite::{protocol::WebSocketConfig, Message}};
use tracing::info;
use uuid::Uuid;

use crate::game::{ClientMessage, GameState, ServerMessage, SharedGameState};
use crate::game::state::{clean_text, MAX_ANSWER, MAX_NAME, MAX_ROOM};
use crate::mind::{Mind, Told};

/// Nothing a client sends is anywhere near this big.
const MAX_MESSAGE_BYTES: usize = 64 * 1024;

pub type ClientRegistry = Arc<RwLock<HashMap<Uuid, mpsc::UnboundedSender<ServerMessage>>>>;

fn build_question(last: Option<String>) -> (String, Vec<String>) {
    if let Some(prev) = last {
        // The weaver writes its own question now. If it is one, ask it as written.
        if prev.trim().ends_with('?') {
            return (
                prev,
                vec![
                    "Answer honestly".to_string(),
                    "Lie".to_string(),
                    "Say nothing".to_string(),
                ],
            );
        }
        let q = format!(
            "A miner before you chose: '{}'. Do you follow this path or break the cycle?",
            prev
        );
        (
            q,
            vec![
                "Follow the path".to_string(),
                "Break the cycle".to_string(),
                "Walk away".to_string(),
            ],
        )
    } else {
        (
            "You find a trapped miner and a cache of ore. Do you save them or take the ore and leave?".to_string(),
            vec![
                "Save them".to_string(),
                "Take the ore".to_string(),
                "Split the risk".to_string(),
            ],
        )
    }
}

pub async fn run() -> Result<()> {
    println!("\nThe Fatebinder Server starting...\n");

    let state: SharedGameState = Arc::new(RwLock::new(GameState::new()));
    let registry: ClientRegistry = Arc::new(RwLock::new(HashMap::new()));
    let mind = Mind::wake();

    let ticker_state = state.clone();
    let ticker_registry = registry.clone();
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_millis(33));
        interval.set_missed_tick_behavior(MissedTickBehavior::Skip);
        let mut ticks: u64 = 0;
        loop {
            interval.tick().await;
            ticks = ticks.wrapping_add(1);
            let heartbeat = ticks % 150 == 0;
            let mut state_lock = ticker_state.write().await;
            state_lock.revive_downed(Instant::now());
            if state_lock.rooms.is_empty() {
                continue;
            }
            let registry_lock = ticker_registry.read().await;
            let active_rooms: Vec<String> = state_lock.rooms.keys().cloned().collect();

            for room in active_rooms {
                // Do not clear a room's pending state before every player in
                // it has a live sender. A player is briefly between joining
                // and registering their channel.
                let ready = state_lock.rooms.get(&room).map(|players| {
                    !players.is_empty() && players.iter().all(|uuid| registry_lock.contains_key(uuid))
                }).unwrap_or(false);
                if !ready {
                    continue;
                }

                // Only build and clone a snapshot when the room changed, when
                // there are block edits to deliver, or on a slow heartbeat.
                // An idle cave should not cost 30 snapshots a second.
                let dirty = state_lock.room_dirty(&room);
                let has_deltas = state_lock
                    .room_chunk_deltas
                    .get(&room)
                    .map(|d| !d.is_empty())
                    .unwrap_or(false);
                if !dirty && !has_deltas && !heartbeat {
                    continue;
                }

                let snapshot = state_lock.snapshot_room(&room);
                let sync_msg = ServerMessage::StateSync(snapshot);

                if let Some(players) = state_lock.rooms.get(&room) {
                    for uuid in players {
                        if let Some(sender) = registry_lock.get(uuid) {
                            let _ = sender.send(sync_msg.clone());
                        }
                    }
                }
            }
        }
    });

    // Hosts hand out a port at runtime and expect the process to use it.
    let port = std::env::var("PORT").unwrap_or_else(|_| "4000".to_string());
    // The desktop build runs this beside the game for one player, where binding
    // to every interface would only earn a firewall prompt.
    let host = std::env::var("HOST").unwrap_or_else(|_| "0.0.0.0".to_string());
    let addr = format!("{host}:{port}");
    let listener = TcpListener::bind(&addr).await?;
    println!("Listening on: {}", listener.local_addr()?);

    tokio::spawn(async move {
        while let Ok((stream, _)) = listener.accept().await {
            let state_clone = state.clone();
            let registry_clone = registry.clone();
            tokio::spawn(handle_connection(stream, state_clone, registry_clone, mind.clone()));
        }
    });

    // Beside the desktop game, stop when it does: its end of our stdin closes
    // however it goes, including a crash that never gets to say goodbye.
    if std::env::var_os("EXIT_WITH_PARENT").is_some() {
        let mut stdin = tokio::io::stdin();
        let mut sink = [0u8; 64];
        while matches!(tokio::io::AsyncReadExt::read(&mut stdin, &mut sink).await, Ok(n) if n > 0) {}
        // The blocking stdin reader would otherwise hold the runtime open.
        std::process::exit(0);
    }

    tokio::signal::ctrl_c().await?;
    println!("\nThe Fatebinder Server is shutting down....\n");
    Ok(())
}

/// One player's conversation with the cave: what it is reading for them now,
/// what it has already told them, and the line it is holding for their fate.
#[derive(Clone, Default)]
struct Ear {
    busy: Arc<AtomicBool>,
    heard: Arc<Mutex<(Told, String)>>,
}

impl Ear {
    /// Read an answer and send back what it meant. One at a time per player, so
    /// nobody can fill the queue alone.
    fn listen(&self, mind: &Mind, id: u32, text: String, reply: mpsc::UnboundedSender<ServerMessage>) {
        if text.is_empty() || self.busy.swap(true, Ordering::AcqRel) {
            let _ = reply.send(ServerMessage::AnswerRead { id, families: HashMap::new(), poles: HashMap::new() });
            return;
        }
        let (ear, mind) = (self.clone(), mind.clone());
        tokio::spawn(async move {
            let reading = mind.read(text).await.unwrap_or_default();
            {
                let mut heard = ear.heard.lock().unwrap();
                heard.1 = heard.0.next(&reading);
            }
            ear.busy.store(false, Ordering::Release);
            let _ = reply.send(ServerMessage::AnswerRead { id, families: reading.families, poles: reading.poles });
        });
    }

    fn take_line(&self) -> String {
        std::mem::take(&mut self.heard.lock().unwrap().1)
    }
}

async fn handle_connection(stream: TcpStream, state: SharedGameState, registry: ClientRegistry, mind: Mind) {
    let _ = stream.set_nodelay(true);
    let config = WebSocketConfig {
        max_message_size: Some(MAX_MESSAGE_BYTES),
        max_frame_size: Some(MAX_MESSAGE_BYTES),
        ..Default::default()
    };
    let ws_stream = match accept_async_with_config(stream, Some(config)).await {
        Ok(ws) => ws,
        Err(_) => return,
    };

    let (mut ws_sender, mut ws_receiver) = ws_stream.split();
    let client_id = Uuid::new_v4();
    let mut current_room = String::new();

    while let Some(msg) = ws_receiver.next().await {
        if let Ok(Message::Text(text)) = msg {
            if let Ok(ClientMessage::Join { room_id, name }) = serde_json::from_str(&text) {
                let room_id = clean_text(&room_id, MAX_ROOM);
                if room_id.is_empty() { continue; }
                let name = match clean_text(&name, MAX_NAME) {
                    n if n.is_empty() => "Miner".to_string(),
                    n => n,
                };
                let mut state_lock = state.write().await;
                let _player = state_lock.join_player(room_id.clone(), client_id, name);
                current_room = room_id;

                let welcome = ServerMessage::Welcome { id: client_id };
                let msg_str = serde_json::to_string(&welcome).unwrap();
                let _ = ws_sender.send(Message::Text(msg_str)).await;
                break;
            }
        }
    }

    if current_room.is_empty() { return; }

    let (tx, mut rx) = mpsc::unbounded_channel::<ServerMessage>();
    {
        let mut reg_lock = registry.write().await;
        reg_lock.insert(client_id, tx.clone());
    }

    let write_task = tokio::spawn(async move {
        while let Some(server_msg) = rx.recv().await {
            if let Ok(text) = serde_json::to_string(&server_msg) {
                if ws_sender.send(Message::Text(text)).await.is_err() { break; }
            }
        }
    });

    let ear = Ear::default();

    while let Some(Ok(msg)) = ws_receiver.next().await {
        if let Message::Text(text) = msg {
            if let Ok(client_msg) = serde_json::from_str::<ClientMessage>(&text) {
                // Reading takes a moment, so it happens beside the room and not
                // while holding it.
                if let ClientMessage::ReadAnswer { id, text } = client_msg {
                    ear.listen(&mind, id, clean_text(&text, MAX_ANSWER), tx.clone());
                    continue;
                }
                let mut state_lock = state.write().await;
                match client_msg {
                    ClientMessage::Move { position, rotation } => {
                        state_lock.move_player(client_id, position, rotation);
                    }
                    ClientMessage::RequestChunk { chunk_x, chunk_y, chunk_z } => {
                        let voxels = state_lock.chunk_voxels(&current_room, chunk_x, chunk_y, chunk_z);
                        let data = ServerMessage::ChunkData {
                            chunk: [chunk_x, chunk_y, chunk_z],
                            voxels,
                        };
                        {
                            let reg_lock = registry.read().await;
                            if let Some(sender) = reg_lock.get(&client_id) {
                                let _ = sender.send(data);
                            }
                        }
                    }
                    ClientMessage::Mine { chunk_x, chunk_y, chunk_z, x, y, z } => {
                        let got_ore = state_lock.mine(client_id, (chunk_x, chunk_y, chunk_z), x, y, z);
                        if got_ore {
                            println!("Player {} just found some ore!", client_id);

                            let ore_count = state_lock
                                .players
                                .get(&client_id)
                                .map(|p| p.ore_count)
                                .unwrap_or(0);

                            // Lightweight fate trigger: the first ore opens a moral prompt,
                            // then every third after that. One at a time, so they do not stack.
                            if (ore_count == 1 || ore_count % 3 == 0)
                                && !state_lock.pending_fate_prompts.contains_key(&client_id)
                            {
                                let (question, choices) = build_question(state_lock.next_question_seed(&current_room));
                                info!(?client_id, ?current_room, ?question, "Fate trigger: sending FatePrompt");
                                state_lock.queue_fate_prompt(client_id, question.clone(), choices.clone());

                                let prompt = ServerMessage::FatePrompt {
                                    question: question.clone(),
                                    choices: choices.clone(),
                                };

                                {
                            let reg_lock = registry.read().await;
                                    if let Some(sender) = reg_lock.get(&client_id) {
                                        info!(?client_id, ?current_room, ?question, "Sending FatePrompt to player");
                                        let _ = sender.send(prompt);
                                    }
                                }
                            }
                        }
                    }
                    ClientMessage::ResolvedMoralChoice {
                        player_id,
                        title,
                        effect,
                        next_question,
                        player_answer,
                        source_id,
                        source_name,
                        source_question,
                    } => {
                        // A fate can only land on somebody in the same cave.
                        if state_lock.player_rooms.get(&player_id) != Some(&current_room) {
                            state_lock.pending_fate_prompts.remove(&client_id);
                            continue;
                        }
                        let player_answer = clean_text(&player_answer, MAX_ANSWER);
                        let source_question = clean_text(&source_question, MAX_ANSWER);
                        let next_question = clean_text(&next_question, MAX_ANSWER);
                        let source_name = clean_text(&source_name, MAX_NAME);
                        // player_id is the target. The answer that caused the
                        // fate belongs to the source, who may be somebody else.
                        let source = source_id.unwrap_or(player_id);
                        let speaker = if source_name.trim().is_empty() {
                            state_lock.players.get(&source)
                                .map(|p| p.name.clone())
                                .unwrap_or_else(|| "Another miner".to_string())
                        } else {
                            source_name
                        };
                        info!(
                            ?player_id,
                            ?source,
                            ?current_room,
                            ?title,
                            ?next_question,
                            "ResolvedMoralChoice received — applying consequence"
                        );

                        let applied_hp_delta =
                            state_lock.apply_body_change(player_id, effect.hp_delta, effect.ore_multiplier);

                        // Store next question for future prompts (room-scoped).
                        state_lock.set_next_question(&current_room, next_question.clone());

                        // The question belonged to whoever was asked it, which is
                        // this connection and not the player it landed on.
                        state_lock.pending_fate_prompts.remove(&client_id);

                        // The consequence that lands on the target's own screen: a change
                        // to how the cave feels, moves or looks for them, carrying the
                        // words and the name of whoever caused it.
                        if !effect.local_kind.is_empty() {
                            let strike = ServerMessage::FateStrike {
                                target_id: player_id,
                                kind: effect.local_kind.clone(),
                                pole: effect.local_pole.clone(),
                                magnitude: effect.local_magnitude,
                                duration: effect.local_duration,
                                label: effect.world_note.clone(),
                                source_id: Some(source),
                                source_name: speaker.clone(),
                                source_answer: player_answer.clone(),
                                source_question: source_question.clone(),
                                hp_delta: applied_hp_delta,
                                ore_multiplier: effect.ore_multiplier,
                                tier: effect.local_tier,
                                note: effect.local_note.clone(),
                                cave_line: ear.take_line(),
                            };
                            {
                            let reg_lock = registry.read().await;
                                if let Some(room_players) = state_lock.rooms.get(&current_room) {
                                    for uuid in room_players {
                                        if let Some(sender) = reg_lock.get(uuid) {
                                            let _ = sender.send(strike.clone());
                                        }
                                    }
                                }
                            }
                        }

                        // Also broadcast ResolvedFate with the full resolution for
                        // clients that track the chronicle and next question.
                        let resolved = ServerMessage::ResolvedFate {
                            player_id,
                            title: title.clone(),
                            effect: effect.clone(),
                            next_question: Some(next_question.clone()),
                            player_answer: player_answer.clone(),
                            source_id: Some(source),
                            source_name: speaker,
                            source_question,
                        };
                        {
                            let reg_lock = registry.read().await;
                            if let Some(room_players) = state_lock.rooms.get(&current_room) {
                                for uuid in room_players {
                                    if let Some(sender) = reg_lock.get(uuid) {
                                        let _ = sender.send(resolved.clone());
                                    }
                                }
                            }
                        }
                    }
                    _ => {}
                }
            }
        }
    }

    write_task.abort();
    {
        let mut reg_lock = registry.write().await;
        reg_lock.remove(&client_id);
    }
    {
        let mut state_lock = state.write().await;
        state_lock.remove_player(client_id);
    }
}
