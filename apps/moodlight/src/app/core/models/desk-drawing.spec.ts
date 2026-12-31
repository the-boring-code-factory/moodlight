import type { Device } from '@moodlight/backend-api';
import { keyPosition } from './key-matrix';
import { AVERAGED, drawingOf } from './desk-drawing';

const device = (kind: Device['kind'], lights?: number): Device => ({
	__type: 'device',
	kind,
	id: `${kind}-1`,
	name: kind,
	visual: '',
	...(lights === undefined ? {} : { lights }),
});

describe('drawingOf', () => {
	it('draws a keyboard key by key, each lit by its own cell', () => {
		const drawing = drawingOf(device('keyboard'));
		expect(drawing).toMatchObject({ rows: 6, columns: 22 });
		const w = drawing?.leds.find((led) => led.label === 'W');
		const place = keyPosition('KeyW');
		expect(w).toMatchObject({ row: place?.[0], column: place?.[1] });
		// Q to the left of W, on the same line: the layout is respected.
		const q = drawing?.leds.find((led) => led.label === 'Q');
		expect(q?.y).toBe(w?.y);
		expect(q?.x).toBeLessThan(w?.x ?? 0);
		// About the size of a full-size board: 44 cm by 14.
		expect(drawing?.width).toBeGreaterThan(420);
		expect(drawing?.width).toBeLessThan(480);
	});

	it('draws a keypad as a keypad, though the daemon calls it a keyboard', () => {
		const drawing = drawingOf({
			...device('keyboard'),
			name: 'Razer Tartarus V2',
		});
		expect(drawing).toMatchObject({ rows: 4, columns: 6 });
		expect(drawing?.width).toBeLessThan(200);
	});

	it('gives each of a mouse’s fourteen cells one spot', () => {
		const drawing = drawingOf(device('mouse'));
		const columns = drawing?.leds
			.map((led) => led.column)
			.sort((a, b) => a - b);
		expect(columns).toEqual([...Array(14).keys()]);
	});

	it('strings a Twinkly’s lights in rows of fifty', () => {
		const drawing = drawingOf(device('strip', 120));
		expect(drawing?.columns).toBe(120);
		expect(drawing?.leds).toHaveLength(120);
		expect(new Set(drawing?.leds.map((led) => led.y)).size).toBe(3);
	});

	it('draws a Twinkly that did not say how many lights it has as a hundred', () => {
		expect(drawingOf(device('strip'))?.leds).toHaveLength(100);
	});

	it('places an Alienware’s painted zones on its six columns, the rest averaged', () => {
		const drawing = drawingOf(device('laptop'));
		const painted = drawing?.leds
			.map((led) => led.column)
			.filter((column) => column !== AVERAGED)
			.sort();
		expect(painted).toEqual([0, 1, 2, 3, 4, 5]);
		expect(drawing?.leds.some((led) => led.column === AVERAGED)).toBe(true);
	});

	it('lays a mat beneath the rest', () => {
		expect(drawingOf(device('mousemat'))?.beneath).toBe(true);
	});

	it('leaves out what has no light at all', () => {
		expect(drawingOf(device('streaming'))).toBeUndefined();
	});
});
