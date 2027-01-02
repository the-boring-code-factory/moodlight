import {
	ChangeDetectionStrategy,
	Component,
	type ElementRef,
	input,
	model,
	viewChildren,
} from '@angular/core';

/** One tab. `value` is what the model carries while it is the one shown. */
export type TabBarOption = { value: string; label: string };

/** Keeps the ids of several bars on one page apart. */
let nextId = 0;

/**
 * A row of tabs: which of several panels shows.
 *
 * The bar only, not the panels: the host draws each panel and gives it the id
 * `<idPrefix>-panel-<value>` and `aria-labelledby="<idPrefix>-tab-<value>"`,
 * so its content stays the host's to lay out.
 *
 * The WAI-ARIA tabs pattern, with automatic activation: one tab stop, on the
 * tab shown; the arrows, Home and End move along the row and show the tab
 * they land on.
 */
@Component({
	selector: 'syn-tab-bar',
	templateUrl: './tab-bar.html',
	styleUrl: './tab-bar.scss',
	host: {
		role: 'tablist',
		'[attr.aria-label]': 'ariaLabel()',
	},
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TabBar {
	readonly options = input.required<readonly TabBarOption[]>();

	/** Two-way: the tab shown. `valueChange` is the change output. */
	readonly value = model<string | undefined>(undefined);

	/** Names the row. */
	readonly ariaLabel = input<string | undefined>(undefined);

	/** Starts every id the bar gives out, and the panels' ids it points at. */
	readonly idPrefix = input(`syn-tab-bar-${nextId++}`);

	protected readonly tabs = viewChildren<ElementRef<HTMLButtonElement>>('tab');

	/** The tab shown — the first until one is chosen. */
	protected isShown(value: string): boolean {
		return (this.value() ?? this.options()[0]?.value) === value;
	}

	protected show(value: string): void {
		this.value.set(value);
	}

	protected onKey(event: KeyboardEvent, index: number): void {
		const count = this.options().length;
		const moves: Record<string, number> = {
			ArrowRight: (index + 1) % count,
			ArrowLeft: (index - 1 + count) % count,
			Home: 0,
			End: count - 1,
		};
		const next = moves[event.key];
		if (next === undefined) return;
		event.preventDefault();
		const option = this.options()[next];
		if (!option) return;
		this.show(option.value);
		this.tabs()[next]?.nativeElement.focus();
	}
}
