import { Directive, ElementRef, effect, inject, input } from '@angular/core';
import { Walkthroughs } from './walkthrough';

/**
 * Names an element a walkthrough's step can present:
 * `<nav synWalkthroughAnchor="tools">`. The name, not a selector, is what a
 * step points at, so a page can change its markup without breaking its
 * walkthrough.
 */
@Directive({ selector: '[synWalkthroughAnchor]' })
export class WalkthroughAnchor {
	readonly synWalkthroughAnchor = input.required<string>();

	readonly #walkthroughs = inject(Walkthroughs);
	readonly #element = inject<ElementRef<HTMLElement>>(ElementRef);

	constructor() {
		effect((onCleanup) => {
			const name = this.synWalkthroughAnchor();
			const element = this.#element.nativeElement;
			this.#walkthroughs.register(name, element);
			onCleanup(() => this.#walkthroughs.unregister(name, element));
		});
	}
}
