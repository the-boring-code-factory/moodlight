//! Which folders the webview may have read, and nothing else.
//!
//! ⚠️ **The webview names paths; it does not choose them.** `wallpaper_bank`,
//! `wallpaper_thumbnail`, `wallpaper_palette` and `set_wallpaper` take a path
//! from the window. Without a check, a bug or a compromised dependency in the
//! bundle could have the backend decode, cache and hand back any file this
//! user can read. So a path is honoured only inside a folder the user granted:
//!
//! - one picked through the **native** folder dialog (`choose_wallpaper_folder`)
//!   — the webview cannot draw that dialog, so a folder in it was the user's
//!   choice;
//! - one already in `slideshow.json` when the application starts — the file the
//!   backend wrote after the same checks, or the user edited by hand. The
//!   playlist's folders count too: a folder taken out of the bank leaves its
//!   pictures in the show, reported missing rather than dropped.
//!
//! Grants only grow during a session. Taking a folder out of the bank and
//! putting it back must not need the dialog again, and nothing the webview
//! could gain by shrinking them.
//!
//! Not recursive, like the bank itself: a picture is in a granted folder when
//! its **parent** is that folder. Paths are compared once resolved — symlinks
//! and `..` followed — so `/granted/../etc/passwd` is `/etc/passwd`.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use crate::slideshow::state::Slideshow;

/// The folders the user granted, resolved.
#[derive(Debug, Default)]
pub struct Grants {
    folders: Mutex<HashSet<PathBuf>>,
}

impl Grants {
    /// Everything a saved show already names: its folders, and the folders
    /// of its playlist.
    pub fn seeded(show: &Slideshow) -> Self {
        let grants = Self::default();
        for folder in &show.directories {
            grants.grant(folder);
        }
        for picture in &show.playlist {
            if let Some(folder) = picture.parent() {
                grants.grant(folder);
            }
        }
        grants
    }

    /// Add a folder — one the native dialog answered.
    pub fn grant(&self, folder: &Path) {
        if let Ok(mut folders) = self.folders.lock() {
            folders.insert(resolve(folder));
        }
    }

    fn holds(&self, folder: &Path) -> bool {
        self.folders
            .lock()
            .map(|folders| folders.contains(&resolve(folder)))
            .unwrap_or(false)
    }

    /// A folder the bank may list.
    pub fn folder(&self, folder: &Path) -> Result<(), String> {
        if self.holds(folder) {
            Ok(())
        } else {
            Err(format!(
                "{} is not a folder you chose: add it with the folder dialog first",
                folder.display()
            ))
        }
    }

    /// A picture the backend may open — an image, directly in a granted
    /// folder.
    pub fn picture(&self, picture: &Path) -> Result<(), String> {
        let refused = || {
            format!(
                "{} is not a picture in a folder you chose",
                picture.display()
            )
        };
        if !super::looks_like_an_image(picture) {
            return Err(refused());
        }
        match picture.parent() {
            Some(folder) if self.holds(folder) => Ok(()),
            _ => Err(refused()),
        }
    }

    /// A whole show the webview sent: every folder of its bank granted, every
    /// picture of its playlist inside one.
    ///
    /// `playing` is not checked: the service keeps its own and ignores the
    /// window's (`keep_position`).
    pub fn show(&self, show: &Slideshow) -> Result<(), String> {
        for folder in &show.directories {
            self.folder(folder)?;
        }
        for picture in &show.playlist {
            self.picture(picture)?;
        }
        Ok(())
    }
}

/// The path with symlinks and `..` followed, or as given when it does not
/// exist — an unplugged drive is still the folder the user chose, and an
/// unresolved path can only equal a grant that was stored the same way.
fn resolve(path: &Path) -> PathBuf {
    std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn granted(folder: &Path) -> Grants {
        let grants = Grants::default();
        grants.grant(folder);
        grants
    }

    #[test]
    fn a_picture_in_a_chosen_folder_is_allowed() {
        let root = tempfile::tempdir().unwrap();
        let grants = granted(root.path());
        assert!(grants.folder(root.path()).is_ok());
        assert!(grants.picture(&root.path().join("dusk.jpg")).is_ok());
    }

    #[test]
    fn anything_else_on_the_disk_is_refused() {
        let root = tempfile::tempdir().unwrap();
        let grants = granted(root.path());
        assert!(grants.folder(Path::new("/etc")).is_err());
        assert!(grants.picture(Path::new("/etc/passwd")).is_err());
        assert!(grants.picture(Path::new("/home/you/secret.png")).is_err());
    }

    #[test]
    fn climbing_out_of_a_chosen_folder_is_refused() {
        let root = tempfile::tempdir().unwrap();
        let chosen = root.path().join("chosen");
        std::fs::create_dir_all(&chosen).unwrap();
        let grants = granted(&chosen);

        // Its parent, by `..`, is not the folder that was chosen.
        assert!(grants.folder(&chosen.join("..")).is_err());
        assert!(grants
            .picture(&chosen.join("..").join("elsewhere.png"))
            .is_err());
    }

    #[test]
    fn a_subfolder_is_not_the_folder() {
        // Not recursive, like the bank: choosing ~/Pictures is not choosing
        // everything under it.
        let root = tempfile::tempdir().unwrap();
        let below = root.path().join("below");
        std::fs::create_dir_all(&below).unwrap();
        let grants = granted(root.path());
        assert!(grants.folder(&below).is_err());
        assert!(grants.picture(&below.join("dusk.jpg")).is_err());
    }

    #[test]
    fn only_images_are_opened_even_inside_a_chosen_folder() {
        let root = tempfile::tempdir().unwrap();
        let grants = granted(root.path());
        assert!(grants.picture(&root.path().join("notes.txt")).is_err());
    }

    #[cfg(unix)]
    #[test]
    fn a_symlink_is_judged_by_where_it_leads() {
        let root = tempfile::tempdir().unwrap();
        let (chosen, other) = (root.path().join("chosen"), root.path().join("other"));
        std::fs::create_dir_all(&chosen).unwrap();
        std::fs::create_dir_all(&other).unwrap();
        let link = root.path().join("link");
        std::os::unix::fs::symlink(&chosen, &link).unwrap();

        let grants = granted(&chosen);
        assert!(
            grants.picture(&link.join("dusk.jpg")).is_ok(),
            "the same folder"
        );
        assert!(grants.folder(&other).is_err());
    }

    #[test]
    fn a_saved_show_grants_its_folders_and_its_playlists_folders() {
        let root = tempfile::tempdir().unwrap();
        let (bank, gone) = (root.path().join("bank"), root.path().join("gone"));
        std::fs::create_dir_all(&bank).unwrap();
        let show = Slideshow {
            directories: vec![bank.clone()],
            // From a folder since taken out of the bank — and unplugged.
            playlist: vec![gone.join("old.jpg")],
            ..Slideshow::default()
        };

        let grants = Grants::seeded(&show);
        assert!(grants.show(&show).is_ok());
        assert!(grants.picture(&bank.join("new.png")).is_ok());
    }

    #[test]
    fn a_show_naming_a_folder_nobody_chose_is_refused() {
        let root = tempfile::tempdir().unwrap();
        let grants = granted(root.path());

        let folder = Slideshow {
            directories: vec![root.path().to_path_buf(), PathBuf::from("/etc")],
            ..Slideshow::default()
        };
        assert!(grants.show(&folder).is_err());

        let picture = Slideshow {
            directories: vec![root.path().to_path_buf()],
            playlist: vec![PathBuf::from("/home/you/.ssh/id_ed25519.png")],
            ..Slideshow::default()
        };
        assert!(grants.show(&picture).is_err());
    }
}
