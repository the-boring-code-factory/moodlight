use std::net::Ipv4Addr;

/// Everything that can go wrong talking to a WiZ bulb.
#[derive(Debug, thiserror::Error)]
pub enum Error {
    /// The network refused, or nothing answered in time.
    #[error("network error: {0}")]
    Network(String),

    /// It answered, but not with what the protocol says.
    ///
    /// Kept apart from `Network` for the same reason as in `twinkly`: one
    /// means the bulb is unreachable, the other that our reading of the
    /// protocol is wrong.
    #[error("{address} answered something unexpected: {detail}")]
    Unexpected { address: Ipv4Addr, detail: String },

    /// It understood the request and said no — a JSON-RPC `error` member, such
    /// as `-32601 Method not found` from an older firmware.
    #[error("{address} refused {method}: {code} {message}")]
    Refused {
        address: Ipv4Addr,
        method: String,
        code: i64,
        message: String,
    },
}

impl From<std::io::Error> for Error {
    fn from(error: std::io::Error) -> Self {
        Self::Network(error.to_string())
    }
}

pub type Result<T> = std::result::Result<T, Error>;
