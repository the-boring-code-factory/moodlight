import {
	ChangeDetectionStrategy,
	Component,
	computed,
	inject,
} from '@angular/core';
import { ToggleGroup, type ToggleGroupOption } from '@moodlight/ui';
import {
	DEVICE_KINDS,
	type DeviceKind,
	KIND_LABELS,
} from '../../models/kind-filter';
import {
	type Source,
	SOURCE_LABELS,
	SOURCES_UNAVAILABLE,
} from '../../models/source';
import { ApplicationStore } from '../../stores/application-store';

const SOURCE_ORDER: readonly Source[] = [
	'chroma',
	'twinkly',
	'wiz',
	'alienware',
	'govee',
];

/**
 * The brands by name, short enough for a pill — named rather than drawn: with
 * no maker's logo allowed (DEV-9), a name is what identifies a brand, and a
 * pictogram of our own was one more thing to decode.
 */
const BRAND_NAMES: Record<Source, string> = {
	chroma: 'Razer',
	twinkly: 'Twinkly',
	wiz: 'WiZ',
	alienware: 'Alienware',
	govee: 'Govee',
};

/**
 * What "Waiting for a group" looks for, and what it shows.
 *
 * Two rows, and they do not mean the same thing:
 *
 * - **brands** are the sources (DEC-4): off stops looking — no daemon call, no
 *   network sweep — and that brand's devices leave the application;
 * - **kinds** only hide tiles from the tray: the devices are still found and
 *   still drive their groups.
 *
 * Kinds are offered only for what is waiting, plus any hidden ones, so a chip
 * never filters an empty set and a hidden kind can always be shown again.
 */
@Component({
	selector: 'device-filter',
	templateUrl: './device-filter.html',
	styleUrl: './device-filter.scss',
	imports: [ToggleGroup],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeviceFilter {
	readonly #store = inject(ApplicationStore);

	protected readonly brands: readonly ToggleGroupOption[] = SOURCE_ORDER.map(
		(source) => {
			const unavailable = SOURCES_UNAVAILABLE.includes(source);
			return {
				value: source,
				label: BRAND_NAMES[source],
				hint: unavailable
					? `${SOURCE_LABELS[source]} — not implemented yet`
					: `Look for ${SOURCE_LABELS[source]} devices`,
				disabled: unavailable,
			};
		},
	);

	protected readonly looking = computed(() =>
		SOURCE_ORDER.filter((source) => this.#store.sources()[source]),
	);

	protected readonly kinds = computed((): ToggleGroupOption[] => {
		const hidden = this.#store.hiddenKinds();
		// The kinds waiting, not every kind found: a mouse already in a group
		// is not in the tray, and a chip for it would hide nothing.
		const waiting = new Set(this.#store.unassigned());
		const present = new Set<DeviceKind>([
			...this.#store
				.devices()
				.filter((device) => waiting.has(device.id))
				.map((device) => device.kind),
			...hidden,
		]);
		return DEVICE_KINDS.filter((kind) => present.has(kind)).map((kind) => ({
			value: kind,
			label: `Show ${KIND_LABELS[kind].toLowerCase()}`,
			image: `assets/devices/${kind}.svg`,
		}));
	});

	protected readonly shown = computed(() => {
		const hidden = this.#store.hiddenKinds();
		return this.kinds()
			.map((option) => option.value)
			.filter((kind) => !hidden.includes(kind as DeviceKind));
	});

	protected onBrands(on: readonly string[]): void {
		for (const source of SOURCE_ORDER) {
			const enabled = on.includes(source);
			if (enabled !== this.#store.sources()[source]) {
				this.#store.setSource(source, enabled);
			}
		}
	}

	protected onKinds(shown: readonly string[]): void {
		// Kinds not offered right now keep whatever they were.
		const offered = this.kinds().map((option) => option.value);
		const kept = this.#store
			.hiddenKinds()
			.filter((kind) => !offered.includes(kind));
		const hidden = DEVICE_KINDS.filter(
			(kind) => offered.includes(kind) && !shown.includes(kind),
		);
		this.#store.setHiddenKinds([...kept, ...hidden]);
	}
}
