import type { Device } from '@moodlight/backend-api';
import { array, parse, picklist, safeParse } from 'valibot';

export type DeviceKind = Device['kind'];

/** Every kind, in the order the filter shows them. */
export const DEVICE_KINDS = [
	'mouse',
	'keyboard',
	'mousemat',
	'headset',
	'accessory',
	'streaming',
	'strip',
	'bulb',
	'laptop',
	'unknown',
] as const satisfies readonly DeviceKind[];

/** How each kind is named to the reader — plural, since a chip hides them all. */
export const KIND_LABELS: Record<DeviceKind, string> = {
	mouse: 'Mice',
	keyboard: 'Keyboards',
	mousemat: 'Mouse mats',
	headset: 'Headsets',
	accessory: 'Accessories',
	streaming: 'Cameras',
	strip: 'Light strings',
	bulb: 'Bulbs',
	laptop: 'Laptops',
	unknown: 'Other devices',
};

/**
 * The kinds hidden from "Waiting for a group".
 *
 * Display only — unlike a source, hiding a kind stops nothing: the devices are
 * still found and still drive their groups. Stored as what is *hidden* rather
 * than what is shown, so a kind that appears for the first time — a new
 * protocol, a new device — shows up instead of arriving filtered out.
 */
export const HiddenKinds = array(picklist(DEVICE_KINDS));

const STORAGE_KEY = 'moodlight.hidden-kinds';

/**
 * Read the saved choice. Parsed, not cast (root AGENTS.md §6); anything
 * unreadable means nothing is hidden — a filter that silently hides devices
 * after an upgrade is the failure worth avoiding.
 */
export function readHiddenKinds(
	storage: Storage | undefined,
): readonly DeviceKind[] {
	const saved = storage?.getItem(STORAGE_KEY);
	if (!saved) return [];
	try {
		const parsed = safeParse(HiddenKinds, JSON.parse(saved));
		return parsed.success ? parsed.output : [];
	} catch {
		return [];
	}
}

/** Save it. Failure is ignored, like every preference here. */
export function writeHiddenKinds(
	storage: Storage | undefined,
	hidden: readonly DeviceKind[],
): void {
	try {
		storage?.setItem(STORAGE_KEY, JSON.stringify(parse(HiddenKinds, hidden)));
	} catch {
		// Private browsing, a full quota — the choice lasts the session.
	}
}
