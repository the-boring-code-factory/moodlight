import {
	booleanAttribute,
	ChangeDetectionStrategy,
	Component,
	input,
	model,
} from '@angular/core';

/** One option. `value` is what the model carries while it is on. */
export type ToggleGroupOption = {
	value: string;
	/**
	 * What the option shows, or — with an icon or a picture — its accessible
	 * name and tooltip. Required either way: an icon-only control that
	 * announces nothing is the usual way this pattern is got wrong.
	 */
	label: string;
	/** A longer tooltip than the label, when the label is the visible text. */
	hint?: string;
	disabled?: boolean;
	/** Path data for a 24×24 stroked icon — see `ButtonGroupOption.icon`. */
	icon?: string;
	/**
	 * A picture instead of a path, for an icon drawn in colour. Decorative:
	 * the name still comes from `label`.
	 */
	image?: string;
};

/**
 * `ButtonGroup`'s look with any number of options on — a filter bar.
 *
 * Built on native checkboxes for the reason `ButtonGroup` is built on radios:
 * "any of these" *is* a set of checkboxes. The browser then gives Space to
 * toggle, a tab stop each, and "checked" / "not checked" to a screen reader.
 * The boxes are hidden from sight, never from the keyboard or the
 * accessibility tree; each label is the pill you see.
 */
@Component({
	selector: 'syn-toggle-group, fieldset[syn-toggle-group]',
	templateUrl: './toggle-group.html',
	styleUrl: './toggle-group.scss',
	host: {
		role: 'group',
		'[attr.aria-label]': 'ariaLabel()',
	},
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToggleGroup {
	readonly options = input.required<readonly ToggleGroupOption[]>();

	/** Two-way: the values that are on. `valueChange` is the change output. */
	readonly value = model<readonly string[]>([]);

	/** Turns the whole group off; an option can also be disabled alone. */
	readonly disabled = input(false, { transform: booleanAttribute });

	/** Names the group. */
	readonly ariaLabel = input<string | undefined>(undefined);

	protected isOn(value: string): boolean {
		return this.value().includes(value);
	}

	protected onChange(value: string, on: boolean): void {
		const rest = this.value().filter((v) => v !== value);
		// Kept in the options' order, so the model does not depend on the order
		// the options were clicked in.
		const next = on ? [...rest, value] : rest;
		const order = this.options().map((option) => option.value);
		this.value.set(
			[...next].sort((a, b) => order.indexOf(a) - order.indexOf(b)),
		);
	}
}
