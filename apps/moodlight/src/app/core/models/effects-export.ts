import {
	type Composition,
	EFFECTS_FORMAT,
	EFFECTS_SCHEMA_URL,
	EFFECTS_VERSION,
	type EffectsFile,
	type FileDevice,
	type Selection,
} from '@moodlight/backend-api';
import { gesturesFromCells } from './desk-gestures';
import type { Placed } from './desk-layout';
import { cellsOf, type DeskCell } from './desk-select';

/**
 * A selection with gestures on every device it names by cells: those picked
 * before gestures were kept get theirs now, from the catalogue — the groups
 * they hold whole, then the rest by name. A device not on the desk keeps
 * only its cells: there is no catalogue to name them with.
 */
function withGestures(
	selection: Selection,
	cells: readonly DeskCell[],
): Selection {
	const onDesk = new Set(cells.map((cell) => cell.device));
	const missing = Object.keys(selection.devices ?? {}).filter(
		(device) => !selection.gestures?.[device] && onDesk.has(device),
	);
	if (!missing.length) return selection;
	return {
		...selection,
		gestures: {
			...selection.gestures,
			...Object.fromEntries(
				missing.map((device) => [
					device,
					gesturesFromCells(selection, cells, device),
				]),
			),
		},
	};
}

/**
 * The file an export writes (STU-36, STU-38): the effects, their selections
 * given gestures, and the devices those selections name, described from the
 * desk so another machine knows what each was.
 */
export function effectsFileOf(
	compositions: readonly Composition[],
	placed: readonly Placed[],
): EffectsFile {
	const cells = cellsOf(placed);
	const effects = compositions.map((composition) => ({
		...composition,
		layers: composition.layers.map((layer) => ({
			...layer,
			selection: withGestures(layer.selection, cells),
		})),
	}));
	const named = new Set(
		effects.flatMap(({ layers }) =>
			layers.flatMap(({ selection }) => [
				...Object.keys(selection.devices ?? {}),
				...Object.keys(selection.gestures ?? {}),
			]),
		),
	);
	const devices: Record<string, FileDevice> = {};
	for (const { device, drawing } of placed) {
		if (!named.has(device.id)) continue;
		devices[device.id] = {
			kind: device.kind,
			name: device.name,
			rows: drawing.rows,
			columns: drawing.columns,
		};
	}
	return {
		$schema: EFFECTS_SCHEMA_URL,
		format: EFFECTS_FORMAT,
		version: EFFECTS_VERSION,
		devices,
		effects,
	};
}
