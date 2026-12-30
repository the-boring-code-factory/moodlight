//! Sweep the network and ask every WiZ bulb what it is showing.
//!
//! An example rather than a test: it needs a bulb on the network. It only
//! reads; nothing is changed.
//!
//! ```sh
//! cargo run -p wiz --example wiz-discover
//! ```

use std::time::Duration;

#[tokio::main]
async fn main() -> wiz::Result<()> {
    let found = wiz::discover(Duration::from_secs(2)).await?;
    println!("{} bulb(s)", found.len());

    for bulb in found {
        println!(
            "\n{} at {} · firmware {}",
            bulb.config.module_name, bulb.address, bulb.config.fw_version
        );

        match wiz::Device::new(bulb.address).pilot().await {
            Ok(pilot) => println!("  {pilot:?}"),
            Err(error) => println!("  could not be asked: {error}"),
        }
    }

    Ok(())
}
