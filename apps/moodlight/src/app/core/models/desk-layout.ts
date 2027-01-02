import type { Device, Placement } from '@moodlight/backend-api';
import type { Drawing } from './desk-drawing';

/** A device on the desk: what it is, how it is drawn, where it stands. */
export type Placed = {
	device: Device;
	drawing: Drawing;
	placement: Placement;
};

/** The room left between two devices placed side by side. */
const SPACE = 60;

/**
 * Where every device stands: its saved place when it has one, else one chosen
 * by kind, the way a desk is usually laid out —
 *
 * - the keyboard in the middle, the mouse to its right;
 * - a mat under both;
 * - light strings above, one over the other;
 * - bulbs on either side, alternately;
 * - the computer to the left;
 * - anything else in a row in front.
 *
 * Centres, in millimetres, the keyboard's at the origin. Pure: the same
 * devices always land in the same places, so nothing needs saving until the
 * user moves one.
 */
export function arrange(
	devices: readonly { device: Device; drawing: Drawing }[],
	saved: readonly Placement[],
): Placed[] {
	const kept = new Map(
		saved.map((placement) => [placement.participant, placement]),
	);
	const of = (kind: Device['kind']) =>
		devices.filter(({ device }) => device.kind === kind);

	// A keypad is a keyboard to the daemon; on a desk it goes on the left.
	const isPad = ({ drawing }: { drawing: Drawing }) => drawing.columns <= 6;
	const keyboards = of('keyboard').filter((each) => !isPad(each));
	const pads = of('keyboard').filter(isPad);
	const mice = of('mouse');
	const keyboardWidth = keyboards[0]?.drawing.width ?? 0;
	const keyboardHeight = keyboards[0]?.drawing.height ?? 0;
	const placed = new Map<string, { x: number; y: number }>();
	const put = (id: string, x: number, y: number) => placed.set(id, { x, y });

	// The keyboards side by side, centred on the origin.
	const row =
		keyboards.length * keyboardWidth +
		Math.max(0, keyboards.length - 1) * SPACE;
	const left = -row / 2;
	keyboards.forEach(({ device }, index) => {
		put(
			device.id,
			left + keyboardWidth / 2 + index * (keyboardWidth + SPACE),
			0,
		);
	});
	let right = row / 2;

	// The mice to the right of the last keyboard.
	for (const { device, drawing } of mice) {
		const x = right + SPACE * 1.5 + drawing.width / 2;
		put(device.id, x, 0);
		right = x + drawing.width / 2;
	}

	// A mat under the keyboard and the mouse, centred between their ends.
	for (const { device } of of('mousemat')) {
		put(device.id, (left + right) / 2, 8);
	}

	const top = -(keyboardHeight / 2) - 2 * SPACE;
	let above = top;
	for (const { device, drawing } of of('strip')) {
		put(device.id, 0, above - drawing.height / 2);
		above -= drawing.height + SPACE;
	}

	// Keypads to the left of the keyboards, for the left hand.
	let leftmost = left;
	for (const { device, drawing } of pads) {
		const x = leftmost - SPACE - drawing.width / 2;
		put(device.id, x, 0);
		leftmost = x - drawing.width / 2;
	}

	for (const { device, drawing } of of('laptop')) {
		const x = leftmost - 2 * SPACE - drawing.width / 2;
		put(device.id, x, 0);
		leftmost = x - drawing.width / 2;
	}

	const rest = devices.filter(
		({ device }) => !placed.has(device.id) && device.kind !== 'bulb',
	);
	let front = left;
	for (const { device, drawing } of rest) {
		put(
			device.id,
			front + drawing.width / 2,
			keyboardHeight / 2 + 2.5 * SPACE + drawing.height / 2,
		);
		front += drawing.width + SPACE;
	}

	// The bulbs last, either side of everything else.
	const sized = new Map(
		devices.map(({ device, drawing }) => [device.id, drawing]),
	);
	let low = 0;
	let high = 0;
	for (const [id, { x }] of placed) {
		const half = (sized.get(id)?.width ?? 0) / 2;
		low = Math.min(low, x - half);
		high = Math.max(high, x + half);
	}
	of('bulb').forEach(({ device, drawing }, index) => {
		const side = index % 2 === 0 ? -1 : 1;
		const rank = Math.floor(index / 2);
		const edge = side < 0 ? low : high;
		put(
			device.id,
			edge + side * (SPACE + drawing.width / 2),
			top + rank * (drawing.height + SPACE),
		);
	});

	return devices.map(({ device, drawing }) => {
		const chosen = placed.get(device.id) ?? { x: 0, y: 0 };
		return {
			device,
			drawing,
			placement: kept.get(device.id) ?? {
				participant: device.id,
				x: chosen.x,
				y: chosen.y,
				rotation: 0,
			},
		};
	});
}

/** The rectangle every device covers, turned or not, with a margin. */
export function bounds(
	placed: readonly Placed[],
	margin = 40,
): { x: number; y: number; width: number; height: number } {
	if (placed.length === 0)
		return { x: -500, y: -300, width: 1000, height: 600 };
	let minX = Number.POSITIVE_INFINITY;
	let minY = Number.POSITIVE_INFINITY;
	let maxX = Number.NEGATIVE_INFINITY;
	let maxY = Number.NEGATIVE_INFINITY;
	for (const { drawing, placement } of placed) {
		const turn = (placement.rotation * Math.PI) / 180;
		const cos = Math.abs(Math.cos(turn));
		const sin = Math.abs(Math.sin(turn));
		const halfWidth = (drawing.width * cos + drawing.height * sin) / 2;
		const halfHeight = (drawing.width * sin + drawing.height * cos) / 2;
		minX = Math.min(minX, placement.x - halfWidth);
		maxX = Math.max(maxX, placement.x + halfWidth);
		minY = Math.min(minY, placement.y - halfHeight);
		maxY = Math.max(maxY, placement.y + halfHeight);
	}
	return {
		x: minX - margin,
		y: minY - margin,
		width: maxX - minX + 2 * margin,
		height: maxY - minY + 2 * margin,
	};
}
