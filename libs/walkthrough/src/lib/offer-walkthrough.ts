import {
	afterNextRender,
	assertInInjectionContext,
	DestroyRef,
	inject,
} from '@angular/core';
import { Walkthroughs } from './walkthrough';
import type { Walkthrough } from './walkthrough-model';

/**
 * Whether the page is driven by a test or a capture (Playwright, a story's
 * play): no walkthrough opens there by itself, over what is being checked.
 */
export const automated = (): boolean =>
	typeof navigator !== 'undefined' && navigator.webdriver === true;

/**
 * Called in a page's — or a dialog's — constructor: offers its walkthrough
 * to the help button while it is on screen, and starts it on a first visit.
 *
 * ```ts
 * constructor() { offerWalkthrough(studioWalkthrough); }
 * ```
 */
export function offerWalkthrough(
	walkthrough: Walkthrough,
	options: { firstVisit?: boolean } = {},
): void {
	assertInInjectionContext(offerWalkthrough);
	const walkthroughs = inject(Walkthroughs);
	walkthroughs.offer(walkthrough);
	inject(DestroyRef).onDestroy(() => walkthroughs.withdraw(walkthrough));
	if (options.firstVisit === false || automated()) return;
	afterNextRender(() => walkthroughs.startIfUnseen(walkthrough));
}
