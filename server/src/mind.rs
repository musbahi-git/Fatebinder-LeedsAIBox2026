//! What the cave understands.
//!
//! A 22 million parameter sentence encoder (all-MiniLM-L6-v2) turns an answer
//! into a point in meaning, and everything the cave can do already has a point
//! of its own. The distances between them go back to the player's client, which
//! picks the fate. The same distances choose which of the cave's own lines sits
//! closest to what was said.
//!
//! The model is part of the binary, so there is nothing to download and a
//! packaged game can read answers with no connection. One thread does all the
//! reading: an answer takes a few milliseconds and the rooms never wait on it.

use anyhow::{anyhow, ensure, Result};
use std::collections::{HashMap, VecDeque};
use std::sync::mpsc::{sync_channel, SyncSender, TrySendError};
use tokenizers::Tokenizer;
use tokio::sync::oneshot;
use tract_onnx::prelude::*;

static MODEL: &[u8] = include_bytes!("../model/minilm-q8.onnx");
static TOKENIZER: &[u8] = include_bytes!("../model/tokenizer.json");
/// Written by scripts/model-texts.mjs from the catalogue the client uses.
static MEANINGS: &str = include_str!("../model/meanings.json");
/// One line of the cave's own speech per row, written by Llama 3.2.
static CAVE_LINES: &str = include_str!("../model/cave-lines.txt");
/// The meanings, then the lines, as little-endian f32s. Worked out ahead of
/// time because a free host would spend most of a minute on it.
static VECTORS: &[u8] = include_bytes!("../model/vectors.bin");

pub const WIDTH: usize = 384;
/// Longer than any answer the client will send in ordinary words.
const MAX_TOKENS: usize = 128;
/// Answers waiting to be read before the cave starts turning them away.
const QUEUE: usize = 64;
/// How many of its own lines the cave avoids repeating to one player.
const REMEMBERED_LINES: usize = 40;

type Vector = [f32; WIDTH];

/// How close an answer came to each fate family and to each way it can turn.
#[derive(Debug, Clone, Default)]
pub struct Reading {
    pub families: HashMap<String, f32>,
    pub poles: HashMap<String, f32>,
    /// The cave's own lines, closest first.
    lines: Vec<usize>,
}

pub struct Encoder {
    tokenizer: Tokenizer,
    model: Arc<TypedRunnableModel>,
}

impl Encoder {
    pub fn load() -> Result<Self> {
        let mut tokenizer = Tokenizer::from_bytes(TOKENIZER).map_err(|e| anyhow!(e))?;
        tokenizer.with_padding(None);
        tokenizer.with_truncation(None).map_err(|e| anyhow!(e))?;
        let model = tract_onnx::onnx()
            .model_for_read(&mut std::io::Cursor::new(MODEL))?
            .into_optimized()?
            .into_runnable()?;
        Ok(Self { tokenizer, model })
    }

    /// The meaning of a text as a unit vector: the mean of its token states.
    pub fn embed(&self, text: &str) -> Result<Vector> {
        let encoding = self.tokenizer.encode(text, true).map_err(|e| anyhow!(e))?;
        let mut ids: Vec<i64> = encoding.get_ids().iter().map(|&id| id as i64).collect();
        if ids.len() > MAX_TOKENS {
            // Keep the closing marker the model expects.
            let end = ids[ids.len() - 1];
            ids.truncate(MAX_TOKENS);
            ids[MAX_TOKENS - 1] = end;
        }
        let n = ids.len();
        let row = |values: &[i64]| -> Result<TValue> { Ok(Tensor::from_shape(&[1, n], values)?.into()) };
        let out = self.model.run(tvec!(row(&ids)?, row(&vec![1; n])?, row(&vec![0; n])?))?;
        let states = out[0].to_plain_array_view::<f32>()?;
        ensure!(states.len() == n * WIDTH, "unexpected model output");
        let mut mean = [0f32; WIDTH];
        for (i, value) in states.iter().enumerate() {
            mean[i % WIDTH] += value;
        }
        let length = mean.iter().map(|v| v * v).sum::<f32>().sqrt().max(f32::EPSILON);
        mean.iter_mut().for_each(|v| *v /= length);
        Ok(mean)
    }
}

pub fn cave_lines() -> Vec<&'static str> {
    CAVE_LINES.lines().map(str::trim).filter(|l| !l.is_empty()).collect()
}

/// Every meaning the client can ask about, in a fixed order: (key, text).
pub fn meanings() -> Vec<(String, String)> {
    serde_json::from_str(MEANINGS).expect("meanings.json is a list of pairs")
}

/// Everything that has a vector in vectors.bin, in the order it is stored.
pub fn known_texts() -> Vec<String> {
    meanings().into_iter().map(|(_, text)| text).chain(cave_lines().into_iter().map(String::from)).collect()
}

pub fn stored_vectors() -> Vec<Vector> {
    VECTORS
        .chunks_exact(WIDTH * 4)
        .map(|row| {
            let mut vector = [0f32; WIDTH];
            for (value, bytes) in vector.iter_mut().zip(row.chunks_exact(4)) {
                *value = f32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]);
            }
            vector
        })
        .collect()
}

fn dot(a: &Vector, b: &Vector) -> f32 {
    a.iter().zip(b).map(|(x, y)| x * y).sum()
}

struct Known {
    meanings: Vec<(String, Vector)>,
    lines: Vec<Vector>,
}

impl Known {
    fn load() -> Result<Self> {
        let mut vectors = stored_vectors();
        let keys = meanings();
        ensure!(vectors.len() == keys.len() + cave_lines().len(), "vectors.bin is out of date");
        let lines = vectors.split_off(keys.len());
        Ok(Self { meanings: keys.into_iter().map(|(key, _)| key).zip(vectors).collect(), lines })
    }

    fn read(&self, answer: &Vector) -> Reading {
        let mut reading = Reading::default();
        for (key, vector) in &self.meanings {
            // Poles are keyed "family:pole".
            let scores = if key.contains(':') { &mut reading.poles } else { &mut reading.families };
            scores.insert(key.clone(), dot(answer, vector));
        }
        let mut ranked: Vec<(usize, f32)> =
            self.lines.iter().enumerate().map(|(i, line)| (i, dot(answer, line))).collect();
        ranked.sort_by(|a, b| b.1.total_cmp(&a.1));
        reading.lines = ranked.into_iter().take(REMEMBERED_LINES + 1).map(|(i, _)| i).collect();
        reading
    }
}

type Job = (String, oneshot::Sender<Option<Reading>>);

/// A handle on the reading thread. Cheap to clone, one per connection.
#[derive(Clone)]
pub struct Mind {
    jobs: SyncSender<Job>,
}

impl Mind {
    /// Start reading in the background. The model loads on its own thread, so
    /// the server can take connections straight away; answers wait their turn.
    pub fn wake() -> Self {
        let (jobs, waiting) = sync_channel::<Job>(QUEUE);
        std::thread::spawn(move || {
            let ready = Encoder::load().and_then(|encoder| Ok((encoder, Known::load()?)));
            if let Err(error) = &ready {
                tracing::error!(%error, "The cave cannot read answers");
            }
            for (text, reply) in waiting {
                let reading = ready.as_ref().ok().and_then(|(encoder, known)| {
                    encoder.embed(&text).map(|vector| known.read(&vector)).ok()
                });
                let _ = reply.send(reading);
            }
        });
        Self { jobs }
    }

    /// None when the answer could not be read; the client has its own fallback.
    pub async fn read(&self, text: String) -> Option<Reading> {
        let (reply, reading) = oneshot::channel();
        match self.jobs.try_send((text, reply)) {
            Ok(()) => reading.await.ok().flatten(),
            Err(TrySendError::Full(_) | TrySendError::Disconnected(_)) => None,
        }
    }
}

/// The lines one player has already heard.
#[derive(Default)]
pub struct Told {
    recent: VecDeque<usize>,
}

impl Told {
    /// The closest line this player has not heard lately.
    pub fn next(&mut self, reading: &Reading) -> String {
        let Some(&line) = reading.lines.iter().find(|line| !self.recent.contains(line)) else {
            return String::new();
        };
        self.recent.push_back(line);
        if self.recent.len() > REMEMBERED_LINES {
            self.recent.pop_front();
        }
        cave_lines().get(line).map(|l| l.to_string()).unwrap_or_default()
    }
}
