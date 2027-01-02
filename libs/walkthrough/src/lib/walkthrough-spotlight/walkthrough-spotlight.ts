import {
	ChangeDetectionStrategy,
	Component,
	computed,
	input,
} from '@angular/core';

/** A rectangle of the viewport, as `getBoundingClientRect` gives it. */
export type Spot = { x: number; y: number; width: number; height: number };

/** The air left round the part outlined. */
const MARGIN = 6;

/**
 * The veil over the page while a walkthrough shows, cut out round the part
 * presented, which is outlined. It takes every pointer event: the page
 * beneath is shown, not used, until the walkthrough ends.
 */
@Component({
	selector: 'syn-walkthrough-spotlight',
	templateUrl: './walkthrough-spotlight.html',
	styleUrl: './walkthrough-spotlight.scss',
	host: { 'aria-hidden': 'true' },
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WalkthroughSpotlight {
	/** The part presented; `null` dims the whole page. */
	readonly spot = input<Spot | null>(null);

	protected readonly hole = computed(() => {
		const spot = this.spot();
		return spot
			? {
					x: spot.x - MARGIN,
					y: spot.y - MARGIN,
					width: spot.width + 2 * MARGIN,
					height: spot.height + 2 * MARGIN,
				}
			: null;
	});
}
