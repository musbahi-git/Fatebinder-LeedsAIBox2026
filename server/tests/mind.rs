use fatebinder_server::mind::{cave_lines, known_texts, stored_vectors, Encoder, Mind, Told};

/// Out of date? cargo run --release -p fatebinder-server --example embed
#[test]
fn stored_vectors_match_the_texts_they_stand_for() {
    let encoder = Encoder::load().unwrap();
    let (texts, stored) = (known_texts(), stored_vectors());
    assert_eq!(texts.len(), stored.len());
    for (text, vector) in texts.iter().zip(&stored) {
        let fresh = encoder.embed(text).unwrap();
        let closeness: f32 = fresh.iter().zip(vector).map(|(a, b)| a * b).sum();
        assert!(closeness > 0.999, "{closeness} for {text:?}");
    }
}

#[test]
fn reading_matches_the_reference_model() {
    // The first numbers ONNX Runtime gives for the same file and text.
    let encoder = Encoder::load().unwrap();
    let vector = encoder.embed("I would put out every lamp and leave them in the dark.").unwrap();
    for (ours, theirs) in vector.iter().zip([0.0185356, 0.0462344, 0.0117176, 0.0090677, 0.0166971]) {
        assert!((ours - theirs).abs() < 1e-4, "{ours} is not {theirs}");
    }
}

#[test]
fn strange_text_is_survivable() {
    let encoder = Encoder::load().unwrap();
    for text in ["", " ", "🪨🪨🪨", "لا أعرف", &"deeper ".repeat(4000), "a\u{0}b"] {
        let vector = encoder.embed(text).unwrap();
        assert!(vector.iter().all(|v| v.is_finite()), "{text:?}");
    }
}

fn best(scores: &std::collections::HashMap<String, f32>) -> &str {
    scores.iter().max_by(|a, b| a.1.total_cmp(b.1)).unwrap().0
}

#[tokio::test]
async fn the_cave_understands_without_the_obvious_words() {
    let mind = Mind::wake();
    let read = |text: &str| mind.read(text.to_string());
    let dizzy = read("Everything is spinning and I cannot stand.").await.unwrap();
    assert_eq!(best(&dizzy.families), "sway");
    let rich = read("There are diamonds in my pockets and I have never been so rich.").await.unwrap();
    assert_eq!(best(&rich.families), "hoard");
}

#[tokio::test]
async fn nobody_hears_the_same_line_twice_running() {
    let mind = Mind::wake();
    let reading = mind.read("I keep all of it for myself.".to_string()).await.unwrap();
    let mut told = Told::default();
    let heard: Vec<String> = (0..20).map(|_| told.next(&reading)).collect();
    let unique: std::collections::HashSet<_> = heard.iter().collect();
    assert_eq!(unique.len(), heard.len());
    assert!(heard.iter().all(|line| cave_lines().contains(&line.as_str())));
}
