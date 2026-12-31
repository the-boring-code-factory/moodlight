/// Everything that can go wrong talking to an Alienware lighting controller.
#[derive(Debug, thiserror::Error)]
pub enum Error {
    /// The controller node could not be opened, written or read.
    ///
    /// `PermissionDenied` here almost always means the udev rule is missing:
    /// `/dev/hidraw*` is root-only by default.
    #[error("{node}: {source}")]
    Io {
        node: String,
        #[source]
        source: std::io::Error,
    },

    /// The controller never reported itself ready after a reset.
    #[error("{node} did not become ready")]
    NotReady { node: String },

    /// The model has no zone of that name.
    #[error("no zone named {0}")]
    UnknownZone(String),
}

pub type Result<T> = std::result::Result<T, Error>;
