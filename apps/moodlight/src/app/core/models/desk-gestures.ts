import {
	ALL_ELEMENTS,
	type Gesture,
	type GestureMode,
	maskOf,
	type Selection,
} from '@moodlight/backend-api';
import type { DeskCell } from './desk-select';

/**
 * A selection's **gestures** (STU-35): how it was made on each device, in
 * order — a group picked from a device's menu, or the elements a click, a
 * rectangle, an ellipse or a lasso caught, by name. The cells the engine
 * paints are worked out from them, and they are what carries a selection to
 * another device of the same kind: `wasd` finds the keys of any keyboard,
 * `even` the even LEDs of a string of any length.
 */

/** The element names of some cells, once each, in drawing order. */
const namesOf = (cells: readonly DeskCell[]): string[] => [
	...new Set(cells.map((cell) => cell.element)),
];

/** One gesture: a group when the pick was one, else what it caught by name. */
function gestureOf(
	mode: GestureMode,
	taken: readonly DeskCell[],
	group: string | undefined,
): Gesture {
	return group === undefined
		? { mode, elements: namesOf(taken) }
		: { mode, group };
}

/**
 * The gestures a device's selection stands for when it has none of its
 * own — picked before they were kept, or through its shape: everything,
 * nothing, or its cells as element names.
 */
export function gesturesFromCells(
	selection: Selection | undefined,
	cells: readonly DeskCell[],
	device: string,
): Gesture[] {
	const own = cells.filter((cell) => cell.device === device);
	const first = own[0];
	if (!selection || !first) return [];
	const mask = maskOf(selection, first.rows, first.columns, device);
	if (!mask) return [];
	if (mask.every(Boolean)) return [{ mode: 'replace', group: ALL_ELEMENTS }];
	return [
		{
			mode: 'replace',
			elements: namesOf(
				own.filter((cell) => mask[cell.row * cell.columns + cell.column]),
			),
		},
	];
}

/**
 * Each changed device's gestures after a pick: a replacing pick starts its
 * list again — empty on a device it did not reach — and the others add to
 * it.
 */
export function gesturesAfter(
	selection: Selection | undefined,
	cells: readonly DeskCell[],
	changed: readonly string[],
	taken: readonly DeskCell[],
	mode: GestureMode,
	group?: string,
): Map<string, Gesture[]> {
	const after = new Map<string, Gesture[]>();
	for (const device of changed) {
		const caught = taken.filter((cell) => cell.device === device);
		const gesture = gestureOf(mode, caught, group);
		if (mode === 'replace') {
			after.set(device, caught.length ? [gesture] : []);
			continue;
		}
		const before =
			selection?.gestures?.[device] ??
			gesturesFromCells(selection, cells, device);
		after.set(device, caught.length ? [...before, gesture] : before);
	}
	return after;
}

/**
 * Gestures played on one device's cells: the mask they select, and what
 * they name that the device does not have — a `numpad` on a compact
 * keyboard, a `KeyF13` — to be said rather than dropped.
 */
export function replay(
	gestures: readonly Gesture[],
	cells: readonly DeskCell[],
): { mask: boolean[]; missing: string[] } {
	const first = cells[0];
	const mask = Array<boolean>(first ? first.rows * first.columns : 0).fill(
		false,
	);
	const missing: string[] = [];
	for (const gesture of gestures) {
		let targets: DeskCell[];
		if ('group' in gesture) {
			targets =
				gesture.group === ALL_ELEMENTS
					? [...cells]
					: cells.filter((cell) => cell.groups.includes(gesture.group));
			if (!targets.length) missing.push(gesture.group);
		} else {
			const names = new Set(gesture.elements);
			targets = cells.filter((cell) => names.has(cell.element));
			const found = new Set(targets.map((cell) => cell.element));
			missing.push(...gesture.elements.filter((name) => !found.has(name)));
		}
		if (gesture.mode === 'replace') mask.fill(false);
		for (const cell of targets) {
			mask[cell.row * cell.columns + cell.column] = gesture.mode !== 'subtract';
		}
	}
	return { mask, missing: [...new Set(missing)] };
}
