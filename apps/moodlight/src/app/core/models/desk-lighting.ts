import { at, type Composition, composeLayers } from '@moodlight/backend-api';
import { AVERAGED } from './desk-drawing';
import type { Placed } from './desk-layout';

const BLACK = '#000000';

/** The mean of a frame's colours: what a zone with no column shows. */
function average(frame: readonly (readonly string[])[]): string {
	let r = 0;
	let g = 0;
	let b = 0;
	let count = 0;
	for (const row of frame) {
		for (const hex of row) {
			const value = Number.parseInt(hex.slice(1), 16);
			r += (value >> 16) & 0xff;
			g += (value >> 8) & 0xff;
			b += value & 0xff;
			count++;
		}
	}
	if (count === 0) return BLACK;
	const channel = (sum: number) =>
		Math.round(sum / count)
			.toString(16)
			.padStart(2, '0');
	return `#${channel(r)}${channel(g)}${channel(b)}`;
}

/**
 * Each device's LED colours at this instant, by device id, in the order of
 * its drawing's LEDs — what the studio's desk and the library's miniatures
 * paint.
 *
 * Each device is lit **as the engine lights it today**, device by device, on
 * its own matrix: the picture across the whole desk comes with STU-13. A zone
 * with no column takes the frame's average, as the engine does. With no
 * composition, everything is dark.
 */
export function deskColours(
	placed: readonly Placed[],
	composition: Composition | null | undefined,
	seconds: number,
): Map<string, string[]> {
	const tick = at(seconds);
	const lit = new Map<string, string[]>();
	for (const { device, drawing } of placed) {
		if (!composition) {
			lit.set(
				device.id,
				drawing.leds.map(() => BLACK),
			);
			continue;
		}
		const frame = composeLayers(
			composition,
			drawing.rows,
			drawing.columns,
			tick,
			[],
			device.id,
		);
		const mean = drawing.leds.some((led) => led.column === AVERAGED)
			? average(frame)
			: BLACK;
		lit.set(
			device.id,
			drawing.leds.map((led) =>
				led.column === AVERAGED
					? mean
					: (frame[led.row]?.[led.column] ?? BLACK),
			),
		);
	}
	return lit;
}
