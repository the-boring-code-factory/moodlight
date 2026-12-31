import { array, type InferOutput, object, string } from 'valibot';
import { ParticipantId } from './group';

/** One lit area of an Alienware machine: `numpad`, `Numpad`. */
export const WireAlienwareZone = object({
	/** Stable, kebab-case: what `AlienwareSetColor` names. */
	id: string(),
	label: string(),
});
export type WireAlienwareZone = InferOutput<typeof WireAlienwareZone>;

/**
 * An Alienware lighting controller, as `discovery::AlienwareDevice`
 * serialises it.
 *
 * Its own file, like `wiz.ts`: the store's `toLaptop` is the only thing that
 * turns it into the `Device` the interface shows.
 */
export const WireAlienwareDevice = object({
	/**
	 * `alienware-0523` — the controller's USB product id. One controller per
	 * machine and no serial to key on. Opaque, like every participant.
	 */
	participant: ParticipantId,
	/** `Alienware 18`: the model, which is also the machine. */
	name: string(),
	/** `0523`, lower-case hex. */
	product_id: string(),
	zones: array(WireAlienwareZone),
});
export type WireAlienwareDevice = InferOutput<typeof WireAlienwareDevice>;
