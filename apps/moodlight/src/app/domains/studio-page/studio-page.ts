import {
	ChangeDetectionStrategy,
	Component,
	computed,
	inject,
	type OnInit,
	signal,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
	type Ambience,
	type Blend,
	maskOf,
	single,
} from '@moodlight/backend-api';
import {
	Button,
	ButtonGroup,
	type ButtonGroupOption,
	CellGrid,
	NumberField,
	Panel,
	Select,
	type SelectOption,
	SliderComponent,
	SwitchComponent,
	TextField,
} from '@moodlight/ui';
import { AmbiencePanel } from '../../core/components/ambience-panel/ambience-panel';
import {
	type CoverChange,
	type DeskTool,
	DeskView,
} from '../../core/components/desk-view/desk-view';
import { keyLabels } from '../../core/models/key-matrix';
import { ApplicationStore } from '../../core/stores/application-store';
import { DeskStore } from '../../core/stores/desk-store';
import { EditHistory } from '../../core/stores/edit-history';
import { StudioStore } from '../../core/stores/studio-store';
import { StackList, type StackMove } from './stack-list/stack-list';

/** The shapes a layer's cells are picked on, until the desk selects (STU-12). */
export const SHAPES = [
	{ value: '6x22', label: 'Keyboard — 6 × 22', rows: 6, columns: 22 },
	{ value: '4x6', label: 'Keypad — 4 × 6', rows: 4, columns: 6 },
	{ value: '1x14', label: 'Mouse or strip — 1 × 14', rows: 1, columns: 14 },
	{ value: '1x1', label: 'One LED — 1 × 1', rows: 1, columns: 1 },
] as const;

/**
 * The tool rail, with an image editor's letters: V moves a device, H pans the
 * view; S picks an LED or a device, M, E and L draw round LEDs.
 */
const TOOLS: readonly (ButtonGroupOption & { value: DeskTool; key: string })[] =
	[
		{
			value: 'move',
			key: 'v',
			label: 'Move (V)',
			icon: 'M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20',
		},
		{
			value: 'hand',
			key: 'h',
			label: 'Hand (H)',
			icon: 'M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15',
		},
		{
			value: 'select',
			key: 's',
			label: 'Select (S): an LED, or a whole device',
			icon: 'M5 3l14 8-6 2-2 6z',
		},
		{
			value: 'rectangle',
			key: 'm',
			label: 'Rectangle (M)',
			icon: 'M4 4h3M10 4h4M17 4h3v3M20 10v4M20 17v3h-3M14 20h-4M7 20H4v-3M4 14v-4M4 7V4',
		},
		{
			value: 'ellipse',
			key: 'e',
			label: 'Ellipse (E)',
			icon: 'M12 5c5 0 9 3 9 7s-4 7-9 7-9-3-9-7 4-7 9-7z',
		},
		{
			value: 'lasso',
			key: 'l',
			label: 'Lasso (L)',
			icon: 'M7 22a5 5 0 0 1-2-4M3.3 14A7 7 0 0 1 3 12c0-5 4-8 9-8s9 3 9 8-4 8-9 8a10 10 0 0 1-3-.4M5 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
		},
	];

const BLENDS: readonly SelectOption[] = [
	{ value: 'over', label: 'Over — replaces what is beneath' },
	{ value: 'lighter', label: 'Lighter — the brighter of the two' },
	{ value: 'add', label: 'Add — light on light' },
	{ value: 'multiply', label: 'Multiply — darkens, a mask' },
];

/**
 * The effect studio: compositions of layers, each stacking effects.
 *
 * **An effect is an ambience** — the panel a group card uses, unchanged. A
 * layer stacks effects and lands on what is beneath with its own blend and
 * opacity; a composition stacks layers. What is built is saved by name in
 * the library and **given to a group as a copy** — editing the saved one
 * later does not reach the groups that took it.
 *
 * A group's plain ambience is a composition of one layer and one effect, so
 * a group opened here (`?group=<id>`) starts from what it shows.
 */
@Component({
	selector: 'studio-page',
	templateUrl: './studio-page.html',
	styleUrl: './studio-page.scss',
	imports: [
		AmbiencePanel,
		Button,
		ButtonGroup,
		CellGrid,
		DeskView,
		NumberField,
		Panel,
		Select,
		SliderComponent,
		StackList,
		SwitchComponent,
		TextField,
	],
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { '(document:keydown)': 'onShortcut($event)' },
})
export class StudioPage implements OnInit {
	readonly #studio = inject(StudioStore);
	readonly #app = inject(ApplicationStore);
	readonly #route = inject(ActivatedRoute);
	readonly #desk = inject(DeskStore);

	protected readonly draft = this.#studio.draft;
	protected readonly layerIndex = this.#studio.layer;
	protected readonly effectIndex = this.#studio.effect;
	protected readonly layer = this.#studio.currentLayer;
	protected readonly effect = this.#studio.currentEffect;
	protected readonly problem = this.#studio.problem;

	protected readonly blends = BLENDS;
	protected readonly tools = TOOLS;
	protected readonly tool = signal<DeskTool>('move');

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
			return;
		}
		if (event.altKey || event.repeat) return;
		const tool = TOOLS.find(({ key }) => key === event.key.toLowerCase());
		if (tool) this.tool.set(tool.value);
	}
	protected readonly shapes: readonly SelectOption[] = SHAPES;
	protected readonly shape = signal<string>(SHAPES[0].value);
	protected readonly geometry = computed(
		() => SHAPES.find((shape) => shape.value === this.shape()) ?? SHAPES[0],
	);

	// ── where the layer lands ───────────────────────────────────────────────

	/** The keys' names on a keyboard; a cell's place on anything else. */
	protected readonly cellLabels = computed(() => {
		const { rows, columns } = this.geometry();
		return rows >= 6 ? keyLabels(rows, columns) : [];
	});

	/** Whether the current layer names this shape, or follows `otherwise`. */
	protected readonly shapeNamed = computed(
		() => !!this.layer()?.selection.shapes?.[this.shape()],
	);

	/** What the current layer covers on the previewed shape, cell by cell. */
	protected readonly mask = computed(() => {
		const layer = this.layer();
		const { rows, columns } = this.geometry();
		const count = rows * columns;
		if (!layer) return Array<boolean>(count).fill(false);
		return maskOf(layer.selection, rows, columns) ?? Array(count).fill(false);
	});

	protected readonly coverCount = computed(
		() => this.mask().filter(Boolean).length,
	);

	/** A pick on the desk: every shape it changed, kept per shape (STU-3). */
	protected onCover(changes: readonly CoverChange[]): void {
		this.#studio.setCovers(changes);
	}

	// ── undo and redo ─────────────────────────────────────────────────────

	readonly #history = inject(EditHistory);
	protected readonly undoLabel = this.#history.undoLabel;
	protected readonly redoLabel = this.#history.redoLabel;

	protected async undo(): Promise<void> {
		const label = await this.#history.undo();
		if (label) this.status.set(`Undone: ${label}.`);
	}

	protected async redo(): Promise<void> {
		const label = await this.#history.redo();
		if (label) this.status.set(`Redone: ${label}.`);
	}

	protected onCells(mask: readonly boolean[]): void {
		this.#studio.setCover(this.shape(), mask, this.geometry().columns);
	}

	protected coverAll(): void {
		this.onCells(this.mask().map(() => true));
	}

	protected coverNone(): void {
		this.onCells(this.mask().map(() => false));
	}

	protected invert(): void {
		this.onCells(this.mask().map((on) => !on));
	}

	protected forgetShape(): void {
		this.#studio.forgetShape(this.shape());
	}

	protected onOtherwise(otherwise: boolean): void {
		this.#studio.setOtherwise(otherwise);
	}

	/** What happened last, said where a screen reader hears it. */
	protected readonly status = signal('');

	protected readonly layers = computed(() =>
		this.draft().layers.map(({ name, visible }) => ({ name, visible })),
	);

	protected readonly effects = computed(() =>
		(this.layer()?.effects ?? []).map((effect, index) => ({
			name: `${index + 1}. ${describe(effect.ambience)}`,
		})),
	);

	protected readonly library = computed<readonly SelectOption[]>(() =>
		this.#studio.library().map(({ name }) => ({ value: name, label: name })),
	);

	protected readonly groups = computed<readonly SelectOption[]>(() =>
		this.#app.groups().map(({ group }) => ({
			value: String(group.id),
			label: group.name,
		})),
	);
	/** Chosen in the list; until then, the first group — what the list shows. */
	protected readonly chosenTarget = signal<string | undefined>(undefined);
	protected readonly target = computed(
		() => this.chosenTarget() ?? this.groups()[0]?.value,
	);

	protected readonly named = computed(() => this.draft().name.trim() !== '');
	protected readonly saved = this.#studio.saved;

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
			this.#studio.open(
				group.composition ?? single(group.ambience, group.name),
			);
			this.chosenTarget.set(String(group.id));
			this.status.set(`Opened what ${group.name} shows.`);
		}
	}

	// ── the composition ────────────────────────────────────────────────────

	protected rename(name: string): void {
		this.#studio.rename(name);
	}

	protected async save(): Promise<void> {
		const name = this.draft().name.trim();
		if (await this.#studio.save({ ...this.draft(), name })) {
			this.status.set(`Saved ${name}.`);
		}
	}

	protected open(name: string | undefined): void {
		const chosen = this.#studio.library().find((kept) => kept.name === name);
		if (!chosen) return;
		this.#studio.open(chosen);
		this.status.set(`Opened ${chosen.name}.`);
	}

	protected startOver(): void {
		this.#studio.startOver();
		this.status.set('A new composition.');
	}

	protected async removeSaved(): Promise<void> {
		const name = this.draft().name;
		if (await this.#studio.remove(name)) {
			this.status.set(`${name} is no longer in the library.`);
		}
	}

	protected async give(): Promise<void> {
		const id = Number(this.target());
		const group = this.#app.groups().find((status) => status.group.id === id);
		if (!group) return;
		const outcome = await this.#app.setGroupComposition(id, this.draft());
		this.status.set(
			outcome.ok
				? `${group.group.name} now shows ${this.draft().name || 'this composition'} — a copy.`
				: `${group.group.name} could not take it.`,
		);
	}

	// ── layers ────────────────────────────────────────────────────────────

	protected chooseLayer(index: number): void {
		this.#studio.selectLayer(index);
	}

	protected addLayer(): void {
		this.#studio.addLayer();
	}

	protected removeLayer(index: number): void {
		this.#studio.removeLayer(index);
	}

	protected moveLayer({ from, to }: StackMove): void {
		this.#studio.moveLayer(from, to);
	}

	protected toggleLayer(index: number): void {
		const layer = this.draft().layers[index];
		if (layer) this.#studio.editLayer(index, { visible: !layer.visible });
	}

	protected renameLayer(name: string): void {
		this.#studio.editLayer(this.layerIndex(), { name: name.trim() || 'Layer' });
	}

	protected layerBlend(blend: string | undefined): void {
		this.#studio.editLayer(this.layerIndex(), { blend: blend as Blend });
	}

	protected layerOpacity(percent: number): void {
		this.#studio.editLayer(this.layerIndex(), { opacity: percent / 100 });
	}

	// ── keeping time ──────────────────────────────────────────────────────

	protected onKeepTime(on: boolean): void {
		this.#studio.setTempo(on ? (this.draft().tempo ?? 120) : null);
	}

	protected onTempo(bpm: number): void {
		this.#studio.setTempo(bpm);
	}

	protected onInTime(on: boolean): void {
		this.#studio.setBeats(on ? (this.effect()?.beats ?? 4) : null);
	}

	protected onBeats(beats: number): void {
		this.#studio.setBeats(beats);
	}

	// ── effects ───────────────────────────────────────────────────────────

	protected chooseEffect(index: number): void {
		this.#studio.selectEffect(index);
	}

	protected addEffect(): void {
		this.#studio.addEffect();
	}

	protected removeEffect(index: number): void {
		this.#studio.removeEffect(index);
	}

	protected moveEffect({ from, to }: StackMove): void {
		this.#studio.moveEffect(from, to);
	}

	protected effectBlend(blend: string | undefined): void {
		this.#studio.editEffect(this.effectIndex(), { blend: blend as Blend });
	}

	protected onAmbience(ambience: Ambience): void {
		this.#studio.setAmbience(ambience);
	}
}

/** An effect in a few words, for its line in the list. */
export function describe(ambience: Ambience): string {
	const { colour, motion } = ambience;
	const hue =
		colour.origin?.kind === 'rainbow'
			? 'Rainbow'
			: colour.colours.length === 1
				? colour.colours[0]
				: `${colour.colours.length} colours`;
	const moves: Record<string, string> = {
		none: 'still',
		wave: 'wave',
		pulse: 'pulse',
		starlight: 'stars',
		reactive: 'on presses',
	};
	return [hue, moves[motion.type], ambience.reaction ? '+ presses' : '']
		.filter(Boolean)
		.join(' · ');
}
