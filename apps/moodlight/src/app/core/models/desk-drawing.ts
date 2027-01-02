import type { Device } from '@moodlight/backend-api';
import { ANSI_FULL_SIZE, isGap } from './keyboard-layout';
import { keyName, keyPosition } from './key-matrix';

/**
 * How a device is drawn on the studio's desk: its body and its lights, in
 * **its own millimetres**, origin at the top-left corner.
 *
 * ⚠️ Written here, not read from the device: no Razer device reports where
 * its LEDs physically are, only how many rows and columns its matrix has. So
 * each drawing is a per-kind (one day per-model) table, and `row` / `column`
 * say which cell of the device's matrix lights each drawn LED — the cell the
 * engine paints.
 */
export type DeskLed = {
	row: number;
	column: number;
	/** Top-left corner and size, in millimetres. */
	x: number;
	y: number;
	width: number;
	height: number;
	/** A dot rather than a rectangle. */
	round?: boolean;
	/** A ring: only the edge lights, as an underglow does. */
	ring?: boolean;
	/** The key or zone it is, when it has a name. */
	label?: string;
	/**
	 * Its element name, unique on the device and the same from one model to
	 * the next where the hardware is the same — `Numpad7`, `led-3`,
	 * `right-side-2`. `<device>/<element>` is its id (`desk-elements.ts`).
	 */
	element: string;
	/** The groups it belongs to — `numpad`, `row-3`, `even` — for picking by name. */
	groups?: readonly string[];
};

export type Drawing = {
	width: number;
	height: number;
	/** The body, as an SVG path in the same millimetres. */
	outline: string;
	/** The size of the matrix the engine paints on this device. */
	rows: number;
	columns: number;
	leds: readonly DeskLed[];
	/** Drawn beneath the others: a mat is under the keyboard. */
	beneath?: boolean;
};

/** A rounded rectangle as a path. */
export function roundedRect(
	x: number,
	y: number,
	width: number,
	height: number,
	radius: number,
): string {
	const r = Math.min(radius, width / 2, height / 2);
	return [
		`M${x + r},${y}`,
		`H${x + width - r}`,
		`A${r},${r} 0 0 1 ${x + width},${y + r}`,
		`V${y + height - r}`,
		`A${r},${r} 0 0 1 ${x + width - r},${y + height}`,
		`H${x + r}`,
		`A${r},${r} 0 0 1 ${x},${y + height - r}`,
		`V${y + r}`,
		`A${r},${r} 0 0 1 ${x + r},${y}`,
		'Z',
	].join(' ');
}

/** A key pitch: 19.05 mm, the standard distance between two keys. */
const UNIT = 19.05;
/** The gap between two caps within one pitch. */
const CAP_GAP = 2.4;
const KEYBOARD_MARGIN = 14;
/** The function row stands half a key above the others. */
const FUNCTION_ROW_GAP = 0.5;

/** The groups a key belongs to, by its code and its matrix row. */
function keyGroups(code: string, row: number): string[] {
	const groups = [`row-${row + 1}`];
	if (code.startsWith('Numpad') || code === 'NumLock') groups.push('numpad');
	else if (code.startsWith('Arrow')) groups.push('arrows');
	else if (code.startsWith('Key')) groups.push('letters');
	else if (code.startsWith('Digit')) groups.push('digits');
	else if (/^F\d+$/.test(code)) groups.push('function-keys');
	if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(code)) groups.push('wasd');
	return groups;
}

/**
 * A full-size keyboard, from its key layout: each cap where it sits, lit by
 * the cell its key has in the 6×22 matrix (`key-matrix.ts`).
 */
function keyboard(): Drawing {
	const leds: DeskLed[] = [];
	let widest = 0;
	ANSI_FULL_SIZE.forEach((row, index) => {
		let along = 0;
		const down = index + (index > 0 ? FUNCTION_ROW_GAP : 0);
		for (const cell of row) {
			if (isGap(cell)) {
				along += cell.gap;
				continue;
			}
			const width = cell.width ?? 1;
			const place = keyPosition(cell.code);
			if (place) {
				leds.push({
					row: place[0],
					column: place[1],
					x: KEYBOARD_MARGIN + along * UNIT + CAP_GAP / 2,
					y: KEYBOARD_MARGIN + down * UNIT + CAP_GAP / 2,
					width: width * UNIT - CAP_GAP,
					height: UNIT - CAP_GAP,
					label: keyName(cell.code),
					element: cell.code,
					groups: keyGroups(cell.code, place[0]),
				});
			}
			along += width;
		}
		widest = Math.max(widest, along);
	});
	const rowCount = ANSI_FULL_SIZE.length + FUNCTION_ROW_GAP;
	const width = widest * UNIT + KEYBOARD_MARGIN * 2;
	const height = rowCount * UNIT + KEYBOARD_MARGIN * 2;
	return {
		width,
		height,
		outline: roundedRect(0, 0, width, height, 10),
		rows: 6,
		columns: 22,
		leds,
	};
}

/**
 * A gaming keypad — a Tartarus or an Orbweaver: four rows of keys for the
 * left hand on a 4×6 matrix, the thumb's keys in the last column, and a palm
 * rest.
 */
function keypad(): Drawing {
	const pitch = 18;
	const cap = 15.5;
	const leds: DeskLed[] = [];
	for (let row = 0; row < 4; row++) {
		for (let column = 0; column < 5; column++) {
			leds.push({
				row,
				column,
				element: `key-${row * 5 + column + 1}`,
				groups: [`row-${row + 1}`],
				x: 14 + column * pitch,
				y: 14 + row * pitch + (column === 2 ? -4 : 0),
				width: cap,
				height: cap,
			});
		}
	}
	// The thumb's keys, down the right side.
	for (let row = 0; row < 4; row++) {
		leds.push({
			row,
			column: 5,
			element: `thumb-${row + 1}`,
			groups: ['thumb'],
			x: 122,
			y: 70 + row * 14,
			width: 14,
			height: 11,
			round: true,
		});
	}
	return {
		width: 150,
		height: 200,
		outline:
			'M10,0 H118 C130,0 140,8 140,22 L150,150 C150,180 126,200 96,200 H40 C14,200 0,180 0,150 V10 C0,4 4,0 10,0 Z',
		rows: 4,
		columns: 6,
		leds,
	};
}

/** Keyboards with no letters: the daemon calls a keypad a keyboard. */
const KEYPAD = /tartarus|orbweaver|nostromo/i;

/**
 * A mouse seen from above, lit as most Razer mice with fourteen LEDs are: the
 * wheel, the logo, and a strip down each side. Which cell lights which spot
 * is the daemon's and is not reported, so the order here is a guess.
 */
function mouse(): Drawing {
	const width = 68;
	const height = 124;
	const leds: DeskLed[] = [
		{
			row: 0,
			column: 0,
			x: 30,
			y: 16,
			width: 8,
			height: 18,
			label: 'Wheel',
			element: 'wheel',
		},
		{
			row: 0,
			column: 1,
			x: 24,
			y: 78,
			width: 20,
			height: 20,
			round: true,
			label: 'Logo',
			element: 'logo',
		},
	];
	for (let index = 0; index < 6; index++) {
		const y = 34 + index * 12;
		leds.push({
			row: 0,
			column: 2 + index,
			x: 3,
			y,
			width: 5,
			height: 9,
			element: `left-side-${index + 1}`,
			groups: ['left-side'],
		});
		leds.push({
			row: 0,
			column: 8 + index,
			x: 60,
			y,
			width: 5,
			height: 9,
			element: `right-side-${index + 1}`,
			groups: ['right-side'],
		});
	}
	return {
		width,
		height,
		outline:
			'M34,0 C58,0 68,22 68,52 L68,88 C68,112 54,124 34,124 C14,124 0,112 0,88 L0,52 C0,22 10,0 34,0 Z',
		rows: 1,
		columns: 14,
		leds,
	};
}

/** An extended mat, under the keyboard and the mouse, lit round its edge. */
function mousemat(): Drawing {
	const width = 920;
	const height = 294;
	return {
		width,
		height,
		outline: roundedRect(0, 0, width, height, 12),
		rows: 1,
		columns: 1,
		leds: [
			{
				row: 0,
				column: 0,
				x: 0,
				y: 0,
				width,
				height,
				ring: true,
				element: 'edge',
			},
		],
		beneath: true,
	};
}

/** Lights in a row before the garland turns back. */
const GARLAND_ROW = 50;
const GARLAND_PITCH = 18;

/**
 * A light string, as a garland: its LEDs in rows of fifty, the way it is
 * strung across a wall. Until the layout mapped in the Twinkly app is read
 * (STU-15), this is where every LED stands.
 */
function strip(lights: number): Drawing {
	const count = Math.max(1, Math.round(lights));
	const rows = Math.ceil(count / GARLAND_ROW);
	const perRow = Math.min(count, GARLAND_ROW);
	const width = perRow * GARLAND_PITCH + 12;
	const height = rows * GARLAND_PITCH + 12;
	const leds: DeskLed[] = [];
	for (let index = 0; index < count; index++) {
		const line = Math.floor(index / GARLAND_ROW);
		const step = index % GARLAND_ROW;
		// Back and forth, as a string is hung.
		const along = line % 2 === 0 ? step : GARLAND_ROW - 1 - step;
		leds.push({
			row: 0,
			column: index,
			// Counted from one, as the lights on a string are.
			element: `led-${index + 1}`,
			groups: [(index + 1) % 2 === 0 ? 'even' : 'odd'],
			x: 6 + along * GARLAND_PITCH + 4,
			y: 6 + line * GARLAND_PITCH + 4,
			width: 10,
			height: 10,
			round: true,
		});
	}
	const path: string[] = [];
	for (let line = 0; line < rows; line++) {
		const y = 6 + line * GARLAND_PITCH + 9;
		path.push(`M6,${y} H${width - 6}`);
	}
	return {
		width,
		height,
		outline: path.join(' '),
		rows: 1,
		columns: count,
		leds,
	};
}

/** A bulb seen from above: one light. */
function bulb(): Drawing {
	return {
		width: 62,
		height: 62,
		outline: 'M31,0 A31,31 0 1 1 30.99,0 Z',
		rows: 1,
		columns: 1,
		leds: [
			{
				row: 0,
				column: 0,
				x: 9,
				y: 9,
				width: 44,
				height: 44,
				round: true,
				element: 'bulb',
			},
		],
	};
}

/**
 * Where each zone of an Alienware 18 sits, open on the desk: the screen
 * behind, the keyboard's three zones and the numpad on the deck, a light on
 * each side. The column is the one `alienware::model` paints it from; the
 * zones without one take the frame's average, as the engine does.
 */
const ALIENWARE_18_ZONES: Readonly<
	Record<
		string,
		Omit<DeskLed, 'row' | 'column' | 'element'> & { column?: number }
	>
> = {
	hood: { x: 136, y: 18, width: 160, height: 8 },
	'alien-logo': { x: 204, y: 62, width: 24, height: 24, round: true },
	'power-button': { x: 400, y: 68, width: 12, height: 12, round: true },
	'wifi-led': { x: 20, y: 72, width: 6, height: 6, round: true },
	'led-left': { column: 0, x: 0, y: 126, width: 6, height: 70 },
	'keyboard-left': { column: 1, x: 30, y: 100, width: 110, height: 100 },
	'keyboard-centre': { column: 2, x: 144, y: 100, width: 110, height: 100 },
	'keyboard-right': { column: 3, x: 258, y: 100, width: 80, height: 100 },
	numpad: { column: 4, x: 344, y: 100, width: 58, height: 100 },
	'led-right': { column: 5, x: 426, y: 126, width: 6, height: 70 },
};

/** The column the engine averages the frame into, for an unplaced zone. */
export const AVERAGED = -1;

/** An Alienware machine, open: screen behind, deck in front. */
function laptop(): Drawing {
	const width = 432;
	const lid = 44;
	const height = lid + 321;
	const leds: DeskLed[] = Object.entries(ALIENWARE_18_ZONES).map(
		([label, { column, ...shape }]) => ({
			row: 0,
			column: column ?? AVERAGED,
			...shape,
			label,
			element: label,
			groups: label.startsWith('keyboard-')
				? ['keyboard']
				: label === 'numpad'
					? ['keyboard', 'numpad']
					: undefined,
		}),
	);
	return {
		width,
		height,
		outline: [
			// The screen, tilted back: seen from above, a band against the hinge.
			roundedRect(10, 0, width - 20, lid, 6),
			// The deck, from the hinge forward.
			roundedRect(0, lid, width, height - lid, 14),
		].join(' '),
		rows: 1,
		columns: 6,
		leds,
	};
}

/** A headset lying flat: one colour on both cups, as the daemon drives it. */
function headset(): Drawing {
	return {
		width: 190,
		height: 200,
		outline:
			'M20,120 C20,40 60,8 95,8 C130,8 170,40 170,120 L156,120 C156,52 128,24 95,24 C62,24 34,52 34,120 Z',
		rows: 1,
		columns: 1,
		leds: [
			{
				row: 0,
				column: 0,
				x: 4,
				y: 110,
				width: 50,
				height: 86,
				round: true,
				element: 'cups',
			},
			{
				row: 0,
				column: 0,
				x: 136,
				y: 110,
				width: 50,
				height: 86,
				round: true,
				element: 'cups',
			},
		],
	};
}

/** Anything else: a small box with one light. */
function box(): Drawing {
	return {
		width: 110,
		height: 110,
		outline: roundedRect(0, 0, 110, 110, 18),
		rows: 1,
		columns: 1,
		leds: [
			{
				row: 0,
				column: 0,
				x: 10,
				y: 10,
				width: 90,
				height: 90,
				ring: true,
				element: 'light',
			},
		],
	};
}

/** Twinklys are sold from 100 lights up: what one that did not say is drawn as. */
const LIGHTS_UNKNOWN = 100;

/** How a device is drawn, by kind. `undefined` for one with no light at all. */
export function drawingOf(device: Device): Drawing | undefined {
	switch (device.kind) {
		case 'keyboard':
			return KEYPAD.test(device.name) ? keypad() : keyboard();
		case 'mouse':
			return mouse();
		case 'mousemat':
			return mousemat();
		case 'strip':
			return strip(device.lights ?? LIGHTS_UNKNOWN);
		case 'bulb':
			return bulb();
		case 'laptop':
			return laptop();
		case 'headset':
			return headset();
		case 'streaming':
			// The Kiyo has no light of its own (#169).
			return undefined;
		default:
			return box();
	}
}
