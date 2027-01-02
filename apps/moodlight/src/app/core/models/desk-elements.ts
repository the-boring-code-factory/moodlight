import { AVERAGED, type Drawing } from './desk-drawing';

/**
 * The desk's catalogue of **elements**: everything that can take a colour of
 * its own — a key, a LED of a string, a zone of a mouse, a bulb.
 *
 * An element's id is `<device>/<element>`: the participant (`twinkly-…`, a
 * Razer serial) and the name its drawing gives it (`desk-drawing.ts`). The
 * name says what the element is rather than where it sits — `Numpad7` on a
 * Razer keyboard, `numpad` on an Alienware — so a selection can find the same
 * keys on another model; two devices of one model differ by their id.
 *
 * Each element stands for one cell of its device's matrix, which is what a
 * selection keeps and the engine paints. A zone the engine only averages (an
 * Alienware's hood) has no cell, so it is no element.
 */
export type Element = {
	/** `<device>/<element>` — unique on the desk. */
	id: string;
	device: string;
	element: string;
	/** What a person calls it, when it has a name: `Num 7`, `Logo`. */
	label?: string;
	groups: readonly string[];
	row: number;
	column: number;
};

/** A device on the desk, as the catalogue needs it. */
export type Lit = { device: { id: string }; drawing: Drawing };

export const elementId = (device: string, element: string): string =>
	`${device}/${element}`;

/**
 * Every element of these devices, in drawing order. Two drawn LEDs lighting
 * one cell — a headset's two cups — are one element.
 */
export function elementsOf(devices: readonly Lit[]): Element[] {
	const elements: Element[] = [];
	for (const { device, drawing } of devices) {
		const seen = new Set<string>();
		for (const led of drawing.leds) {
			if (led.column === AVERAGED || seen.has(led.element)) continue;
			seen.add(led.element);
			elements.push({
				id: elementId(device.id, led.element),
				device: device.id,
				element: led.element,
				label: led.label,
				groups: led.groups ?? [],
				row: led.row,
				column: led.column,
			});
		}
	}
	return elements;
}

/** The elements of a group, on whichever devices have it: `numpad`, `even`. */
export const inGroup = (
	elements: readonly Element[],
	group: string,
): Element[] => elements.filter((each) => each.groups.includes(group));

/** Every group these elements name, sorted, for a list to pick from. */
export const groupsOf = (elements: readonly Element[]): string[] =>
	[...new Set(elements.flatMap((each) => each.groups))].sort();

/** What a group is called for a person: `row-3` is "Row 3". */
const GROUP_NAMES: Readonly<Record<string, string>> = {
	even: 'Even LEDs',
	odd: 'Odd LEDs',
	wasd: 'WASD',
};

export const groupName = (group: string): string =>
	GROUP_NAMES[group] ??
	group.charAt(0).toUpperCase() + group.slice(1).replaceAll('-', ' ');

/**
 * Groups in the order a menu offers them: rows top to bottom, then the rest
 * by name.
 */
export function byGroupOrder(a: string, b: string): number {
	const row = (group: string) => /^row-(\d+)$/.exec(group)?.[1];
	const [ra, rb] = [row(a), row(b)];
	if (ra && rb) return Number(ra) - Number(rb);
	if (ra) return -1;
	if (rb) return 1;
	return a.localeCompare(b);
}
