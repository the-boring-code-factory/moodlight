import {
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
import { ActivatedRoute } from '@angular/router';
import { type Composition, type GroupId, single } from '@moodlight/backend-api';
import {
	Button,
	NumberField,
	Panel,
	Select,
	type SelectOption,
	SwitchComponent,
	TabBar,
	type TabBarOption,
	TextField,
} from '@moodlight/ui';
import {
	type CoverChange,
	DESK_TOOLS,
	type DeskTool,
	DeskView,
} from '../../core/components/desk-view/desk-view';
import { ApplicationStore } from '../../core/stores/application-store';
import { DeskStore } from '../../core/stores/desk-store';
import { EditHistory } from '../../core/stores/edit-history';
import { StudioStore } from '../../core/stores/studio-store';
import { DevicesPanel } from './devices-panel/devices-panel';
import { EffectsPanel } from './effects-panel/effects-panel';
import { LayersPanel } from './layers-panel/layers-panel';

/**
 * The effect studio: compositions of layers, each stacking effects.
 *
 * **An effect is an ambience** — the panel a group card uses, unchanged. A
 * layer stacks effects and lands on what is beneath with its own blend and
 * opacity; a composition stacks layers. What is built is saved by name in
 * the library. The groups turned on over the desk are the ones it is
 * composed for: once edited, they **draw the draft live**, and once saved
 * they **follow it** — saving it again reaches them, as a picture of the
 * show reaches the groups following the show (STU-29). Leaving unsaved puts
 * back what they followed.
 *
 * A group's plain ambience is a composition of one layer and one effect, so
 * a group opened here (`?group=<id>`) starts from what it shows.
 *
 * The panels come back one at a time around the desk (#3): the layers first
 * — a layer is a selection of elements, and the one chosen in the panel is
 * the one the desk shows and picks for; the effects panel shows what that
 * layer does over its selection.
 */
@Component({
	selector: 'studio-page',
	templateUrl: './studio-page.html',
	styleUrl: './studio-page.scss',
	imports: [
		Button,
		DeskView,
		DevicesPanel,
		EffectsPanel,
		LayersPanel,
		NumberField,
		Panel,
		Select,
		SwitchComponent,
		TabBar,
		TextField,
	],
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { '(document:keydown)': 'onShortcut($event)' },
})
export class StudioPage implements OnInit, OnDestroy {
	readonly #studio = inject(StudioStore);
	readonly #app = inject(ApplicationStore);
	readonly #route = inject(ActivatedRoute);
	readonly #desk = inject(DeskStore);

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

	protected readonly status = signal('');

	protected readonly library = computed<readonly SelectOption[]>(() =>
		this.#studio.library().map(({ name }) => ({ value: name, label: name })),
	);

	protected readonly named = computed(() => this.draft().name.trim() !== '');
	protected readonly saved = this.#studio.saved;

	// ── the groups following, and the draft shown on them ─────────────────

	/**
	 * The draft as last opened, saved or started: until it changes, the
	 * groups keep what they show. Once edited, the groups turned on over the
	 * desk draw it live.
	 */
	readonly #baseline = signal<Composition | null>(null);
	/** The groups drawing the draft now, to put back when it ends. */
	#previewed: GroupId[] = [];

	constructor() {
		effect((onCleanup) => {
			const draft = this.draft();
			const shown = this.#desk.shownGroups();
			const baseline = this.#baseline();
			if (baseline === null || draft === baseline) return;
			// A slider dragged is a stream of edits: the last one is enough.
			const timer = setTimeout(
				() => untracked(() => this.#preview(shown, draft)),
				60,
			);
			onCleanup(() => clearTimeout(timer));
		});
	}

	#preview(shown: readonly GroupId[], draft: Composition): void {
		const left = this.#previewed.filter((id) => !shown.includes(id));
		void this.#app.previewComposition(left, null);
		void this.#app.previewComposition(shown, draft);
		this.#previewed = [...shown];
	}

	/** The groups go back to what they show; the draft is the new baseline. */
	#endPreview(): void {
		void this.#app.previewComposition(this.#previewed, null);
		this.#previewed = [];
		this.#baseline.set(this.draft());
	}

	ngOnDestroy(): void {
		void this.#app.previewComposition(this.#previewed, null);
		this.#previewed = [];
	}

	async ngOnInit(): Promise<void> {
		await Promise.all([
			this.#studio.getLibrary(),
			this.#app.getGroups(),
			this.#desk.load(),
		]);
		// ⚠️ Read as text first: `Number(null)` is 0, which is a real group.
		const asked = this.#route.snapshot.queryParamMap.get('group');
		const wanted = asked === null ? Number.NaN : Number(asked);
		const status = this.#app.groups().find(({ group }) => group.id === wanted);
		if (status) {
			const { group } = status;
			// What it follows, from the library: saving it again reaches it.
			const followed = this.#studio
				.library()
				.find((kept) => kept.name === group.follows);
			this.#studio.open(
				followed ?? group.composition ?? single(group.ambience, group.name),
			);
			this.status.set(`Opened what ${group.name} shows.`);
		}
		this.#baseline.set(this.draft());
	}

	// ── the composition ────────────────────────────────────────────────────

	protected rename(name: string): void {
		this.#studio.rename(name);
	}

	protected async save(): Promise<void> {
		const name = this.draft().name.trim();
		if (!(await this.#studio.save({ ...this.draft(), name }))) return;
		// The groups turned on over the desk follow it from now on.
		const ids = this.#desk.shownGroups();
		const problem = ids.length
			? await this.#app.followComposition(ids, name)
			: null;
		this.#endPreview();
		const names = this.#desk
			.groups()
			.filter(({ id }) => ids.includes(id))
			.map((group) => group.name);
		this.status.set(
			problem
				? `Saved ${name}, but the groups could not follow it: ${problem}`
				: names.length
					? `Saved ${name}. ${names.join(', ')} ${names.length > 1 ? 'follow' : 'follows'} it.`
					: `Saved ${name}.`,
		);
	}

	protected open(name: string | undefined): void {
		const chosen = this.#studio.library().find((kept) => kept.name === name);
		if (!chosen) return;
		this.#studio.open(chosen);
		this.#endPreview();
		this.status.set(`Opened ${chosen.name}.`);
	}

	protected startOver(): void {
		this.#studio.startOver();
		this.#endPreview();
		this.status.set('A new composition.');
	}

	protected async removeSaved(): Promise<void> {
		const name = this.draft().name;
		if (await this.#studio.remove(name)) {
			this.status.set(`${name} is no longer in the library.`);
		}
	}

	// ── keeping time ──────────────────────────────────────────────────────

	protected onKeepTime(on: boolean): void {
		this.#studio.setTempo(on ? (this.draft().tempo ?? 120) : null);
	}

	protected onTempo(bpm: number): void {
		this.#studio.setTempo(bpm);
	}
}
