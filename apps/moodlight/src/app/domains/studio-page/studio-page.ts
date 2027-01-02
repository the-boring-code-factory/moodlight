import {
	type ElementRef,
	ChangeDetectionStrategy,
	Component,
	computed,
	effect,
	inject,
	type OnDestroy,
	type OnInit,
	signal,
	untracked,
	viewChild,
} from '@angular/core';
import { Dialog } from '@angular/cdk/dialog';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { ActivatedRoute } from '@angular/router';
import { type Composition, type GroupId, single } from '@moodlight/backend-api';
import { Panel, TabBar, type TabBarOption } from '@moodlight/ui';
import { offerWalkthrough, WalkthroughAnchor } from '@moodlight/walkthrough';
import { studioWalkthrough } from './studio-walkthrough';
import {
	type CoverChange,
	DESK_TOOLS,
	type DeskTool,
	DeskView,
} from '../../core/components/desk-view/desk-view';
import { ApplicationStore } from '../../core/stores/application-store';
import { DeskStore } from '../../core/stores/desk-store';
import { EditHistory } from '../../core/stores/edit-history';
import { nextAfter, StudioStore } from '../../core/stores/studio-store';
import { WallpapersStore } from '../../core/stores/wallpapers-store';
import { effectsFileOf } from '../../core/models/effects-export';
import { readStudioLast, writeStudioLast } from '../../core/models/studio-last';
import { DevicesPanel } from './devices-panel/devices-panel';
import {
	EffectLibrary,
	type LibraryRename,
} from './effect-library/effect-library';
import { EffectsPanel } from './effects-panel/effects-panel';
import {
	ImportDialog,
	type ImportDialogData,
	type ImportDialogResult,
} from './import-dialog/import-dialog';
import { LayersPanel } from './layers-panel/layers-panel';

/**
 * The effect studio: compositions of layers, each stacking effects.
 *
 * **An effect is an ambience** — the panel a group card uses, unchanged. A
 * layer stacks effects and lands on what is beneath with its own blend and
 * opacity; a composition stacks layers. What is built is **saved as it is
 * edited**, under an id that survives a rename — there is no save button.
 * The groups on over the desk are **the ones following it**, read from the
 * groups themselves: turning one on makes it follow — each save reaches it,
 * as a picture of the show reaches the groups following the show — and
 * turning it off ends that, leaving it lit as it was (STU-29). A group fed
 * by the show, or following another effect, is off. Choosing another effect
 * in the library takes the groups on along to it. The effect last edited is
 * the one open when the studio is entered again (STU-32).
 *
 * A group's plain ambience is a composition of one layer and one effect, so
 * a group opened here (`?group=<id>`) starts from what it shows.
 *
 * The panels come back one at a time around the desk (#3): the layers first
 * — a layer is a selection of elements, and the one chosen in the panel is
 * the one the desk shows and picks for; the effects panel shows what that
 * layer does over its selection.
 */
const storage = () =>
	typeof localStorage === 'undefined' ? undefined : localStorage;

@Component({
	selector: 'studio-page',
	templateUrl: './studio-page.html',
	styleUrl: './studio-page.scss',
	imports: [
		DeskView,
		DevicesPanel,
		EffectLibrary,
		EffectsPanel,
		LayersPanel,
		Panel,
		TabBar,
		WalkthroughAnchor,
	],
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		'(document:keydown)': 'onShortcut($event)',
		'(keydown.escape)': 'onEscape($event)',
	},
})
export class StudioPage implements OnInit, OnDestroy {
	readonly #studio = inject(StudioStore);
	readonly #app = inject(ApplicationStore);
	readonly #route = inject(ActivatedRoute);
	readonly #desk = inject(DeskStore);

	/**
	 * The whole desk, what is hidden on it left out: what the library's
	 * miniatures light, every group's devices, not only the ones on — a
	 * snapshot of the effect wherever it could go.
	 */
	protected readonly deskShown = computed(() => {
		const ghosts = new Set(this.#desk.ghosts());
		return this.#desk.placed().filter(({ device }) => !ghosts.has(device.id));
	});
	protected readonly draft = this.#studio.draft;
	protected readonly layer = this.#studio.currentLayer;
	protected readonly problem = this.#studio.problem;

	protected readonly tool = signal<DeskTool>('move');
	protected readonly desk = viewChild(DeskView);

	/**
	 * A tool's letter picks it — unless the key is meant for a field, or held
	 * with a modifier that makes it a shortcut of something else.
	 */
	protected onShortcut(event: KeyboardEvent): void {
		const target = event.target as HTMLElement | null;
		// A field keeps its own keys — its own undo included.
		if (target?.closest('input, textarea, select, [contenteditable="true"]')) {
			return;
		}
		if ((event.ctrlKey || event.metaKey) && !event.altKey) {
			const key = event.key.toLowerCase();
			if (key === 'z' || key === 'y') {
				event.preventDefault();
				void (key === 'y' || event.shiftKey ? this.redo() : this.undo());
			}
			// An image editor's: the chosen layer, duplicated.
			if (key === 'j' && !event.shiftKey) {
				event.preventDefault();
				this.#studio.duplicateLayer(this.#studio.layer());
			}
			// An image editor's: all, and with Shift, none.
			if (key === 'a') {
				event.preventDefault();
				if (event.shiftKey) this.desk()?.selectNone();
				else this.desk()?.selectAll();
			}
			return;
		}
		if (event.altKey || event.repeat) return;
		const tool = DESK_TOOLS.find(({ key }) => key === event.key.toLowerCase());
		if (tool) this.tool.set(tool.value);
	}
	/** A pick on the desk: every device it changed, kept per device (STU-3). */
	protected onCover(changes: readonly CoverChange[]): void {
		this.#studio.setCovers(changes);
	}

	// ── undo and redo ─────────────────────────────────────────────────────

	readonly #history = inject(EditHistory);

	protected async undo(): Promise<void> {
		const label = await this.#history.undo();
		if (label) this.status.set(`Undone: ${label}.`);
	}

	protected async redo(): Promise<void> {
		const label = await this.#history.redo();
		if (label) this.status.set(`Redone: ${label}.`);
	}

	/** What happened last, said where a screen reader hears it. */
	/** The column's top: the devices on the desk, or the layers — the work. */
	protected readonly sideTabs: readonly TabBarOption[] = [
		{ value: 'devices', label: 'Devices' },
		{ value: 'layers', label: 'Layers' },
	];
	protected readonly side = signal('layers');

	/**
	 * A window too narrow for the panels beside the desk: they become a
	 * drawer at the right edge. The same width as the stylesheet's.
	 */
	protected readonly narrow = toSignal(
		inject(BreakpointObserver)
			.observe('(max-width: 64rem)')
			.pipe(map(({ matches }) => matches)),
		{ initialValue: false },
	);
	/** The drawer of panels, on a narrow window. */
	private readonly panelsHandle =
		viewChild<ElementRef<HTMLElement>>('panelsHandle');
	protected readonly panelsOpen = signal(false);

	protected togglePanels(): void {
		this.panelsOpen.update((open) => !open);
	}

	/** Escape from inside the drawer of panels closes it — from elsewhere, not. */
	protected onEscape(event: Event): void {
		const from = event.target;
		if (from instanceof Element && from.closest('.studio-page__drawer'))
			this.closePanels();
	}

	protected closePanels(): void {
		if (!this.narrow() || !this.panelsOpen()) return;
		this.panelsOpen.set(false);
		this.panelsHandle()?.nativeElement.focus();
	}

	protected readonly status = signal('');

	protected readonly library = this.#studio.library;

	/** The names of the groups following each composition, by its id. */
	protected readonly followers = computed(() => {
		const byId: Record<string, string[]> = {};
		for (const { group } of this.#app.groups()) {
			if (group.follows) (byId[group.follows] ??= []).push(group.name);
		}
		return byId;
	});

	// ── saved as it is edited, and followed ───────────────────────────────

	/**
	 * The draft as last opened or saved. Once it changes, it is saved — there
	 * is no save button — and the groups turned on over the desk follow it.
	 */
	readonly #pristine = signal<Composition | null>(null);
	/** An edit not saved yet, kept to be saved on leaving. */
	#pending: Composition | null = null;

	readonly #wallpapers = inject(WallpapersStore);

	private readonly libraryDrawer = viewChild(EffectLibrary);

	constructor() {
		// Presented on a first visit, and again from the bar's help button.
		offerWalkthrough(
			studioWalkthrough({
				showSide: (side) => {
					this.side.set(side);
					this.panelsOpen.set(true);
				},
				showEffect: () => this.panelsOpen.set(true),
				openLibrary: () => {
					this.panelsOpen.set(false);
					this.libraryDrawer()?.opened.set(true);
				},
			}),
		);
		// The desk composes the one open: its groups on are its followers.
		effect(() => this.#desk.compose(this.draft().id));
		effect((onCleanup) => {
			const draft = this.draft();
			const pristine = this.#pristine();
			if (pristine === null || draft === pristine) return;
			this.#pending = draft;
			// A slider dragged is a stream of edits: the last one is enough.
			const timer = setTimeout(() => untracked(() => void this.#save()), 500);
			onCleanup(() => clearTimeout(timer));
		});
	}

	/** Saves the draft, and remembers it as the one last edited. */
	async #save(): Promise<boolean> {
		this.#studio.nameIfBlank();
		const draft = this.draft();
		this.#pending = null;
		this.#pristine.set(draft);
		if (!(await this.#studio.save(draft))) return false;
		writeStudioLast(storage(), draft.id);
		return true;
	}

	/** These groups follow this composition, saved. Says so, or why not. */
	async #follow(
		ids: readonly GroupId[],
		composition: Composition,
	): Promise<void> {
		if (ids.length === 0) return;
		const problem = await this.#app.followComposition(ids, composition.id);
		// Following it ended following the show: the show says who it feeds.
		await this.#wallpapers.refreshFollowers();
		const names = this.#names(ids);
		this.status.set(
			problem
				? `The groups could not follow ${composition.name}: ${problem}`
				: `${names.join(', ')} ${names.length > 1 ? 'follow' : 'follows'} ${composition.name}.`,
		);
	}

	#names(ids: readonly GroupId[]): string[] {
		return this.#desk
			.groups()
			.filter(({ id }) => ids.includes(id))
			.map((group) => group.name);
	}

	/**
	 * The bar over the desk, pressed: a group turned on follows the one open
	 * — saved first if it was not yet — and one turned off stops, keeping
	 * what it draws. The bar then shows what the groups do.
	 */
	protected async onGroups(wanted: readonly GroupId[]): Promise<void> {
		const on = this.#desk.shownGroups();
		const joining = wanted.filter((id) => !on.includes(id));
		const leaving = on.filter((id) => !wanted.includes(id));
		if (joining.length) {
			if (this.#pending || !this.#studio.saved()) {
				if (!(await this.#save())) return;
			}
			await this.#follow(joining, this.draft());
		}
		if (leaving.length) {
			const draft = this.draft();
			for (const id of leaving) {
				await this.#app.setGroupComposition(id, draft);
			}
			const names = this.#names(leaving);
			this.status.set(
				`${names.join(', ')} ${names.length > 1 ? 'keep' : 'keeps'} ${draft.name}, and ${names.length > 1 ? 'follow' : 'follows'} nothing.`,
			);
		}
	}

	ngOnDestroy(): void {
		// The last edit, if the pause before saving it had not passed.
		if (this.#pending) void this.#save();
		this.#desk.compose(null);
	}

	async ngOnInit(): Promise<void> {
		await Promise.all([
			this.#studio.getLibrary(),
			this.#app.getGroups(),
			this.#desk.load(),
			// Who the show feeds: those groups follow it, not the studio.
			this.#wallpapers.refreshFollowers(),
		]);
		// ⚠️ Read as text first: `Number(null)` is 0, which is a real group.
		const asked = this.#route.snapshot.queryParamMap.get('group');
		const wanted = asked === null ? Number.NaN : Number(asked);
		const status = this.#app.groups().find(({ group }) => group.id === wanted);
		const kept = (id: string | null | undefined) =>
			this.#studio.library().find((composition) => composition.id === id);
		if (status) {
			const { group } = status;
			// What it follows, from the library; else its own, saved as a new
			// composition once edited.
			this.#studio.open(
				kept(group.follows) ??
					group.composition ??
					single(group.ambience, group.name),
			);
			this.status.set(`Opened what ${group.name} shows.`);
		} else if (!this.#studio.saved()) {
			// The one last edited; else one a group on the desk follows.
			const followed = this.#desk
				.groups()
				.map(({ id }) => this.#desk.following().get(id))
				.map(kept)
				.find(Boolean);
			const resumed = kept(readStudioLast(storage())) ?? followed;
			if (resumed) this.#studio.open(resumed);
		}
		this.#pristine.set(this.draft());
	}

	// ── the library ───────────────────────────────────────────────────────

	/** Choosing one opens it, and takes the groups on along to it. */
	protected async open(id: string | undefined): Promise<void> {
		const chosen = this.#studio.library().find((kept) => kept.id === id);
		if (!chosen) return;
		if (this.#pending) await this.#save();
		const on = this.#desk.shownGroups();
		this.#studio.open(chosen);
		this.#pristine.set(this.draft());
		writeStudioLast(storage(), chosen.id);
		this.status.set(`Opened ${chosen.name}.`);
		await this.#follow(on, chosen);
	}

	/** A new composition, saved at once; the groups on go along to it. */
	protected async startOver(): Promise<void> {
		if (this.#pending) await this.#save();
		const on = this.#desk.shownGroups();
		this.#studio.startOver();
		if (!(await this.#save())) return;
		this.status.set(`${this.draft().name}, new.`);
		await this.#follow(on, this.draft());
	}

	/** A copy, saved beside it, opened and followed as any chosen one. */
	protected async duplicate(id: string): Promise<void> {
		if (this.#pending) await this.#save();
		const source = this.#studio.library().find((kept) => kept.id === id);
		if (!source) return;
		const copy: Composition = {
			...structuredClone(source),
			id: crypto.randomUUID(),
			name: `${source.name} copy`,
		};
		if (await this.#studio.save(copy)) await this.open(copy.id);
	}

	/**
	 * The one open is renamed as an edit — Undo takes it back — and saved
	 * with the rest; another is saved renamed at once.
	 */
	protected async renameKept({ id, name }: LibraryRename): Promise<void> {
		if (id === this.draft().id) {
			this.#studio.rename(name);
			return;
		}
		const kept = this.#studio.library().find((each) => each.id === id);
		if (kept) await this.#studio.save({ ...kept, name });
	}

	/**
	 * Gone from the library. The one open gives way to the next in the row —
	 * the one before when it was the last, a new one when none is left — and
	 * the groups on stay on: they follow the one taking its place. Another
	 * one's followers keep what they draw, and follow nothing.
	 */
	protected async removeKept(id: string): Promise<void> {
		const library = this.#studio.library();
		const { name } = library.find((kept) => kept.id === id) ?? this.draft();
		const open = id === this.draft().id;
		const on = open ? this.#desk.shownGroups() : [];
		const next = nextAfter(library, id);
		if (open) this.#pending = null;
		if (!(await this.#studio.remove(id))) return;
		this.status.set(`${name} is no longer in the library.`);
		if (!open) return;
		if (next) {
			this.#studio.open(next);
			this.#pristine.set(this.draft());
			writeStudioLast(storage(), next.id);
		} else {
			this.#studio.startOver();
			if (!(await this.#save())) return;
		}
		await this.#follow(on, this.draft());
	}

	// ── files ─────────────────────────────────────────────────────────────

	readonly #dialog = inject(Dialog);

	/**
	 * A file of effects, read and validated, then offered in the import
	 * dialog (STU-36): what to keep, and which device takes each one named.
	 */
	protected async importFile(): Promise<void> {
		const file = await this.#studio.readEffectsFile();
		if (!file) return;
		const opened = this.#dialog.open<ImportDialogResult, ImportDialogData>(
			ImportDialog,
			{
				data: { file, placed: this.#desk.placed() },
				panelClass: 'syn-dialog-panel',
				ariaLabel: 'Import effects',
			},
		);
		opened.closed.subscribe(async (result) => {
			if (!result) return;
			const added = await this.#studio.addCompositions(result.compositions);
			if (added === null) return;
			const carried = result.warnings.length
				? ` ${result.warnings.length} thing${result.warnings.length === 1 ? '' : 's'} did not carry: ${result.warnings.join(' ')}`
				: '';
			this.status.set(
				`${added} effect${added === 1 ? '' : 's'} added to the library.${carried}`,
			);
		});
	}

	/** The one open — its last edit saved first — or the whole library. */
	protected async exportFile(which: string): Promise<void> {
		if (this.#pending) await this.#save();
		const library = this.#studio.library();
		const chosen =
			which === 'all' ? library : library.filter(({ id }) => id === which);
		if (chosen.length === 0) return;
		const suggested =
			which === 'all' ? 'Moodlight effects' : (chosen[0]?.name ?? 'Effect');
		const path = await this.#studio.exportCompositions(
			effectsFileOf(chosen, this.#desk.placed()),
			suggested,
		);
		if (path) this.status.set(`Exported to ${path}.`);
	}
}
