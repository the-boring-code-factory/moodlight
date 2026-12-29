//! The MCP server's bearer token.
//!
//! One secret per user, generated the first time the server starts and kept
//! in `~/.config/moodlight/mcp-token` with mode 0600. An MCP client is given
//! it once, in its configuration, as `Authorization: Bearer <token>`.
//!
//! ⚠️ **Read, never rotated.** A token that changed at each start would break
//! every client configured with the last one. Deleting the file is how to
//! revoke it: the next start writes a new one.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use axum::extract::Request;
use axum::http::{header, StatusCode};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};

/// 32 random bytes, hex-encoded: 256 bits, and only characters a header and a
/// shell both take without quoting.
const TOKEN_BYTES: usize = 32;

/// `$XDG_CONFIG_HOME/moodlight/mcp-token`, or `~/.config/moodlight/mcp-token`.
pub fn default_path() -> Option<PathBuf> {
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".config")))?;
    Some(base.join("moodlight").join("mcp-token"))
}

/// The token at the default path, created there if there is none yet.
pub fn load_or_create() -> Result<Arc<str>, String> {
    let path = default_path().ok_or("neither XDG_CONFIG_HOME nor HOME is set")?;
    load_or_create_at(&path).map_err(|error| format!("{}: {error}", path.display()))
}

pub fn load_or_create_at(path: &Path) -> std::io::Result<Arc<str>> {
    match std::fs::read_to_string(path) {
        Ok(text) if !text.trim().is_empty() => {
            // Tightened again on every start: a file copied in by hand, or
            // loosened by a backup tool, should not stay readable by others.
            restrict(path)?;
            return Ok(Arc::from(text.trim()));
        }
        // Empty is as good as missing — a crash between create and write.
        Ok(_) => {}
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
        Err(error) => return Err(error),
    }

    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let mut noise = [0u8; TOKEN_BYTES];
    getrandom::fill(&mut noise).map_err(|error| std::io::Error::other(error.to_string()))?;
    let token: String = noise.iter().map(|byte| format!("{byte:02x}")).collect();

    let mut file = private_file(path)?;
    file.write_all(token.as_bytes())?;
    file.sync_all()?;
    Ok(Arc::from(token))
}

/// Opened 0600 from the start — not created then narrowed, which leaves a
/// moment where the token is readable by anyone.
#[cfg(unix)]
fn private_file(path: &Path) -> std::io::Result<std::fs::File> {
    use std::os::unix::fs::OpenOptionsExt;
    let file = std::fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(0o600)
        .open(path)?;
    // `mode` applies only when the file is created; an empty file left from
    // before keeps whatever it had.
    restrict(path)?;
    Ok(file)
}

/// Windows has no mode bits; the profile directory's ACL is what protects it.
#[cfg(not(unix))]
fn private_file(path: &Path) -> std::io::Result<std::fs::File> {
    std::fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .open(path)
}

#[cfg(unix)]
fn restrict(path: &Path) -> std::io::Result<()> {
    use std::os::unix::fs::PermissionsExt;
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600))
}

#[cfg(not(unix))]
fn restrict(_path: &Path) -> std::io::Result<()> {
    Ok(())
}

/// Whether a request's `Authorization` header carries `token`.
pub fn authorised(header: Option<&str>, token: &str) -> bool {
    let Some(presented) = header.and_then(|value| value.strip_prefix("Bearer ")) else {
        return false;
    };
    constant_time_eq(presented.trim().as_bytes(), token.as_bytes())
}

/// Equal or not, in a time that does not say how much of it matched.
fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |diff, (x, y)| diff | (x ^ y)) == 0
}

/// The axum middleware: 401 unless the request carries the token.
pub async fn require(token: Arc<str>, request: Request, next: Next) -> Response {
    let header = request
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok());

    if authorised(header, &token) {
        next.run(request).await
    } else {
        (
            StatusCode::UNAUTHORIZED,
            [(header::WWW_AUTHENTICATE, "Bearer")],
            "Moodlight's MCP server needs `Authorization: Bearer <token>` — the token is in ~/.config/moodlight/mcp-token",
        )
            .into_response()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_first_start_writes_a_private_token_and_later_ones_read_it() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("moodlight").join("mcp-token");

        let first = load_or_create_at(&path).unwrap();
        assert_eq!(first.len(), TOKEN_BYTES * 2);
        assert!(first.chars().all(|c| c.is_ascii_hexdigit()));

        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = std::fs::metadata(&path).unwrap().permissions().mode();
            assert_eq!(mode & 0o777, 0o600);
        }

        // Stable: a client configured once keeps working.
        assert_eq!(load_or_create_at(&path).unwrap(), first);
    }

    #[cfg(unix)]
    #[test]
    fn a_token_left_readable_is_made_private_again() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("mcp-token");
        std::fs::write(&path, "abc\n").unwrap();
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o644)).unwrap();

        assert_eq!(&*load_or_create_at(&path).unwrap(), "abc");
        let mode = std::fs::metadata(&path).unwrap().permissions().mode();
        assert_eq!(mode & 0o777, 0o600);
    }

    #[test]
    fn only_the_exact_bearer_token_is_let_in() {
        assert!(authorised(Some("Bearer s3cret"), "s3cret"));

        assert!(!authorised(None, "s3cret"));
        assert!(!authorised(Some("s3cret"), "s3cret"));
        assert!(!authorised(Some("Basic s3cret"), "s3cret"));
        assert!(!authorised(Some("Bearer s3cre"), "s3cret"));
        assert!(!authorised(Some("Bearer s3cret!"), "s3cret"));
        assert!(!authorised(Some("Bearer "), "s3cret"));
    }
}
