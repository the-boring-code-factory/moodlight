import { boolean, type InferOutput, object, string } from 'valibot';
import { ParticipantId } from './group';

/**
 * A WiZ bulb found on the network, as `discovery::WizBulb` serialises it.
 *
 * Its own file, like `twinkly.ts`: the store's `toBulb` is the only thing that
 * turns it into the `Device` the interface shows.
 */
export const WireWizBulb = object({
	/**
	 * `wiz-a8bb50a763a7` — keyed by MAC, so a bulb that takes a new lease is
	 * still the same participant. Opaque, like every participant.
	 */
	participant: ParticipantId,
	/**
	 * `WiZ_A763A7`, from the end of the MAC. A bulb carries no name of its
	 * own: the one its owner gave it lives in the WiZ app's cloud.
	 */
	name: string(),
	address: string(),
	/** `ESP01_SHRGB1C_31`. */
	module: string(),
	firmware: string(),
	/** Whether it shows colours, or only white. */
	colour: boolean(),
});
export type WireWizBulb = InferOutput<typeof WireWizBulb>;
