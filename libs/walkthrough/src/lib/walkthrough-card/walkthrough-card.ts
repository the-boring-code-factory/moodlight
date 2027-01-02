import { CdkTrapFocus } from '@angular/cdk/a11y';
import {
	afterRenderEffect,
	ChangeDetectionStrategy,
	Component,
	type ElementRef,
	input,
	output,
	viewChild,
} from '@angular/core';
import { Button } from '@moodlight/ui';

let next = 0;

/**
 * The card of a walkthrough's step: what the part outlined is for, where
 * the walkthrough stands, and the way on, back, or out.
 *
 * A modal dialog while it shows: the focus is kept inside it and moved to
 * its heading at each step, so a screen reader reads the step and the
 * keyboard never wanders into the page beneath. Escape ends it, the arrow
 * keys go on and back.
 */
@Component({
	selector: 'syn-walkthrough-card',
	templateUrl: './walkthrough-card.html',
	styleUrl: './walkthrough-card.scss',
	imports: [Button, CdkTrapFocus],
	host: {
		role: 'dialog',
		'aria-modal': 'true',
		'[attr.aria-label]': 'label() || null',
		'[attr.aria-labelledby]': 'label() ? null : headingId',
		'[attr.aria-describedby]': 'bodyId',
		'(keydown)': 'onKey($event)',
	},
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WalkthroughCard {
	/** The walkthrough's own name, when the dialog should carry it. */
	readonly label = input('');
	readonly heading = input.required<string>();
	readonly body = input.required<string>();
	/** From zero. */
	readonly index = input.required<number>();
	readonly count = input.required<number>();

	readonly next = output<void>();
	readonly previous = output<void>();
	readonly end = output<void>();

	protected readonly headingId = `syn-walkthrough-heading-${next}`;
	protected readonly bodyId = `syn-walkthrough-body-${next++}`;

	private readonly headingRef =
		viewChild.required<ElementRef<HTMLElement>>('headingEl');

	constructor() {
		// Each step moves the focus to its heading: read out, and the place
		// Tab starts from.
		afterRenderEffect(() => {
			this.index();
			this.heading();
			this.headingRef().nativeElement.focus({ preventScroll: true });
		});
	}

	protected get last(): boolean {
		return this.index() >= this.count() - 1;
	}

	protected onKey(event: KeyboardEvent): void {
		// No key reaches the page beneath while it shows: not its shortcuts,
		// nor a dialog's Escape — the CDK listens for those on the body.
		event.stopPropagation();
		if (event.key === 'Escape') {
			event.preventDefault();
			this.end.emit();
		} else if (event.key === 'ArrowRight' && !this.last) {
			// Not past the last: ending is Done, or Escape, never a stray arrow.
			event.preventDefault();
			this.next.emit();
		} else if (event.key === 'ArrowLeft' && this.index() > 0) {
			event.preventDefault();
			this.previous.emit();
		}
	}
}
