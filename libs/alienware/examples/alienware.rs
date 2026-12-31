//! List the Alienware controllers, or set a colour on one.
//!
//! ```sh
//! cargo run -p alienware --example alienware                    # list, reads sysfs only
//! cargo run -p alienware --example alienware -- ff0000          # every zone red
//! cargo run -p alienware --example alienware -- ff0000 numpad   # one zone
//! cargo run -p alienware --example alienware -- ffffff keyboard-left,numpad  # several
//! cargo run -p alienware --example alienware -- off
//! ```
//!
//! Writing needs the udev rule in `libs/alienware/udev/`, or root.

use alienware::{discover, Controller, Rgb};

fn parse_hex(text: &str) -> Option<Rgb> {
    let text = text.trim_start_matches('#');
    if text.len() != 6 {
        return None;
    }
    let value = u32::from_str_radix(text, 16).ok()?;
    Some(Rgb::new(
        (value >> 16) as u8,
        (value >> 8) as u8,
        value as u8,
    ))
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let found = discover();

    if args.is_empty() {
        println!("{} controller(s)", found.len());
        for controller in &found {
            let name = controller.model.map_or("unknown model", |m| m.name);
            println!(
                "\n{} · {:04x} · {name}",
                controller.node.display(),
                controller.product_id
            );
            for zone in controller.model.map_or(&[][..], |m| m.zones) {
                println!("  {:<16} {:#06x}  {}", zone.id, zone.mask, zone.label);
            }
        }
        return Ok(());
    }

    let target = found
        .iter()
        .find(|c| c.model.is_some())
        .ok_or("no known Alienware controller")?;
    let model = target.model.expect("filtered above");
    let mut controller = Controller::open(&target.node)?;

    if args[0] == "off" {
        controller.off(model)?;
        return Ok(());
    }
    let colour = parse_hex(&args[0]).ok_or("colour must be rrggbb")?;
    let zones = match args.get(1) {
        Some(ids) => ids.split(',').try_fold(0, |mask, id| {
            model
                .zone(id)
                .map(|zone| mask | zone.mask)
                .ok_or_else(|| alienware::Error::UnknownZone(id.to_string()))
        })?,
        None => model.all_zones(),
    };
    controller.show(&[(zones, colour)])?;
    Ok(())
}
