/**
 * The `run_capability` wire contract — one command across every protocol.
 *
 * The Rust side routes on the request's `type`: Razer capabilities go to the
 * platform backend (DBus or REST), `Twinkly*` ones go over HTTP to the strip,
 * `Wiz*` ones over UDP to the bulb, `Alienware*` ones over USB to the
 * machine's own lighting controller.
 * The caller names the device by `participant` and never learns which protocol
 * answered — see `src-tauri/src/capability.rs`, the other half of this file.
 */

/**
 * The requests the interface actually sends today.
 *
 * ⚠️ Deliberately narrower than what Rust accepts: the full Razer set
 * (`GetDpi`, `SetChromaStatic`, …) is on the wire too, and entries join this
 * union as the interface grows a caller for them — the same
 * feature-by-feature rule the mock follows (root AGENTS.md §7). Declaring the
 * lot up front would be twenty entries nothing calls and nothing mocks.
 */
export type CapabilityRequest =
	| {
			/** On is `color` mode — the stored static colour, lit. Off is off. */
			type: 'TwinklySetPower';
			args: { on: boolean };
	  }
	| {
			/**
			 * Stores `#rrggbb`, and switches a lit strip to `color` mode so the
			 * change is visible. A dark strip stays dark — power is the other
			 * control.
			 */
			type: 'TwinklySetColor';
			args: { color: string };
	  }
	| {
			/** What the strip is doing right now — answers `Lighting`. */
			type: 'TwinklyGetLighting';
	  }
	// The same three for a WiZ bulb. On lights it with the colour last chosen
	// (kept by the backend while it was dark); a colour chosen while dark is
	// shown at the next On.
	| { type: 'WizSetPower'; args: { on: boolean } }
	| { type: 'WizSetColor'; args: { color: string } }
	| { type: 'WizGetLighting' }
	// The same three for an Alienware controller, plus its zones: a colour
	// goes to the zones named, or to every zone when `zones` is absent.
	| { type: 'AlienwareSetPower'; args: { on: boolean } }
	| { type: 'AlienwareSetColor'; args: { color: string; zones?: string[] } }
	| { type: 'AlienwareGetLighting' };

/**
 * Every answer `run_capability` can give to the requests above. `Ok` is the
 * shared "done, nothing to say"; whatever the protocol, a read answers with
 * its own tagged shape.
 */
export type CapabilityResponse =
	| { type: 'Ok' }
	| {
			type: 'Lighting';
			/**
			 * `color` is `#rrggbb` — what `syn-color-picker` produces. `zones`
			 * comes from an Alienware controller only: each zone's colour, with
			 * `color` the first zone's.
			 */
			value: {
				on: boolean;
				color: string;
				zones?: { id: string; label: string; color: string }[];
			};
	  };
