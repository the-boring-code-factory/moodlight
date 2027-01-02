import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
	ChangeDetectionStrategy,
	Component,
	computed,
	inject,
	signal,
} from '@angular/core';
import type { Composition, EffectsFile } from '@moodlight/backend-api';
import { Button, CheckboxComponent } from '@moodlight/ui';
import type { Placed } from '../../../core/models/desk-layout';
import {
	type Cited,
	citedIn,
	firstChoice,
	type ImportChoice,
	transpose,
} from '../../../core/models/effects-import';

/** What the dialog is given: the file read, and the user's desk. */
export type ImportDialogData = { file: EffectsFile; placed: readonly Placed[] };

/** Its answer: the effects to add, and what did not carry. */
export type ImportDialogResult = {
	compositions: Composition[];
	warnings: string[];
};

/** What a device kind is called, for a heading. */
const KINDS: Readonly<Record<string, string>> = {
	keyboard: 'Keyboard',
	mouse: 'Mouse',
	mousemat: 'Mouse mat',
	headset: 'Headset',
	strip: 'String',
	bulb: 'Bulb',
	laptop: 'Laptop',
	streaming: 'Camera',
	accessory: 'Accessory',
	unknown: 'Device',
};

/**
 * Importing a file of effects (STU-36): the effects it holds, each of which
 * can be left out, and for each device they name, the user's devices of the
 * same kind to take its place — one, several, or none — chosen in advance
 * (the same device, then model, then size). What does not carry is listed
 * as the choice changes, before anything is added.
 *
 * ⚠️ No `role="dialog"` here: the CDK's container carries it.
 */
@Component({
	selector: 'import-dialog',
	templateUrl: './import-dialog.html',
	styleUrl: './import-dialog.scss',
	imports: [Button, CheckboxComponent],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportDialog {
	readonly #ref = inject<DialogRef<ImportDialogResult | undefined>>(DialogRef);
	readonly #data = inject<ImportDialogData>(DIALOG_DATA);

	protected readonly file = this.#data.file;
	protected readonly choice = signal<ImportChoice>(
		firstChoice(this.#data.file, this.#data.placed),
	);

	/** The devices the kept effects name. */
	protected readonly cited = computed(() =>
		citedIn(this.file, this.choice().effects, this.#data.placed),
	);

	protected readonly outcome = computed(() =>
		transpose(this.file, this.choice(), this.#data.placed),
	);

	protected readonly kept = computed(
		() => this.choice().effects.filter(Boolean).length,
	);

	protected kindOf(cited: Cited): string {
		return KINDS[cited.described?.kind ?? 'unknown'] ?? 'Device';
	}

	protected isTarget(cited: Cited, device: string): boolean {
		return (this.choice().targets[cited.id] ?? []).includes(device);
	}

	protected keep(index: number, on: boolean): void {
		this.choice.update((choice) => ({
			...choice,
			effects: choice.effects.map((was, i) => (i === index ? on : was)),
		}));
	}

	protected target(cited: Cited, device: string, on: boolean): void {
		this.choice.update((choice) => {
			const before = choice.targets[cited.id] ?? [];
			const after = on
				? [...before.filter((id) => id !== device), device]
				: before.filter((id) => id !== device);
			return { ...choice, targets: { ...choice.targets, [cited.id]: after } };
		});
	}

	protected submit(event: Event): void {
		event.preventDefault();
		if (!this.kept()) return;
		this.#ref.close(this.outcome());
	}

	protected cancel(): void {
		this.#ref.close(undefined);
	}
}
