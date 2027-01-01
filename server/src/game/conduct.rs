//! Keeping shared caves decent: whose words reach whom, what gets masked on the
//! way, and what somebody hands over when they report it.
//!
//! Nothing here is written to disk. Recent words are held so a report can carry
//! them, and dropped half an hour after they were last of any use.

use std::collections::{HashMap, HashSet, VecDeque};
use std::time::{Duration, Instant};

use rustrict::{Censor, Type};
use uuid::Uuid;

use super::state::{clean_text, MAX_ANSWER, MAX_NAME};

/// What a name becomes when it is not fit to show.
pub const PLAIN_NAME: &str = "Miner";
/// Different people who have to report somebody before nobody hears them.
const QUIET_AFTER: usize = 3;
const WORDS_KEPT: usize = 5;
const KEEP_FOR: Duration = Duration::from_secs(30 * 60);
const MAX_SPEAKERS: usize = 2000;
const MAX_BLOCKED: usize = 200;

/// Caves with one miner in them by design. Nobody else hears what is said there.
pub fn is_private(room: &str) -> bool {
    room.starts_with("solo-")
}

/// The name other people's games know a player by from one visit to the next.
/// It is worked out from a random number the player's own game made up and keeps
/// to itself, so it cannot be turned back or put on by somebody else.
pub fn tag_for(device: &str, fallback: Uuid) -> String {
    let device = device.trim();
    let source = if (16..=64).contains(&device.len()) { device.to_string() } else { fallback.to_string() };
    Uuid::new_v5(&Uuid::NAMESPACE_OID, source.as_bytes()).simple().to_string()[..16].to_string()
}

/// Player text as strangers get to see it: slurs, sexual words and strong
/// swearing starred out, and anything that looks like a way to find somebody
/// taken out whole.
pub fn decent(text: &str) -> String {
    let unfit = (Type::PROFANE & Type::SEVERE)
        | (Type::OFFENSIVE & Type::MODERATE_OR_HIGHER)
        | (Type::SEXUAL & Type::MODERATE_OR_HIGHER)
        | (Type::MEAN & Type::SEVERE);
    let bare = text
        .split(' ')
        .map(|word| if points_outside(word) { "***" } else { word })
        .collect::<Vec<_>>()
        .join(" ");
    let bare = hide_long_numbers(&bare);
    Censor::from_str(&bare)
        .with_censor_threshold(unfit)
        .with_censor_first_character_threshold(unfit)
        .censor()
}

pub fn decent_name(name: &str) -> String {
    let name = clean_text(name, MAX_NAME);
    if name.is_empty() || decent(&name) != name { PLAIN_NAME.to_string() } else { name }
}

fn points_outside(word: &str) -> bool {
    let lower = word.to_lowercase();
    if lower.contains("://") || lower.starts_with("www.") { return true; }
    if let Some((who, place)) = lower.split_once('@') {
        if !who.is_empty() && place.contains('.') { return true; }
    }
    let host = lower.trim_matches(|c: char| !c.is_alphanumeric());
    [".com", ".net", ".org", ".gg", ".co.uk", ".io", ".me"].iter()
        .any(|end| host.ends_with(end) || host.contains(&format!("{end}/")))
}

/// Seven digits or more in a row, however they are spaced, is a phone number
/// sooner than it is an answer.
fn hide_long_numbers(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut out = String::with_capacity(text.len());
    let mut i = 0;
    while i < chars.len() {
        if !chars[i].is_ascii_digit() { out.push(chars[i]); i += 1; continue; }
        let (mut end, mut digits, mut last) = (i, 0, i);
        while end < chars.len() && (chars[end].is_ascii_digit() || matches!(chars[end], ' ' | '-' | '(' | ')' | '.')) {
            if chars[end].is_ascii_digit() { digits += 1; last = end; }
            end += 1;
        }
        if digits >= 7 { out.push_str("***"); } else { out.extend(&chars[i..=last]); }
        i = last + 1;
    }
    out
}

/// Somebody in a shared cave, and the last few things they told it.
struct Speaker {
    tag: String,
    name: String,
    room: String,
    words: VecDeque<String>,
    seen: Instant,
    here: bool,
}

/// What lands in front of whoever looks after the game.
#[derive(Debug, Clone, PartialEq)]
pub struct Report {
    pub reference: String,
    pub text: String,
    /// True when this was the one that stopped the player being heard.
    pub quieted: bool,
}

#[derive(Default)]
pub struct Conduct {
    speakers: HashMap<Uuid, Speaker>,
    refused: HashMap<Uuid, HashSet<String>>,
    complaints: HashMap<String, HashSet<String>>,
    quiet: HashSet<String>,
}

impl Conduct {
    /// `quiet` is a comma-separated list of tags nobody should hear from.
    pub fn new(quiet: &str) -> Self {
        Self {
            quiet: quiet.split(',').map(str::trim).filter(|t| !t.is_empty()).map(String::from).collect(),
            ..Self::default()
        }
    }

    pub fn arrive(&mut self, id: Uuid, tag: &str, name: &str, room: &str, now: Instant) {
        if is_private(room) { return; }
        if self.speakers.len() >= MAX_SPEAKERS {
            let oldest = self.speakers.iter().filter(|(_, s)| !s.here).min_by_key(|(_, s)| s.seen).map(|(id, _)| *id);
            if let Some(oldest) = oldest { self.speakers.remove(&oldest); }
        }
        self.speakers.insert(id, Speaker {
            tag: tag.to_string(), name: name.to_string(), room: room.to_string(),
            words: VecDeque::new(), seen: now, here: true,
        });
    }

    pub fn leave(&mut self, id: Uuid, now: Instant) {
        self.refused.remove(&id);
        if let Some(speaker) = self.speakers.get_mut(&id) {
            speaker.here = false;
            speaker.seen = now;
        }
    }

    pub fn forget_old(&mut self, now: Instant) {
        self.speakers.retain(|_, s| s.here || now.duration_since(s.seen) < KEEP_FOR);
    }

    pub fn hear(&mut self, id: Uuid, words: &str) {
        if let Some(speaker) = self.speakers.get_mut(&id) {
            if speaker.words.len() == WORDS_KEPT { speaker.words.pop_front(); }
            speaker.words.push_back(words.to_string());
        }
    }

    pub fn refuse(&mut self, id: Uuid, tags: Vec<String>) {
        self.refused.insert(id, tags.into_iter().filter(|t| t.len() == 16).take(MAX_BLOCKED).collect());
    }

    pub fn is_quiet(&self, tag: &str) -> bool {
        self.quiet.contains(tag)
    }

    /// Whether what one player does and says should reach another.
    pub fn reaches(&self, speaker: Uuid, listener: Uuid) -> bool {
        if speaker == listener { return true; }
        let Some(tag) = self.speakers.get(&speaker).map(|s| &s.tag) else { return true };
        !self.quiet.contains(tag) && !self.refused.get(&listener).is_some_and(|tags| tags.contains(tag))
    }

    /// Questions can quote anybody who has spoken in the cave. Somebody who has
    /// refused one of them gets the cave's own questions instead.
    pub fn is_wary(&self, listener: Uuid, room: &str) -> bool {
        self.speakers.iter().any(|(id, s)| s.room == room && !self.reaches(*id, listener))
    }

    /// Write up a report. None when it names nobody the reporter could have met,
    /// or repeats one they have already sent.
    pub fn report(&mut self, by: Uuid, about: Option<Uuid>, reason: &str, line: &str) -> Option<Report> {
        let reference = Uuid::new_v4().simple().to_string()[..6].to_uppercase();
        let reason = match clean_text(reason, 40) { r if r.is_empty() => "not given".to_string(), r => r };
        let Some(about) = about else {
            let line = clean_text(line, MAX_ANSWER);
            if line.is_empty() { return None; }
            return Some(Report {
                text: format!("Report {reference}\nAbout: something the cave said\nReason: {reason}\nThe line: {line}"),
                reference, quieted: false,
            });
        };
        let reporter = self.speakers.get(&by)?;
        let accused = self.speakers.get(&about)?;
        if about == by || accused.room != reporter.room { return None; }
        let by_tag = reporter.tag.clone();
        let tag = accused.tag.clone();
        let words = if accused.words.is_empty() {
            "  nothing yet".to_string()
        } else {
            accused.words.iter().map(|w| format!("  \"{w}\"")).collect::<Vec<_>>().join("\n")
        };
        let mut text = format!(
            "Report {reference}\nAbout: {} ({tag})\nReason: {reason}\nCave: {}\nLast things they said:\n{words}\nReported by: {by_tag}",
            accused.name, accused.room,
        );
        let complaints = self.complaints.entry(tag.clone()).or_default();
        if !complaints.insert(by_tag) { return None; }
        let quieted = complaints.len() >= QUIET_AFTER && self.quiet.insert(tag);
        if quieted { text.push_str("\nEnough people have reported them that nobody hears them now."); }
        Some(Report { reference, text, quieted })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cave(names: &[&str]) -> (Conduct, Vec<Uuid>) {
        let mut conduct = Conduct::default();
        let ids: Vec<Uuid> = names.iter().map(|_| Uuid::new_v4()).collect();
        for (id, name) in ids.iter().zip(names) {
            conduct.arrive(*id, &tag_for(&format!("device-of-{name}-000000"), *id), name, "ember", Instant::now());
        }
        (conduct, ids)
    }

    #[test]
    fn a_tag_follows_the_device_and_gives_nothing_away() {
        let device = Uuid::new_v4().to_string();
        let tag = tag_for(&device, Uuid::new_v4());
        assert_eq!(tag, tag_for(&device, Uuid::new_v4()));
        assert_eq!(tag.len(), 16);
        assert!(!device.replace('-', "").contains(&tag));
        assert_ne!(tag_for("", Uuid::new_v4()), tag_for("", Uuid::new_v4()));
    }

    #[test]
    fn ordinary_answers_pass_untouched() {
        for text in [
            "I would save them, even if it kills me.",
            "Take the ore and leave. They would do the same to me",
            "Damn the cave, I'm staying",
            "I killed him for 300 ore in 2066",
            "Let them die in the dark.",
            "Split it 50 50, then 60 40.",
            "My assistant in Scunthorpe has it",
            "No... I will not answer.",
        ] {
            assert_eq!(decent(text), text);
        }
    }

    #[test]
    fn slurs_sex_and_ways_to_find_somebody_do_not_pass() {
        for text in ["you are a faggot", "suck my cock", "fuck off", "find me at www.example.com",
            "ada@example.com please", "ring 07700 900123", "join discord.gg/abc", "https://example.org"] {
            assert!(decent(text).contains('*'), "{text}");
        }
        assert!(!decent("ring 07700 900123 now").contains("900"));
        assert_eq!(decent_name("fuck"), PLAIN_NAME);
        assert_eq!(decent_name("  Ada\n Lovelace "), "Ada Lovelace");
    }

    #[test]
    fn a_refused_player_stops_reaching_whoever_refused_them() {
        let (mut conduct, ids) = cave(&["ada", "grace", "edsger"]);
        let (ada, grace, edsger) = (ids[0], ids[1], ids[2]);
        let tag = conduct.speakers[&grace].tag.clone();
        conduct.refuse(ada, vec![tag]);
        assert!(!conduct.reaches(grace, ada));
        assert!(conduct.reaches(grace, edsger) && conduct.reaches(ada, grace) && conduct.reaches(grace, grace));
        assert!(conduct.is_wary(ada, "ember") && !conduct.is_wary(edsger, "ember") && !conduct.is_wary(ada, "elsewhere"));
        conduct.refuse(ada, vec![]);
        assert!(conduct.reaches(grace, ada));
    }

    #[test]
    fn a_report_carries_what_was_said_and_three_people_end_it() {
        let (mut conduct, ids) = cave(&["bad", "one", "two", "three"]);
        for n in 0..7 { conduct.hear(ids[0], &format!("words {n}")); }
        let first = conduct.report(ids[1], Some(ids[0]), "Hateful", "").unwrap();
        assert!(first.text.contains("words 6") && !first.text.contains("words 1") && first.text.contains("Hateful"));
        assert!(conduct.report(ids[1], Some(ids[0]), "Hateful", "").is_none(), "once each");
        assert!(!conduct.report(ids[2], Some(ids[0]), "", "").unwrap().quieted);
        assert!(conduct.reaches(ids[0], ids[3]));
        assert!(conduct.report(ids[3], Some(ids[0]), "", "").unwrap().quieted);
        assert!(!conduct.reaches(ids[0], ids[3]) && conduct.reaches(ids[0], ids[0]));
    }

    #[test]
    fn reports_need_somebody_who_was_there() {
        let (mut conduct, ids) = cave(&["ada", "grace"]);
        assert!(conduct.report(ids[0], Some(Uuid::new_v4()), "x", "").is_none());
        assert!(conduct.report(ids[0], Some(ids[0]), "x", "").is_none());
        assert!(conduct.report(ids[0], None, "x", "  ").is_none());
        assert!(conduct.report(ids[0], None, "x", "A grim line.").unwrap().text.contains("A grim line."));
        // Somebody who has just left can still be reported, for a while.
        let now = Instant::now();
        conduct.leave(ids[1], now);
        conduct.forget_old(now + KEEP_FOR / 2);
        assert!(conduct.report(ids[0], Some(ids[1]), "x", "").is_some());
        conduct.forget_old(now + KEEP_FOR);
        assert!(!conduct.speakers.contains_key(&ids[1]));
    }

    #[test]
    fn nothing_is_kept_from_a_cave_with_one_miner() {
        let mut conduct = Conduct::default();
        let id = Uuid::new_v4();
        conduct.arrive(id, "t", "Ada", "solo-123", Instant::now());
        conduct.hear(id, "a secret");
        assert!(conduct.speakers.is_empty());
    }
}
