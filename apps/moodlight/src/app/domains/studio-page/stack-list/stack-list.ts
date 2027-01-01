import {
	CdkDrag,
	type CdkDragDrop,
	CdkDragHandle,
	CdkDropList,
} from '@angular/cdk/drag-drop';
import { CdkContextMenuTrigger } from '@angular/cdk/menu';
import { NgTemplateOutlet } from '@angular/common';
import {
	ChangeDetectionStrategy,
	Component,
	computed,
	contentChild,
	Directive,
	ElementRef,
	inject,
	input,
	output,
	signal,
	TemplateRef,
} from '@angular/core';
import { Button } from '@moodlight/ui';

/**
 * One entry: what it is called, for a layer whether it shows, and a word on
 * what it holds — "17 elements".
 */
export type StackItem = { name: string; visible?: boolean; detail?: string };

/**
 * The settings of the chosen entry, unfolded under it when it is clicked:
 * `<ng-template stackDetail let-index>…</ng-template>` inside `stack-list`.
 */
@Directive({ selector: 'ng-template[stackDetail]' })
export class StackDetail {
	readonly template = inject<TemplateRef<{ $implicit: number }>>(TemplateRef);
}

/** A new name for one entry, in the stack's own indices (bottom is 0). */
export type StackRename = { index: number; name: string };

/** A move inside the stack, in the stack's own indices (bottom is 0). */
export type StackMove = { from: number; to: number };

/**
 * A stack — the composition's layers, or a layer's effects — **top first**,
 * as every layer editor lists them: what is drawn last is read first.
 *
 * Its indices in and out are the model's, bottom 0; the reversal is this
 * component's business alone. Organism content only: the page names the
 * section and draws its frame.
 *
 * ⚠️ The drag is doubled by the keyboard, always: the grip is a button that
 * takes ↑ and ↓, since neither the CDK nor the platform can drag without a
 * pointer.
 */
@Component({
	selector: 'stack-list',
	templateUrl: './stack-list.html',
	styleUrl: './stack-list.scss',
	imports: [
		Button,
		CdkContextMenuTrigger,
		CdkDrag,
		CdkDragHandle,
		CdkDropList,
		NgTemplateOutlet,
	],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StackList {
	readonly #host = inject<ElementRef<HTMLElement>>(ElementRef);

	readonly items = input.required<readonly StackItem[]>();
	readonly selected = input(0);
	/** What one entry is: "layer", "effect". */
	readonly noun = input('layer');

	readonly choose = output<number>();
	readonly move = output<StackMove>();
	readonly remove = output<number>();
	readonly visibility = output<number>();
	readonly add = output<void>();
	/**
	 * Entries are renamed where they are listed — a double click or F2 on the
	 * name, as a layer is in an image editor — rather than in a field apart.
	 */
	readonly renamable = input(false);
	readonly rename = output<StackRename>();

	/**
	 * A menu on each entry — a right click, or the Menu key or Shift+F10 on
	 * any of its buttons — given by the host as a `cdkMenu` template, which
	 * receives the entry's index (`let-index`).
	 */
	readonly menu = input<TemplateRef<unknown> | null>(null);

	/** The chosen entry's settings, when the host gives some. */
	protected readonly detail = contentChild(StackDetail);
	/**
	 * Whether the chosen entry shows its settings. A click on an entry
	 * chooses it and unfolds them; a click on the chosen one folds them
	 * again. Kept folded otherwise: the list stays a list.
	 */
	protected readonly unfolded = signal(false);

	/** The entry whose name is being typed, by its index in the model. */
	protected readonly editing = signal<number | null>(null);

	/** Top first, each with its index in the model. */
	protected readonly rows = computed(() =>
		this.items()
			.map((item, index) => ({ ...item, index }))
			.reverse(),
	);

	/**
	 * A click chooses an entry and unfolds its settings, or folds them on the
	 * entry already chosen. The second click of a double click is left out:
	 * the double click renames, it does not fold.
	 */
	protected clicked(event: MouseEvent, index: number): void {
		if (event.detail > 1) return;
		if (index === this.selected()) {
			this.unfolded.update((open) => !open);
		} else {
			this.unfolded.set(true);
			this.choose.emit(index);
		}
	}

	/** Types a new name for an entry: F2, a double click, or a host's menu. */
	startRename(index: number): void {
		if (!this.renamable()) return;
		this.editing.set(index);
		requestAnimationFrame(() => {
			const field = this.#host.nativeElement.querySelector<HTMLInputElement>(
				'.stack-list__name-field',
			);
			field?.focus();
			field?.select();
		});
	}

	protected onNameKey(event: KeyboardEvent, index: number): void {
		if (event.key === 'F2') {
			event.preventDefault();
			this.startRename(index);
		}
	}

	/** Enter or leaving the field keeps the name; Escape keeps the old one. */
	protected endRename(index: number, name: string, keep: boolean): void {
		if (this.editing() !== index) return;
		this.editing.set(null);
		const before = this.items()[index]?.name;
		const after = name.trim();
		if (keep && after && after !== before)
			this.rename.emit({ index, name: after });
		requestAnimationFrame(() =>
			this.#host.nativeElement
				.querySelector<HTMLElement>(`[data-name-index="${index}"]`)
				?.focus(),
		);
	}

	protected dropped(event: CdkDragDrop<unknown>): void {
		const last = this.items().length - 1;
		if (event.previousIndex === event.currentIndex) return;
		this.move.emit({
			from: last - event.previousIndex,
			to: last - event.currentIndex,
		});
	}

	/** ↑ raises it in the stack — drawn later, over more — and ↓ lowers it. */
	protected onGripKey(event: KeyboardEvent, index: number): void {
		const to =
			event.key === 'ArrowUp'
				? index + 1
				: event.key === 'ArrowDown'
					? index - 1
					: undefined;
		if (to === undefined) return;
		event.preventDefault();
		if (to < 0 || to >= this.items().length) return;
		this.move.emit({ from: index, to });
		// The row re-renders; the grip that moved keeps the focus, so it can be
		// pressed again.
		requestAnimationFrame(() =>
			this.#host.nativeElement
				.querySelector<HTMLElement>(`[data-index="${to}"]`)
				?.focus(),
		);
	}
}
