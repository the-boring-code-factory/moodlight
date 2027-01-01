import {
	ChangeDetectionStrategy,
	Component,
	ElementRef,
	inject,
	input,
	output,
	signal,
} from '@angular/core';

/** One action of a toolbar: an icon, named by its label. */
export type ToolbarAction = {
	value: string;
	/**
	 * The accessible name and the tooltip. Required: an icon button that
	 * announces nothing is the usual way this pattern is got wrong.
	 */
	label: string;
	/**
	 * Path data for a 24×24 stroked icon — see `ButtonGroupOption.icon`.
	 * Path data rather than markup: it needs no sanitizer.
	 */
	icon: string;
	/** Shown in the tooltip and announced (`aria-keyshortcuts`), e.g. `F2`. */
	shortcut?: string;
	disabled?: boolean;
	/** A gap before it: the actions after it are another family. */
	separated?: boolean;
};

/**
 * A row of icon buttons that act — an editor's toolbar, not a choice: for
 * one choice among several, `syn-button-group` with `appearance="tool"`.
 *
 * The WAI-ARIA toolbar pattern: one Tab stop for the whole bar, the arrow
 * keys moving along it, Home and End to its ends. A disabled action stays
 * reachable (`aria-disabled`) so a reader can learn it exists, and does
 * nothing.
 */
@Component({
	selector: 'syn-toolbar, div[syn-toolbar]',
	templateUrl: './toolbar.html',
	styleUrl: './toolbar.scss',
	host: {
		class: 'syn-toolbar',
		role: 'toolbar',
		'[attr.aria-label]': 'ariaLabel()',
		'[attr.aria-orientation]': 'orientation()',
		'[class.syn-toolbar--vertical]': "orientation() === 'vertical'",
		'(keydown)': 'onKey($event)',
	},
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Toolbar {
	readonly #host = inject<ElementRef<HTMLElement>>(ElementRef);

	readonly actions = input.required<readonly ToolbarAction[]>();
	/** Names the bar. A toolbar with no name is announced as nothing. */
	readonly ariaLabel = input<string | undefined>(undefined);
	readonly orientation = input<'horizontal' | 'vertical'>('horizontal');

	/** An action pressed, by its value. Never for a disabled one. */
	readonly action = output<string>();

	/** The one the bar's Tab stop lands on: the last one used. */
	protected readonly current = signal(0);

	protected tooltip(action: ToolbarAction): string {
		return action.shortcut
			? `${action.label} (${action.shortcut})`
			: action.label;
	}

	protected press(action: ToolbarAction, index: number): void {
		this.current.set(index);
		if (!action.disabled) this.action.emit(action.value);
	}

	protected onKey(event: KeyboardEvent): void {
		const last = this.actions().length - 1;
		const [back, forth] =
			this.orientation() === 'vertical'
				? ['ArrowUp', 'ArrowDown']
				: ['ArrowLeft', 'ArrowRight'];
		const from = this.current();
		const to =
			event.key === forth
				? Math.min(from + 1, last)
				: event.key === back
					? Math.max(from - 1, 0)
					: event.key === 'Home'
						? 0
						: event.key === 'End'
							? last
							: undefined;
		if (to === undefined) return;
		event.preventDefault();
		this.current.set(to);
		this.#host.nativeElement
			.querySelectorAll<HTMLButtonElement>('.syn-toolbar__action')
			[to]?.focus();
	}
}
