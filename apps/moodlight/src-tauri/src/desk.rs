//! The studio's desk: where each device stands, between two runs.
//!
//! `$XDG_CONFIG_HOME/moodlight/desk.json`, beside the groups and the
//! compositions and, like them, **its own file**, with the same discipline:
//! atomic rename, a version that refuses a file from the future, absent kept
//! apart from unreadable.
//!
//! Only the arrangement is kept: a device with no placement is placed by the
//! interface, by kind, and saved once it is moved. The drawings — outlines and
//! LEDs — are the interface's, per model.

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tokio::sync::Mutex;

pub const VERSION: u32 = 1;

/// At most this many placements: one per device, and no desk has hundreds.
pub const MOST: usize = 256;

/// Where one device stands on the desk, in millimetres, turned by `rotation`
/// degrees clockwise about its centre.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Placement {
    pub participant: String,
    pub x: f64,
    pub y: f64,
    pub rotation: f64,
}

impl Placement {
    /// Finite, and within a desk ten metres across: anything else is a bug
    /// on the other side, refused rather than saved.
    fn sensible(&self) -> bool {
        const FAR: f64 = 10_000.0;
        !self.participant.is_empty()
            && self.participant.len() <= 128
            && [self.x, self.y, self.rotation]
                .iter()
                .all(|v| v.is_finite())
            && self.x.abs() <= FAR
            && self.y.abs() <= FAR
    }
}

#[derive(Debug, Serialize, Deserialize)]
struct Saved {
    version: u32,
    placements: Vec<Placement>,
}

pub struct Desk {
    path: Option<PathBuf>,
    placements: Mutex<Vec<Placement>>,
}

impl Desk {
    /// Reads the saved desk. A file that cannot be read is said, not
    /// overwritten: it is left as it is until something is saved.
    pub fn load() -> Self {
        let path = default_path();
        let placements = match path.as_deref().map(read) {
            Some(Ok(placements)) => placements,
            Some(Err(Some(why))) => {
                eprintln!("warn: {why}");
                Vec::new()
            }
            Some(Err(None)) | None => Vec::new(),
        };
        Self::with(path, placements)
    }

    pub fn with(path: Option<PathBuf>, placements: Vec<Placement>) -> Self {
        Self {
            path,
            placements: Mutex::new(placements),
        }
    }

    pub async fn list(&self) -> Vec<Placement> {
        self.placements.lock().await.clone()
    }

    /// Replaces the arrangement. One placement per participant: a second one
    /// for the same device is refused, as is a value no desk can hold.
    pub async fn set(&self, placements: Vec<Placement>) -> Result<(), String> {
        if placements.len() > MOST {
            return Err(format!("a desk holds at most {MOST} devices"));
        }
        if let Some(bad) = placements.iter().find(|placement| !placement.sensible()) {
            return Err(format!("{} cannot stand there", bad.participant));
        }
        let mut seen = std::collections::HashSet::new();
        if let Some(twice) = placements
            .iter()
            .find(|placement| !seen.insert(placement.participant.as_str()))
        {
            return Err(format!("{} is placed twice", twice.participant));
        }
        let mut kept = self.placements.lock().await;
        *kept = placements;
        self.write(&kept)
    }

    fn write(&self, placements: &[Placement]) -> Result<(), String> {
        let Some(path) = &self.path else {
            return Ok(());
        };
        save(path, placements)
            .map_err(|error| format!("could not save to {}: {error}", path.display()))
    }
}

/// `$XDG_CONFIG_HOME/moodlight/desk.json`, beside the groups.
fn default_path() -> Option<PathBuf> {
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".config")))?;
    Some(base.join("moodlight").join("desk.json"))
}

/// `Err(None)` is no file yet — the ordinary case; `Err(Some(why))` is a file
/// that cannot be read.
fn read(path: &Path) -> Result<Vec<Placement>, Option<String>> {
    let text = match std::fs::read_to_string(path) {
        Ok(text) => text,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Err(None),
        Err(error) => return Err(Some(error.to_string())),
    };
    // The version first: a file from the future is newer, not corrupt.
    #[derive(Deserialize)]
    struct Stamp {
        version: u32,
    }
    let unreadable = |error: serde_json::Error| {
        Some(format!(
            "the desk in {} could not be read: {error}",
            path.display()
        ))
    };
    let stamp: Stamp = serde_json::from_str(&text).map_err(unreadable)?;
    if stamp.version > VERSION {
        return Err(Some(format!(
            "the desk is version {}, this app reads {VERSION}",
            stamp.version
        )));
    }
    let saved: Saved = serde_json::from_str(&text).map_err(unreadable)?;
    Ok(saved.placements)
}

/// Through a temporary file, then a rename: a crash mid-write keeps the old.
fn save(path: &Path, placements: &[Placement]) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let text = serde_json::to_string_pretty(&Saved {
        version: VERSION,
        placements: placements.to_vec(),
    })?;
    let temporary = path.with_extension("json.tmp");
    std::fs::write(&temporary, text)?;
    std::fs::rename(&temporary, path)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(participant: &str, x: f64, y: f64) -> Placement {
        Placement {
            participant: participant.into(),
            x,
            y,
            rotation: 0.0,
        }
    }

    fn scratch(test: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("moodlight-desk-{test}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        dir.join("desk.json")
    }

    #[tokio::test]
    async fn the_desk_survives_a_restart() {
        let path = scratch("restart");
        let desk = Desk::with(Some(path.clone()), Vec::new());
        desk.set(vec![at("kbd", 0.0, 0.0), at("twinkly-1", -20.5, -300.0)])
            .await
            .unwrap();

        assert_eq!(
            read(&path).unwrap(),
            vec![at("kbd", 0.0, 0.0), at("twinkly-1", -20.5, -300.0)]
        );
        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }

    #[tokio::test]
    async fn a_device_placed_twice_is_refused() {
        let desk = Desk::with(None, vec![at("kbd", 1.0, 1.0)]);
        let why = desk
            .set(vec![at("kbd", 0.0, 0.0), at("kbd", 5.0, 5.0)])
            .await
            .unwrap_err();
        assert!(why.contains("twice"), "{why}");
        assert_eq!(desk.list().await, vec![at("kbd", 1.0, 1.0)]);
    }

    #[tokio::test]
    async fn a_place_no_desk_holds_is_refused() {
        let desk = Desk::with(None, Vec::new());
        assert!(desk.set(vec![at("kbd", f64::NAN, 0.0)]).await.is_err());
        assert!(desk.set(vec![at("kbd", 0.0, 1e9)]).await.is_err());
        assert!(desk.set(vec![at("", 0.0, 0.0)]).await.is_err());
        assert!(desk.list().await.is_empty());
    }

    #[test]
    fn a_file_from_the_future_is_newer_not_corrupt() {
        let path = scratch("future");
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(&path, r#"{"version": 99, "whatever": true}"#).unwrap();
        let why = read(&path).unwrap_err().unwrap();
        assert!(why.contains("version 99"), "{why}");
        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }
}
