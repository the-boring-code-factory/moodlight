import { CdkContextMenuTrigger, CdkMenu, CdkMenuItem } from '@angular/cdk/menu';
import {
	ChangeDetectionStrategy,
	Component,
	computed,
	ElementRef,
	inject,
	input,
	output,
	signal,
} from '@angular/core';
import type { Composition } from '@moodlight/backend-api';
import { Button, TextField, Toolbar, type ToolbarAction } from '@moodlight/ui';
import { AmbiencePreview } from '../../../core/components/ambience-preview/ambience-preview';
import { DeskThumbnail } from '../../../core/components/desk-thumbnail/desk-thumbnail';
import { PlaceIcon } from '../../../core/components/place-icon/place-icon';
import type { Placed } from '../../../core/models/desk-layout';
import { nextAfter } from '../../../core/stores/studio-store';

/** 24×24 stroked icons, as path data (`ToolbarAction.icon`). */
const ICONS = {
	new: 'M12 5v14M5 12h14',
	duplicate: 'M9 9h11v11H9zM5 15H4V4h11v1',
	rename: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
	delete: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
	import: 'M12 3v12M7 10l5 5 5-5M4 17v3h16v-3',
	export: 'M12 15V3M7 8l5-5 5 5M4 17v3h16v-3',
	exportAll: 'M12 12V3M8 7l4-4 4 4M4 12v8h16v-8M8 16h8',
	search: 'M11 4a7 7 0 1 0 0 14 7 7 0 1 0 0-14M20 20l-4-4',
} as const;

/** A new name for one composition of the library. */
export type LibraryRename = { id: string; name: string };

/**
 * The studio's library, in a drawer at the foot of the screen — as the
 * background manager's show lists its pictures.
 *
 * The handle is always there, fixed at the bottom: it names the composition
 * open and says what last happened. Pressed, the drawer rises with a row of
 * compositions to scroll through, each a snapshot of the desk lit by it —
 * moving while pointed at or focused; choosing one opens it
 * and the groups turned on follow it. A small toolbar makes a new one,
 * duplicates, renames (also a double click or F2 on a card) and deletes the
 * one open, imports a file of effects, exports the open one or all of
 * them, and filters the row by name.
 *
 * Takes inputs and emits outputs only: the page opens, saves and removes.
 * Organism content only — the drawer is its own frame, as the handle is.
 */
@Component({
	selector: 'effect-library',
	templateUrl: './effect-library.html',
	styleUrl: './effect-library.scss',
	imports: [
		AmbiencePreview,
		Button,
		CdkContextMenuTrigger,
		CdkMenu,
		CdkMenuItem,
		DeskThumbnail,
		PlaceIcon,
		TextField,
		Toolbar,
	],
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { '(keydown.escape)': 'close()' },
})
export class EffectLibrary {
	readonly #host = inject<ElementRef<HTMLElement>>(ElementRef);

	readonly library = input.required<readonly Composition[]>();
	/**
	 * The devices each card draws, where they stand on the desk. None: the
	 * card shows the effect as a strip instead.
	 */
	readonly desk = input<readonly Placed[]>([]);
	/** The id of the composition open in the studio. */
	readonly openId = input('');
	/** The names of the groups following each composition, by its id. */
	readonly followers = input<Readonly<Record<string, readonly string[]>>>({});
	/** What last happened, said on the handle. */
	readonly status = input('');
	readonly problem = input<string | null>(null);

	readonly choose = output<string>();
	readonly create = output<void>();
	readonly duplicate = output<string>();
	readonly rename = output<LibraryRename>();
	readonly remove = output<string>();
	/** Asked to add the effects of a file. */
	readonly import = output<void>();
	/** Asked to write one effect to a file, by id — or all of them. */
	readonly export = output<string | 'all'>();

	/** Whether the drawer is up. */
	readonly opened = signal(false);
	protected readonly query = signal('');
	/** The card pointed at or focused, by id: the only miniature moving. */
	protected readonly live = signal<string | null>(null);

	/** A card no longer pointed at or focused stops — unless another took over. */
	protected rest(id: string): void {
		this.live.update((live) => (live === id ? null : live));
	}
	protected readonly icons = ICONS;
	/** The composition whose name is being typed, by id. */
	protected readonly editing = signal<string | null>(null);
	/** The composition asked to be deleted, waiting for the second press. */
	protected readonly confirming = signal<string | null>(null);

	protected readonly current = computed(() =>
		this.library().find(({ id }) => id === this.openId()),
	);

	/** The row, filtered by name. */
	protected readonly shown = computed(() => {
		const query = this.query().trim().toLowerCase();
		return query
			? this.library().filter(({ name }) => name.toLowerCase().includes(query))
			: this.library();
	});

	/** The toolbar: what is done to the one open, then files. */
	protected readonly actions = computed<ToolbarAction[]>(() => {
		const none = !this.current();
		return [
			{ value: 'new', label: 'New effect', icon: ICONS.new },
			{
				value: 'duplicate',
				label: 'Duplicate',
				icon: ICONS.duplicate,
				disabled: none,
			},
			{
				value: 'rename',
				label: 'Rename',
				icon: ICONS.rename,
				shortcut: 'F2',
				disabled: none,
			},
			{
				value: 'delete',
				label: 'Delete',
				icon: ICONS.delete,
				shortcut: 'Delete',
				disabled: none,
			},
			{
				value: 'import',
				label: 'Import effects from a file',
				icon: ICONS.import,
				separated: true,
			},
			{
				value: 'export',
				label: 'Export this effect',
				icon: ICONS.export,
				disabled: none,
			},
			{
				value: 'export-all',
				label: 'Export the whole library',
				icon: ICONS.exportAll,
				disabled: this.library().length === 0,
			},
		];
	});

	protected onAction(action: string): void {
		const id = this.openId();
		if (action === 'new') this.create.emit();
		if (action === 'duplicate') this.duplicate.emit(id);
		if (action === 'rename') this.startRename(id);
		if (action === 'delete') this.confirming.set(id);
		if (action === 'import') this.import.emit();
		if (action === 'export') this.export.emit(id);
		if (action === 'export-all') this.export.emit('all');
	}

	protected readonly confirmed = computed(() =>
		this.library().find(({ id }) => id === this.confirming()),
	);

	protected toggle(): void {
		this.opened.update((opened) => !opened);
		if (this.opened())
			this.#focus('[aria-current="true"], .effect-library__card');
	}

	/** Escape, from anywhere in the drawer: down, the handle focused. */
	close(): void {
		if (!this.opened() || this.editing()) return;
		this.opened.set(false);
		this.#focus('.effect-library__handle');
	}

	protected describe(composition: Composition): string {
		const layers = composition.layers.length;
		const following = this.followers()[composition.id] ?? [];
		return [
			`${layers} layer${layers === 1 ? '' : 's'}`,
			following.length ? `followed by ${following.join(', ')}` : '',
		]
			.filter(Boolean)
			.join(' · ');
	}

	// ── the row, from the keyboard ────────────────────────────────────────

	/** ← → along the row, Home and End to its ends; F2 renames. */
	protected onCardKey(event: KeyboardEvent, index: number, id: string): void {
		if (event.key === 'F2') {
			event.preventDefault();
			this.startRename(id);
			return;
		}
		if (event.key === 'Delete') {
			event.preventDefault();
			this.confirming.set(id);
			return;
		}
		const last = this.shown().length - 1;
		const to =
			event.key === 'ArrowRight'
				? Math.min(index + 1, last)
				: event.key === 'ArrowLeft'
					? Math.max(index - 1, 0)
					: event.key === 'Home'
						? 0
						: event.key === 'End'
							? last
							: undefined;
		if (to === undefined) return;
		event.preventDefault();
		this.#focus(`[data-card-index="${to}"]`);
	}

	// ── renaming ──────────────────────────────────────────────────────────

	startRename(id: string): void {
		if (!this.library().some((kept) => kept.id === id)) return;
		this.editing.set(id);
		this.#focus('.effect-library__name-field', true);
	}

	/** Enter or leaving the field keeps the name; Escape keeps the old one. */
	protected endRename(id: string, name: string, keep: boolean): void {
		if (this.editing() !== id) return;
		this.editing.set(null);
		const before = this.library().find((kept) => kept.id === id)?.name;
		const after = name.trim();
		if (keep && after && after !== before)
			this.rename.emit({ id, name: after });
		this.#focus(`[data-card-id="${id}"]`);
	}

	protected onNameKey(event: KeyboardEvent, id: string, name: string): void {
		if (event.key === 'Enter') this.endRename(id, name, true);
		if (event.key === 'Escape') {
			// Escape here drops the name; it must not close the drawer too.
			event.stopPropagation();
			this.endRename(id, name, false);
		}
	}

	// ── deleting, in two presses ──────────────────────────────────────────

	/**
	 * What deleting costs. The one open: its groups follow the one taking its
	 * place. Another: its groups keep what they draw, and follow nothing.
	 */
	protected costOf(id: string): string {
		const following = this.followers()[id] ?? [];
		if (!following.length) return '';
		const one = following.length === 1;
		const names = following.join(', ');
		if (id === this.openId()) {
			const next = nextAfter(this.library(), id);
			return `${names} will follow ${next ? next.name : 'a new effect'}.`;
		}
		return `${names} ${one ? 'keeps' : 'keep'} what ${one ? 'it draws' : 'they draw'}, and ${one ? 'follows' : 'follow'} nothing.`;
	}

	protected keep(): void {
		this.confirming.set(null);
		this.#focus('[aria-current="true"], .effect-library__handle');
	}

	protected reallyRemove(): void {
		const id = this.confirming();
		this.confirming.set(null);
		if (id) this.remove.emit(id);
		// The card it was is gone: back to the handle, where Escape still
		// reaches the drawer.
		this.#focus('.effect-library__handle');
	}

	#focus(selector: string, select = false): void {
		requestAnimationFrame(() => {
			const element =
				this.#host.nativeElement.querySelector<HTMLElement>(selector);
			element?.focus();
			if (select && element instanceof HTMLInputElement) element.select();
		});
	}
}
