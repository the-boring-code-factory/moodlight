import {
	type Composition,
	coverOf,
	type Cover,
	type EffectsFile,
	type FileDevice,
	type Gesture,
	type Selection,
} from '@moodlight/backend-api';
import { replay } from './desk-gestures';
import type { Placed } from './desk-layout';
import { cellsOf, type DeskCell } from './desk-select';

/**
 * Importing a file of effects (STU-36): which of its effects to keep, and
 * which of the user's devices takes the place of each device they name. The
 * selections are then replayed there from their gestures, and what does not
 * carry is said.
 */

/** A device a file's effects name, and the user's devices that can take it. */
export type Cited = {
	id: string;
	/** As the file describes it; absent when it was not on the desk then. */
	described?: FileDevice;
	/** The user's devices of its kind, in desk order. */
	candidates: readonly Placed[];
};

/** What the dialog decides: the effects kept, and each cited device's places. */
export type ImportChoice = {
	effects: readonly boolean[];
	targets: Readonly<Record<string, readonly string[]>>;
};

const namedBy = (selection: Selection): string[] => [
	...Object.keys(selection.devices ?? {}),
	...Object.keys(selection.gestures ?? {}),
];

/** The devices these effects name, in the order they first appear. */
export function citedIn(
	file: EffectsFile,
	kept: readonly boolean[] = file.effects.map(() => true),
	placed: readonly Placed[] = [],
): Cited[] {
	const ids = new Set(
		file.effects
			.filter((_, index) => kept[index])
			.flatMap(({ layers }) =>
				layers.flatMap(({ selection }) => namedBy(selection)),
			),
	);
	return [...ids].map((id) => {
		const described = file.devices[id];
		return {
			id,
			described,
			candidates: described
				? placed.filter(({ device }) => device.kind === described.kind)
				: [],
		};
	});
}

/**
 * The device chosen in advance for one that is cited: the same one, when it
 * is on this desk; else one of the same model; else one of the same kind and
 * size; else none — to be chosen, or left out.
 */
export function preselect(cited: Cited, placed: readonly Placed[]): string[] {
	if (placed.some(({ device }) => device.id === cited.id)) return [cited.id];
	const { described, candidates } = cited;
	if (!described) return [];
	const sameModel = candidates.find(
		({ device }) => device.name === described.name,
	);
	if (sameModel) return [sameModel.device.id];
	const sameSize = candidates.find(
		({ drawing }) =>
			drawing.rows === described.rows && drawing.columns === described.columns,
	);
	return sameSize ? [sameSize.device.id] : [];
}

/** The choice the dialog opens with: every effect, each device preselected. */
export function firstChoice(
	file: EffectsFile,
	placed: readonly Placed[],
): ImportChoice {
	return {
		effects: file.effects.map(() => true),
		targets: Object.fromEntries(
			citedIn(file, undefined, placed).map((cited) => [
				cited.id,
				preselect(cited, placed),
			]),
		),
	};
}

/** One device's selection, played on another of the user's. */
function landOn(
	cover: Cover | undefined,
	gestures: readonly Gesture[] | undefined,
	described: FileDevice | undefined,
	target: readonly DeskCell[],
): { cover: Cover; missing: string[] } | { refused: string } {
	const first = target[0];
	if (!first) return { refused: 'it has nothing to light' };
	if (gestures) {
		const { mask, missing } = replay(gestures, target);
		return { cover: coverOf(mask, first.columns), missing };
	}
	// Cells alone — a device that was not on the desk at export: they carry
	// only to a device of the same size, or when they are all or nothing.
	if (!cover) return { refused: 'nothing was selected on it' };
	if (cover.kind !== 'cells') return { cover, missing: [] };
	if (described?.rows === first.rows && described.columns === first.columns) {
		return { cover, missing: [] };
	}
	return { refused: 'its keys were not named, and the sizes differ' };
}

/**
 * The effects to add, their selections moved onto the user's devices, and
 * what did not carry — one sentence each, for the dialog to show before
 * and the status to say after.
 */
export function transpose(
	file: EffectsFile,
	choice: ImportChoice,
	placed: readonly Placed[],
): { compositions: Composition[]; warnings: string[] } {
	const cells = cellsOf(placed);
	const nameOf = new Map(placed.map(({ device }) => [device.id, device.name]));
	const warnings = new Set<string>();
	const compositions = file.effects
		.filter((_, index) => choice.effects[index])
		.map((effect) => ({
			...effect,
			layers: effect.layers.map((layer) => {
				const { selection } = layer;
				const devices: Record<string, Cover> = {};
				const gestures: Record<string, Gesture[]> = {};
				for (const cited of new Set(namedBy(selection))) {
					const described = file.devices[cited];
					const targets = choice.targets[cited] ?? [];
					if (!targets.length) {
						const what = described?.name ?? cited;
						warnings.add(`${what}: not applied.`);
						continue;
					}
					for (const target of targets) {
						const own = cells.filter((cell) => cell.device === target);
						const landed = landOn(
							selection.devices?.[cited],
							selection.gestures?.[cited],
							described,
							own,
						);
						const where = nameOf.get(target) ?? target;
						if ('refused' in landed) {
							warnings.add(`${effect.name} on ${where}: ${landed.refused}.`);
							continue;
						}
						devices[target] = landed.cover;
						const kept = selection.gestures?.[cited];
						if (kept) gestures[target] = [...kept];
						if (landed.missing.length) {
							warnings.add(
								`${effect.name} on ${where}: ${landed.missing.join(', ')} not there.`,
							);
						}
					}
				}
				return { ...layer, selection: { ...selection, devices, gestures } };
			}),
		}));
	return { compositions, warnings: [...warnings] };
}
