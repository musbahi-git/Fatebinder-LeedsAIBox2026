//! Rewrites server/model/vectors.bin after the catalogue or the cave's lines
//! change: cargo run --release -p fatebinder-server --example embed
use fatebinder_server::mind::{known_texts, Encoder};

fn main() -> anyhow::Result<()> {
    let encoder = Encoder::load()?;
    let mut out = Vec::new();
    for text in known_texts() {
        for value in encoder.embed(&text)? {
            out.extend_from_slice(&value.to_le_bytes());
        }
    }
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/model/vectors.bin");
    std::fs::write(path, &out)?;
    println!("{} vectors in {path}", known_texts().len());
    Ok(())
}
