//! Rewrites what the server has worked out ahead of time, after the catalogue
//! or the cave's lines change:
//!
//!   cargo run --release -p fatebinder-server --example embed
//!
//! That is server/model/vectors.bin, and fate/balance.js, which says how near
//! each family of fate sits to everything people say. The second is measured
//! on the ordinary answers in scripts/answers.txt.
use std::fmt::Write;

use fatebinder_server::mind::{known_texts, meanings, Encoder};

const ROOT: &str = env!("CARGO_MANIFEST_DIR");

fn closeness(a: &[f32], b: &[f32]) -> f32 {
    a.iter().zip(b).map(|(x, y)| x * y).sum()
}

fn main() -> anyhow::Result<()> {
    let encoder = Encoder::load()?;
    let known = known_texts().iter().map(|text| encoder.embed(text)).collect::<anyhow::Result<Vec<_>>>()?;
    let bytes: Vec<u8> = known.iter().flatten().flat_map(|value| value.to_le_bytes()).collect();
    std::fs::write(format!("{ROOT}/model/vectors.bin"), bytes)?;
    println!("{} vectors", known.len());

    let answers = std::fs::read_to_string(format!("{ROOT}/../scripts/answers.txt"))?;
    let answers: Vec<_> = answers.lines().filter(|line| !line.is_empty()).map(|line| encoder.embed(line)).collect::<anyhow::Result<_>>()?;
    // A pole has a colon in its name, and only whole families are weighed.
    let nearness: Vec<(String, f32)> = meanings()
        .into_iter()
        .zip(&known)
        .filter(|((id, _), _)| !id.contains(':'))
        .map(|((id, _), vector)| {
            let total: f32 = answers.iter().map(|answer| closeness(&answer[..], &vector[..])).sum();
            (id, total / answers.len() as f32)
        })
        .collect();
    let usual = nearness.iter().map(|(_, near)| near).sum::<f32>() / nearness.len() as f32;
    let mut out = String::from(
        "// How near each family of fate sits to everything people say, against the\n\
         // usual. Measured, not written: see server/examples/embed.rs.\nexport const LEANINGS = {\n",
    );
    for (id, near) in &nearness {
        writeln!(out, "  {id}: {:.3},", near - usual)?;
    }
    out.push_str("};\n");
    std::fs::write(format!("{ROOT}/../fate/balance.js"), out)?;
    println!("{} families weighed against {} answers", nearness.len(), answers.len());
    Ok(())
}
