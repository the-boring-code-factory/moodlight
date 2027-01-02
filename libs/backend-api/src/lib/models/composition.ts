import {
	array,
	boolean,
	type InferOutput,
	literal,
	maxValue,
	minValue,
	nullable,
	number,
	object,
	optional,
	picklist,
	pipe,
	record,
	string,
	tuple,
	union,
	variant,
} from 'valibot';
import { Ambience } from './ambience';
import { composeMatrix, type Press, type Tick } from './compose';

/**
 * Compositions: layers of effects, each over the LEDs it was given.
 *
 * The mirror of `razer::engine::composition`. An **effect** is an ambience; a
 * **layer** stacks effects over a selection kept per device, per device
 * shape as a fallback; a
 * **composition** stacks layers, bottom to top. A group's plain ambience is a
 * composition of one layer and one effect covering everything — `single()`.
 *
 * ⚠️ **The Rust compositor written twice**, like `compose.ts`: the preview is
 * drawn here, and `composition.spec.ts` asserts what the Rust tests assert.
 */

const Unit = pipe(number(), minValue(0), maxValue(1));

/** How a layer — or an effect inside one — lands on what is beneath it. */
export const Blend = picklist(['over', 'lighter', 'add', 'multiply']);
export type Blend = InferOutput<typeof Blend>;

/** What a layer covers on one device, or one shape. Cells are `[row, column]`. */
export const Cover = variant('kind', [
	object({ kind: literal('all') }),
	object({ kind: literal('none') }),
	object({
		kind: literal('cells'),
		cells: array(tuple([number(), number()])),
	}),
]);
export type Cover = InferOutput<typeof Cover>;

/** How a gesture meets the selection already there. */
export const GestureMode = picklist(['replace', 'add', 'subtract']);
export type GestureMode = InferOutput<typeof GestureMode>;

/**
 * One gesture of the studio's that built a selection on a device: a group —
 * `row-3`, `wasd`, `even`, or `all` for every element — or the elements a
 * click, a rectangle, an ellipse or a lasso caught, by name (`KeyW`,
 * `led-3`). The shape drawn means nothing on another device; a group and
 * the name of a key do, which is what lets a selection be replayed there.
 */
export const Gesture = union([
	object({ mode: GestureMode, group: string() }),
	object({ mode: GestureMode, elements: array(string()) }),
]);
export type Gesture = InferOutput<typeof Gesture>;

/** The group that stands for every element of a device. */
export const ALL_ELEMENTS = 'all';

/**
 * Which LEDs a layer lands on. Looked up in order: the device itself, by its
 * participant id (`twinkly-…`, a Razer serial), so two Twinklys of the same
 * size take different effects; then its shape (`"6x22"`), which is what
 * carries a selection to another device of that shape; then `otherwise`.
 *
 * Each LED is one **element** with an id of its own — `<device>/<name>`,
 * `twinkly-…/led-3`, `<serial>/Numpad7` — named by the desk's catalogue
 * (`desk-elements.ts`). The selection keeps the cells those names stand
 * for, which is all the engine needs to paint them.
 */
export const Selection = object({
	devices: optional(record(string(), Cover), {}),
	shapes: optional(record(string(), Cover), {}),
	/** For a device and a shape not listed: the whole device, or nothing of it. */
	otherwise: boolean(),
	/**
	 * How each device's entry was made, in order, keyed like `devices`. The
	 * studio keeps it beside the cells, which the engine reads; a device with
	 * cells and no gestures — picked before they were kept — gets them the
	 * next time it is picked, its cells turned into element names.
	 */
	gestures: optional(record(string(), array(Gesture)), {}),
});
export type Selection = InferOutput<typeof Selection>;

export const Effect = object({
	ambience: Ambience,
	blend: optional(Blend, 'over'),
	/**
	 * One cycle every this many beats of the composition's tempo. The studio
	 * writes the speeds from it; the engine never reads it.
	 */
	beats: optional(nullable(number())),
});
export type Effect = InferOutput<typeof Effect>;

export const Layer = object({
	name: string(),
	visible: boolean(),
	blend: optional(Blend, 'over'),
	opacity: Unit,
	selection: Selection,
	effects: array(Effect),
});
export type Layer = InferOutput<typeof Layer>;

export const Composition = object({
	/**
	 * What the library keeps it under and a group follows it by — stable
	 * across renames, which the studio saves as they are typed. Empty in a
	 * group's own copy, and in one saved before there were ids (the library
	 * gives it one on reading).
	 */
	id: optional(string(), ''),
	name: string(),
	layers: array(Layer),
	/** Beats per minute, when the effects keep time together. */
	tempo: optional(nullable(pipe(number(), minValue(1)))),
});
export type Composition = InferOutput<typeof Composition>;

/** Every LED of every device. */
export const everything = (): Selection => ({
	devices: {},
	shapes: {},
	otherwise: true,
	gestures: {},
});

/** The key a shape is stored under. */
export const shapeOf = (rows: number, columns: number): string =>
	`${rows}x${columns}`;

export const effectOf = (ambience: Ambience): Effect => ({
	ambience,
	blend: 'over',
	beats: null,
});

/** A plain ambience as a composition: one layer, one effect, everywhere. */
export const single = (ambience: Ambience, name = ''): Composition => ({
	id: '',
	name,
	layers: [
		{
			name: 'Ambience',
			visible: true,
			blend: 'over',
			opacity: 1,
			selection: everything(),
			effects: [effectOf(ambience)],
		},
	],
	tempo: null,
});

/** The first effect of the lowest visible layer — see `Composition::lead`. */
export const leadOf = (composition: Composition): Ambience | undefined =>
	composition.layers
		.filter((layer) => layer.visible)
		.flatMap((l) => l.effects)[0]?.ambience;

/** A mask as the cover it stands for: everything, nothing, or its cells. */
export function coverOf(mask: readonly boolean[], columns: number): Cover {
	if (mask.length > 0 && mask.every(Boolean)) return { kind: 'all' };
	if (!mask.some(Boolean)) return { kind: 'none' };
	return {
		kind: 'cells',
		cells: mask.flatMap((on, i) =>
			on ? [[Math.floor(i / columns), i % columns] as [number, number]] : [],
		),
	};
}

/**
 * What a selection covers on a device of this shape, row by row — the
 * device's own entry first, then its shape's. `null` when it covers nothing.
 * The twin of `Selection::mask_for`.
 */
export function maskOf(
	selection: Selection,
	rows: number,
	columns: number,
	device?: string,
): boolean[] | null {
	const count = rows * columns;
	const cover =
		(device === undefined ? undefined : selection.devices?.[device]) ??
		selection.shapes?.[shapeOf(rows, columns)];
	let mask: boolean[];
	if (!cover) {
		if (!selection.otherwise) return null;
		mask = Array(count).fill(true);
	} else if (cover.kind === 'all') {
		mask = Array(count).fill(true);
	} else if (cover.kind === 'none') {
		return null;
	} else {
		mask = Array(count).fill(false);
		for (const [row, column] of cover.cells) {
			if (row >= 0 && row < rows && column >= 0 && column < columns) {
				mask[row * columns + column] = true;
			}
		}
	}
	return mask.includes(true) ? mask : null;
}

type Rgb = [number, number, number];

const parse = (hex: string): Rgb => [
	Number.parseInt(hex.slice(1, 3), 16),
	Number.parseInt(hex.slice(3, 5), 16),
	Number.parseInt(hex.slice(5, 7), 16),
];

const hex = (rgb: Rgb): string =>
	`#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`;

/** The twin of `Blend::apply`. */
export function blend(mode: Blend, beneath: string, above: string): string {
	if (mode === 'over') return above;
	const a = parse(beneath);
	const b = parse(above);
	const each = (f: (x: number, y: number) => number): string =>
		hex([f(a[0], b[0]), f(a[1], b[1]), f(a[2], b[2])]);
	switch (mode) {
		case 'lighter':
			return each(Math.max);
		case 'add':
			return each((x, y) => Math.min(255, x + y));
		case 'multiply':
			return each((x, y) => Math.floor((x * y + 127) / 255));
	}
}

const mix = (from: string, to: string, amount: number): string => {
	const a = parse(from);
	const b = parse(to);
	return hex(
		a.map((c, i) =>
			Math.min(255, Math.max(0, Math.round(c + ((b[i] ?? 0) - c) * amount))),
		) as Rgb,
	);
};

const BLACK = '#000000';

/**
 * The composition over a grid, as `#rrggbb` per pixel, row by row: layers
 * bottom to top, each blended over what is beneath within its selection, at
 * its opacity. `device`, the participant drawn, picks its own selections.
 * The twin of `Composition::compose_for`.
 */
export function composeLayers(
	composition: Composition,
	rows: number,
	columns: number,
	tick: Tick,
	presses: readonly Press[] = [],
	device?: string,
): string[][] {
	// The common case — a plain ambience — drawn without blending a pixel:
	// every group card runs this sixty times a second.
	const [only, ...rest] = composition.layers;
	if (
		only &&
		rest.length === 0 &&
		only.visible &&
		only.opacity >= 1 &&
		only.effects.length === 1 &&
		only.effects[0]?.blend !== 'multiply' &&
		maskOf(only.selection, rows, columns, device)?.every(Boolean)
	) {
		const [effect] = only.effects;
		if (
			effect &&
			(only.blend === 'over' ||
				only.blend === 'lighter' ||
				only.blend === 'add')
		) {
			return composeMatrix(effect.ambience, rows, columns, tick, presses);
		}
	}

	const frame = Array.from({ length: rows }, () => Array(columns).fill(BLACK));
	for (const layer of composition.layers) {
		if (!layer.visible || layer.effects.length === 0 || layer.opacity <= 0) {
			continue;
		}
		const mask = maskOf(layer.selection, rows, columns, device);
		if (!mask) continue;

		let drawn: string[][] = Array.from({ length: rows }, () =>
			Array(columns).fill(BLACK),
		);
		for (const effect of layer.effects) {
			const above = composeMatrix(
				effect.ambience,
				rows,
				columns,
				tick,
				presses,
			);
			drawn = drawn.map((row, r) =>
				row.map((pixel, c) =>
					blend(effect.blend, pixel, above[r]?.[c] ?? BLACK),
				),
			);
		}

		const opacity = Math.min(1, Math.max(0, layer.opacity));
		for (let r = 0; r < rows; r++) {
			for (let c = 0; c < columns; c++) {
				if (!mask[r * columns + c]) continue;
				const beneath = frame[r][c];
				const blended = blend(layer.blend, beneath, drawn[r]?.[c] ?? BLACK);
				frame[r][c] = mix(beneath, blended, opacity);
			}
		}
	}
	return frame;
}

/** Whether anything visible in it answers presses. */
export const reacts = (composition: Composition): boolean =>
	composition.layers.some(
		(layer) =>
			layer.visible &&
			layer.effects.some((effect) => !!effect.ambience.reaction),
	);
