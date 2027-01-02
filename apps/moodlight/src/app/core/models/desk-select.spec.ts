import {
	type Device,
	everything,
	type Selection,
} from '@moodlight/backend-api';
import { drawingOf } from './desk-drawing';
import { arrange } from './desk-layout';
import {
	cellsOf,
	inEllipse,
	inPolygon,
	inRectangle,
	pick,
	toDesk,
	toLocal,
	within,
} from './desk-select';

/** The one placed with that id: a test fails plainly if it is missing. */
const find = (all: ReturnType<typeof arrange>, id: string) => {
	const found = all.find(({ device }) => device.id === id);
	if (!found) throw new Error(`${id} is not on the desk`);
	return found;
};

const device = (kind: Device['kind'], id: string, name = id): Device => ({
	__type: 'device',
	kind,
	id,
	name,
	visual: '',
});

/** A string's drawing: one is always made for a strip. */
const strip = (each: Device) => {
	const drawing = drawingOf({ ...each, lights: 20 });
	if (!drawing) throw new Error('a strip is always drawn');
	return drawing;
};

const placed = (rotation = 0) =>
	arrange(
		[
			device('keyboard', 'kbd'),
			device('mouse', 'mouse'),
			device('laptop', 'aw'),
		].flatMap((each) => {
			const drawing = drawingOf(each);
			return drawing ? [{ device: each, drawing }] : [];
		}),
		[{ participant: 'kbd', x: 0, y: 0, rotation }],
	);

const nothing: Selection = {
	devices: {},
	shapes: {},
	otherwise: false,
	gestures: {},
};

describe('desk geometry', () => {
	it('turns a point onto the desk and back', () => {
		const keyboard = find(placed(30), 'kbd');
		const local = { x: 40, y: 20 };
		const back = toLocal(keyboard, toDesk(keyboard, local));
		expect(back.x).toBeCloseTo(40);
		expect(back.y).toBeCloseTo(20);
	});

	it('tells inside from outside, for each shape', () => {
		const from = { x: 0, y: 0 };
		const to = { x: 10, y: 6 };
		expect(inRectangle(from, to)({ x: 9, y: 5 })).toBe(true);
		expect(inRectangle(to, from)({ x: 11, y: 5 })).toBe(false);
		expect(inEllipse(from, to)({ x: 5, y: 3 })).toBe(true);
		// The rectangle's corner is outside the ellipse inscribed in it.
		expect(inEllipse(from, to)({ x: 0.5, y: 0.5 })).toBe(false);
		const triangle = [from, { x: 10, y: 0 }, { x: 0, y: 10 }];
		expect(inPolygon(triangle)({ x: 2, y: 2 })).toBe(true);
		expect(inPolygon(triangle)({ x: 8, y: 8 })).toBe(false);
	});
});

describe('picking', () => {
	it('leaves out the zones the engine only averages', () => {
		const cells = cellsOf(placed());
		expect(cells.some((cell) => cell.column < 0)).toBe(false);
		// The Alienware's six painted zones are all there.
		expect(cells.filter((cell) => cell.device === 'aw')).toHaveLength(6);
	});

	it('takes the keys a rectangle covers, and replaces what was there', () => {
		const all = placed();
		const cells = cellsOf(all);
		const keyboard = find(all, 'kbd');
		// The keyboard's left half.
		const taken = within(
			cells,
			inRectangle(
				toDesk(keyboard, { x: 0, y: 0 }),
				toDesk(keyboard, { x: 120, y: 200 }),
			),
		);
		const changes = pick(everything(), cells, taken, 'replace');

		const board = changes.find(({ device }) => device === 'kbd');
		expect(board?.mask.filter(Boolean).length).toBe(taken.length);
		// Replacing clears the other devices on the desk.
		const mouse = changes.find(({ device }) => device === 'mouse');
		expect(mouse?.mask.some(Boolean)).toBe(false);
	});

	it('adds with Shift, takes away with Alt, and answers only what changed', () => {
		const cells = cellsOf(placed());
		const wheel = cells.filter(
			(cell) => cell.device === 'mouse' && cell.column === 0,
		);
		const added = pick(nothing, cells, wheel, 'add');
		expect(added).toHaveLength(1);
		expect(added[0]).toMatchObject({ device: 'mouse' });
		expect(added[0]?.mask.filter(Boolean)).toHaveLength(1);

		const all = pick(everything(), cells, wheel, 'subtract');
		const mouse = all.find(({ device }) => device === 'mouse');
		expect(mouse?.mask.filter(Boolean)).toHaveLength(13);
		// Adding what is already there changes nothing.
		expect(pick(everything(), cells, wheel, 'add')).toEqual([]);
	});

	it('picks two devices of one size apart', () => {
		const strings = arrange(
			[device('strip', 'twinkly-left'), device('strip', 'twinkly-right')].map(
				(each) => ({ device: each, drawing: strip(each) }),
			),
			[],
		);
		const cells = cellsOf(strings);
		const first = cells.filter(
			(cell) => cell.device === 'twinkly-left' && cell.element === 'led-1',
		);

		const changes = pick(nothing, cells, first, 'add');

		expect(changes).toEqual([
			expect.objectContaining({ device: 'twinkly-left' }),
		]);
		expect(changes[0]?.mask.filter(Boolean)).toHaveLength(1);
	});

	it('finds a turned device’s keys where they now stand', () => {
		const turned = placed(90);
		const cells = cellsOf(turned);
		// A quarter turn stands the keyboard up: a tall, thin box takes it.
		const taken = within(
			cells,
			inRectangle({ x: -80, y: -260 }, { x: 80, y: 260 }),
		).filter((cell) => cell.device === 'kbd');
		expect(taken.length).toBeGreaterThan(100);
	});
});
