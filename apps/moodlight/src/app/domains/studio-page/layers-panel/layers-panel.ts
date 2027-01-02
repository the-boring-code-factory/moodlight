import { CdkMenu, CdkMenuItem } from '@angular/cdk/menu';
import {
	ChangeDetectionStrategy,
	Component,
	computed,
	inject,
	viewChild,
} from '@angular/core';
import type { Blend } from '@moodlight/backend-api';
import { Select, type SelectOption, SliderComponent } from '@moodlight/ui';
import { cellsOf, countPicked } from '../../../core/models/desk-select';
import { DeskStore } from '../../../core/stores/desk-store';
import { StudioStore } from '../../../core/stores/studio-store';
import { describe } from '../effects-panel/effects-panel';
import {
	StackDetail,
	StackList,
	type StackMove,
	type StackRename,
} from '../stack-list/stack-list';

/** How a layer lands on what is beneath, said short: the row is narrow. */
export const BLENDS: readonly SelectOption[] = [
	{ value: 'over', label: 'Over' },
	{ value: 'lighter', label: 'Lighter' },
	{ value: 'add', label: 'Add' },
	{ value: 'multiply', label: 'Multiply' },
];

/**
 * The composition's layers, beside the desk: a layer is a selection of
 * elements and the effects stacked over it (STU-19).
 *
 * The layer chosen here is the one the desk shows and picks for — choosing
 * another shows its selection, and every pick on the desk, with a tool or
 * from a device's menu, lands on it. A layer is renamed where it is listed,
 * and a click on it unfolds how it lands — blend and opacity — under it. A
 * menu on each — rename, duplicate, hide, move, clear, remove — does what is
 * done to a layer as a whole.
 * Organism content only: the page names the section and draws its frame.
 */
@Component({
	selector: 'layers-panel',
	templateUrl: './layers-panel.html',
	styleUrl: './layers-panel.scss',
	imports: [
		CdkMenu,
		CdkMenuItem,
		Select,
		SliderComponent,
		StackDetail,
		StackList,
	],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LayersPanel {
	readonly #studio = inject(StudioStore);
	readonly #desk = inject(DeskStore);

	private readonly list = viewChild.required(StackList);

	protected readonly blends = BLENDS;
	protected readonly layers = computed(() => this.#studio.draft().layers);
	protected readonly layer = this.#studio.currentLayer;
	protected readonly index = this.#studio.layer;

	readonly #cells = computed(() => cellsOf(this.#desk.shown()));

	protected readonly items = computed(() => {
		const cells = this.#cells();
		return this.#studio
			.draft()
			.layers.map(({ name, visible, selection, effects }) => {
				const count = countPicked(selection, cells);
				const effect = effects[0];
				return {
					name,
					visible,
					count,
					// What it covers, and what it does there: a layer is read
					// whole in its line.
					detail: [
						`${count} element${count === 1 ? '' : 's'}`,
						effect ? describe(effect.ambience) : 'no effect',
					].join(' · '),
				};
			});
	});

	// ── the stack ─────────────────────────────────────────────────────────

	protected choose(index: number): void {
		this.#studio.selectLayer(index);
	}

	protected add(): void {
		this.#studio.addLayer();
	}

	protected remove(index: number): void {
		this.#studio.removeLayer(index);
	}

	protected move({ from, to }: StackMove): void {
		this.#studio.moveLayer(from, to);
	}

	protected toggle(index: number): void {
		const layer = this.#studio.draft().layers[index];
		if (layer) this.#studio.editLayer(index, { visible: !layer.visible });
	}

	protected rename({ index, name }: StackRename): void {
		this.#studio.editLayer(index, { name });
	}

	// ── its menu ──────────────────────────────────────────────────────────

	protected startRename(index: number): void {
		this.list().startRename(index);
	}

	protected duplicate(index: number): void {
		this.#studio.duplicateLayer(index);
	}

	/** It covers nothing again, as a new layer does; its effect is kept. */
	protected clear(index: number): void {
		this.#studio.editLayer(index, {
			selection: { devices: {}, shapes: {}, otherwise: false, gestures: {} },
		});
	}

	// ── how the chosen layer lands ────────────────────────────────────────

	protected blend(index: number, blend: string | undefined): void {
		if (blend) this.#studio.editLayer(index, { blend: blend as Blend });
	}

	protected opacity(index: number, percent: number): void {
		this.#studio.editLayer(index, { opacity: percent / 100 });
	}
}
