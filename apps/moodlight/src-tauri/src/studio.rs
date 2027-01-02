//! The studio's library: compositions kept by id, between two runs.
//!
//! `$XDG_CONFIG_HOME/moodlight/compositions.json`, beside the groups and the
//! slideshow and, like them, **its own file**: a change to one shape must not
//! cost the user another. The same discipline — atomic rename, a version that
//! refuses a file from the future, absent kept apart from unreadable.
//!
//! A group **follows** a composition by its id (`follow_composition`): saving
//! it again reaches the group, removing it leaves the group with what it
//! last drew. The id is stable across renames, which matters since the
//! studio saves as the user types — a name would fork the composition at
//! every letter.

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tokio::sync::Mutex;

use crate::razer::engine::composition::Composition;

pub const VERSION: u32 = 1;

#[derive(Debug, Serialize, Deserialize)]
struct Saved {
    version: u32,
    compositions: Vec<Composition>,
    /// The built-in effects already offered, by id — so one the user removed
    /// does not come back at the next start. Absent in a library saved before
    /// there were built-ins: every one is then offered once.
    #[serde(default)]
    offered: Vec<String>,
}

/// The effects shipped with the application — the website's, in the format
/// an export writes. One file for both sides: the browser's mock reads it too.
const BUILT_IN: &str = include_str!("../../../../libs/backend-api/src/lib/effects/built-in.json");

/// The effects shipped with the application.
pub fn built_in() -> Vec<Composition> {
    #[derive(Deserialize)]
    struct Shipped {
        effects: Vec<Composition>,
    }
    // Read in a test: a broken file fails the build's tests, not a start.
    serde_json::from_str::<Shipped>(BUILT_IN)
        .map(|shipped| shipped.effects)
        .unwrap_or_default()
}

/// Adds every built-in effect not offered yet, at the end. Says whether the
/// library changed, so it is written once.
fn offer(
    compositions: &mut Vec<Composition>,
    offered: &mut Vec<String>,
    built_in: Vec<Composition>,
) -> bool {
    let mut changed = false;
    for effect in built_in {
        if offered.contains(&effect.id) {
            continue;
        }
        offered.push(effect.id.clone());
        if !compositions.iter().any(|kept| kept.id == effect.id) {
            compositions.push(effect);
        }
        changed = true;
    }
    changed
}

pub struct Library {
    path: Option<PathBuf>,
    compositions: Mutex<Vec<Composition>>,
    offered: Vec<String>,
}

impl Library {
    /// Reads the saved library. A file that cannot be read is said, not
    /// overwritten: it is left as it is until something is saved.
    pub fn load() -> Self {
        let path = default_path();
        let (mut compositions, mut offered, writable) = match path.as_deref().map(read) {
            Some(Ok(saved)) => (saved.compositions, saved.offered, true),
            Some(Err(Some(why))) => {
                eprintln!("warn: {why}");
                (Vec::new(), Vec::new(), false)
            }
            Some(Err(None)) | None => (Vec::new(), Vec::new(), true),
        };
        // Never over a file that could not be read: it is left as it is.
        let changed = writable && offer(&mut compositions, &mut offered, built_in());
        let mut library = Self::with(path, compositions);
        library.offered = offered;
        if changed {
            let kept = library.compositions.get_mut().clone();
            if let Err(why) = library.write(&kept) {
                eprintln!("warn: {why}");
            }
        }
        library
    }

    /// A composition saved before there were ids gets one here, in memory:
    /// written with the next save.
    pub fn with(path: Option<PathBuf>, mut compositions: Vec<Composition>) -> Self {
        for composition in &mut compositions {
            if composition.id.is_empty() {
                composition.id = new_id();
            }
        }
        Self {
            path,
            compositions: Mutex::new(compositions),
            offered: Vec::new(),
        }
    }

    pub async fn get(&self, id: &str) -> Option<Composition> {
        self.compositions
            .lock()
            .await
            .iter()
            .find(|kept| kept.id == id)
            .cloned()
    }

    pub async fn list(&self) -> Vec<Composition> {
        self.compositions.lock().await.clone()
    }

    /// Saves under its id: the composition kept under it is replaced, in
    /// place; a new one goes at the end. One without an id is given one.
    /// Returns what was kept, id included.
    pub async fn save(&self, mut composition: Composition) -> Result<Composition, String> {
        if composition.name.trim().is_empty() {
            return Err("a composition needs a name to be saved".into());
        }
        if composition.id.is_empty() {
            composition.id = new_id();
        }
        let mut compositions = self.compositions.lock().await;
        match compositions
            .iter_mut()
            .find(|kept| kept.id == composition.id)
        {
            Some(kept) => *kept = composition.clone(),
            None => compositions.push(composition.clone()),
        }
        self.write(&compositions)?;
        Ok(composition)
    }

    pub async fn remove(&self, id: &str) -> Result<(), String> {
        let mut compositions = self.compositions.lock().await;
        compositions.retain(|kept| kept.id != id);
        self.write(&compositions)
    }

    fn write(&self, compositions: &[Composition]) -> Result<(), String> {
        let Some(path) = &self.path else {
            return Ok(());
        };
        save(path, compositions, &self.offered)
            .map_err(|error| format!("could not save to {}: {error}", path.display()))
    }
}

// ── a file to carry compositions elsewhere ─────────────────────────────────

/// What an exported file says it is, so a file of anything else is refused
/// by name rather than half-read.
pub const EXPORT_FORMAT: &str = "moodlight-effects";

/// The version of the file of effects this app writes and reads: the first
/// with a JSON Schema (`libs/backend-api/src/lib/effects/`).
pub const EXPORT_VERSION: u64 = 1;

/// The file's stamp: its format, and a version this app can read.
fn stamped(file: &serde_json::Value) -> Result<(), String> {
    if file.get("format").and_then(|format| format.as_str()) != Some(EXPORT_FORMAT) {
        return Err("not a file of Moodlight effects".into());
    }
    let version = file
        .get("version")
        .and_then(|version| version.as_u64())
        .unwrap_or(0);
    if version > EXPORT_VERSION {
        return Err(format!(
            "the effects are version {version}, this app reads {EXPORT_VERSION}"
        ));
    }
    Ok(())
}

/// A file of effects as text. The studio builds it — the devices its
/// selections name are described from the desk, which only the interface
/// draws — and validates it; here it is only stamped and written.
pub fn export_text(file: &serde_json::Value) -> Result<String, String> {
    stamped(file)?;
    serde_json::to_string_pretty(file).map_err(|error| error.to_string())
}

/// A file's content, for the studio to validate and offer, refused here
/// only when it is not JSON, not one of ours, or from a newer version.
pub fn import_text(text: &str) -> Result<serde_json::Value, String> {
    let file: serde_json::Value =
        serde_json::from_str(text).map_err(|error| format!("not a file of effects: {error}"))?;
    stamped(&file)?;
    Ok(file)
}

/// Sixteen random hex digits: unique enough for one person's library, and
/// short enough to read in `groups.json`.
pub fn new_id() -> String {
    let mut noise = [0u8; 8];
    // The system's randomness failing is not a reason to refuse a save: the
    // clock is unique enough for one library.
    if getrandom::fill(&mut noise).is_err() {
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|elapsed| elapsed.as_nanos())
            .unwrap_or_default();
        noise = (nanos as u64).to_le_bytes();
    }
    noise.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// `$XDG_CONFIG_HOME/moodlight/compositions.json`, beside the groups.
fn default_path() -> Option<PathBuf> {
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".config")))?;
    Some(base.join("moodlight").join("compositions.json"))
}

/// `Err(None)` is no file yet — the ordinary case; `Err(Some(why))` is a file
/// that cannot be read.
fn read(path: &Path) -> Result<Saved, Option<String>> {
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
            "the compositions in {} could not be read: {error}",
            path.display()
        ))
    };
    let stamp: Stamp = serde_json::from_str(&text).map_err(unreadable)?;
    if stamp.version > VERSION {
        return Err(Some(format!(
            "the compositions are version {}, this app reads {VERSION}",
            stamp.version
        )));
    }
    serde_json::from_str(&text).map_err(unreadable)
}

/// Through a temporary file, then a rename: a crash mid-write keeps the old.
fn save(path: &Path, compositions: &[Composition], offered: &[String]) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let text = serde_json::to_string_pretty(&Saved {
        version: VERSION,
        compositions: compositions.to_vec(),
        offered: offered.to_vec(),
    })?;
    let temporary = path.with_extension("json.tmp");
    std::fs::write(&temporary, text)?;
    std::fs::rename(&temporary, path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::razer::engine::ambience::Ambience;
    use crate::razer::engine::frame::Rgb;

    fn named(name: &str, colour: Rgb) -> Composition {
        let mut composition = Composition::single(Ambience::still(colour));
        composition.id = format!("id-{name}");
        composition.name = name.into();
        composition
    }

    fn scratch(test: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("moodlight-studio-{test}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        dir.join("compositions.json")
    }

    #[tokio::test]
    async fn saving_an_id_again_replaces_it_in_place_renamed_or_not() {
        let library = Library::with(None, Vec::new());
        library.save(named("A", Rgb::BLACK)).await.unwrap();
        library.save(named("B", Rgb::BLACK)).await.unwrap();
        let mut renamed = named("A", Rgb::new(1, 2, 3));
        renamed.name = "A, renamed".into();
        library.save(renamed.clone()).await.unwrap();

        let list = library.list().await;
        assert_eq!(list.len(), 2);
        assert_eq!(list[0], renamed);
    }

    #[tokio::test]
    async fn a_composition_without_an_id_is_given_one() {
        let mut old = named("Old", Rgb::BLACK);
        old.id = String::new();
        let library = Library::with(None, vec![old.clone()]);
        let id = library.list().await[0].id.clone();
        assert_eq!(id.len(), 16);

        let kept = library.save(old).await.unwrap();
        assert_eq!(kept.id.len(), 16);
        assert_ne!(kept.id, id, "a second one, not the first overwritten");
        assert_eq!(library.get(&id).await.unwrap().name, "Old");
    }

    #[tokio::test]
    async fn a_nameless_composition_is_refused() {
        let library = Library::with(None, Vec::new());
        assert!(library.save(named("  ", Rgb::BLACK)).await.is_err());
        assert!(library.list().await.is_empty());
    }

    #[tokio::test]
    async fn the_library_survives_a_restart() {
        let path = scratch("restart");
        let library = Library::with(Some(path.clone()), Vec::new());
        library.save(named("Night desk", Rgb::BLACK)).await.unwrap();
        library.save(named("Gone", Rgb::BLACK)).await.unwrap();
        library.remove("id-Gone").await.unwrap();

        assert_eq!(
            read(&path).unwrap().compositions,
            vec![named("Night desk", Rgb::BLACK)]
        );
        let _ = std::fs::remove_dir_all(path.parent().unwrap());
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

    /// The example the TypeScript spec reads too: a file of the schema.
    const EXAMPLE: &str =
        include_str!("../../../../libs/backend-api/src/lib/effects/example.v1.json");

    #[test]
    fn the_shared_example_is_read_and_its_effects_kept_whole() {
        let file = import_text(EXAMPLE).unwrap();
        let given = file["effects"].clone();
        let effects: Vec<Composition> = serde_json::from_value(given.clone()).unwrap();
        // What the library would save gives back the selections that came,
        // gestures included — numbers may be written `1.0` for `1`.
        let saved = serde_json::to_value(&effects).unwrap();
        for (index, layer) in given[0]["layers"].as_array().unwrap().iter().enumerate() {
            assert_eq!(saved[0]["layers"][index]["selection"], layer["selection"]);
        }
        assert_eq!(effects[0].layers[1].selection.gestures.len(), 1);
        assert!(export_text(&file).unwrap().contains("\"devices\""));
    }

    #[test]
    fn a_file_of_anything_else_or_from_the_future_is_refused() {
        let why = import_text(r#"{"version":1,"compositions":[]}"#).unwrap_err();
        assert!(why.contains("not a file of Moodlight effects"), "{why}");
        let why =
            import_text(r#"{"format":"moodlight-effects","version":99,"effects":[]}"#).unwrap_err();
        assert!(why.contains("version 99"), "{why}");
        assert!(import_text("not json").is_err());
    }

    #[test]
    fn the_built_in_effects_are_read_whole() {
        let names: Vec<String> = built_in().into_iter().map(|effect| effect.name).collect();
        assert_eq!(names, ["Sunset", "Lagoon", "Candle", "Blossom"]);
    }

    #[test]
    fn a_built_in_effect_is_offered_once_and_stays_removed() {
        let mut compositions = vec![named("Night desk", Rgb::BLACK)];
        let mut offered = Vec::new();
        assert!(offer(&mut compositions, &mut offered, built_in()));
        assert_eq!(compositions.len(), 5);
        assert_eq!(compositions[0].name, "Night desk");

        // Removed by the user: the next start does not bring it back.
        compositions.retain(|kept| kept.name != "Candle");
        assert!(!offer(&mut compositions, &mut offered, built_in()));
        assert_eq!(compositions.len(), 4);
    }
}
