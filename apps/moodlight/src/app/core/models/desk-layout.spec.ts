import type { Device, Placement } from '@moodlight/backend-api';
import { drawingOf } from './desk-drawing';
import { arrange, bounds } from './desk-layout';

const device = (kind: Device['kind'], id: string): Device => ({
	__type: 'device',
	kind,
	id,
	name: id,
	visual: '',
});

const drawn = (...devices: Device[]) =>
	devices.flatMap((each) => {
		const drawing = drawingOf(each);
		return drawing ? [{ device: each, drawing }] : [];
	});

const at = (placed: ReturnType<typeof arrange>, id: string) =>
	placed.find(({ device }) => device.id === id)?.placement;

describe('arrange', () => {
	const desk = drawn(
		device('keyboard', 'kbd'),
		device('mouse', 'mouse'),
		device('mousemat', 'mat'),
		device('strip', 'twinkly'),
		device('bulb', 'bulb-1'),
		device('bulb', 'bulb-2'),
		device('laptop', 'alienware'),
	);

	it('lays a desk out the usual way', () => {
		const placed = arrange(desk, []);
		const keyboard = at(placed, 'kbd');
		const mouse = at(placed, 'mouse');
		const mat = at(placed, 'mat');
		const twinkly = at(placed, 'twinkly');
		const first = at(placed, 'bulb-1');
		const second = at(placed, 'bulb-2');
		const laptop = at(placed, 'alienware');

		expect(keyboard).toMatchObject({ x: 0, y: 0, rotation: 0 });
		expect(mouse?.x).toBeGreaterThan(0);
		expect(mouse?.y).toBe(0);
		// The mat under both: between the keyboard and the mouse.
		expect(mat?.x).toBeGreaterThan(0);
		expect(mat?.x).toBeLessThan(mouse?.x ?? 0);
		// The lights above, a bulb on each side, the computer to the left.
		expect(twinkly?.y).toBeLessThan(0);
		expect(Math.sign(first?.x ?? 0)).toBe(-Math.sign(second?.x ?? 0));
		expect(laptop?.x).toBeLessThan(0);
	});

	it('puts a keypad to the left, and no bulb over anything', () => {
		const placed = arrange(
			[
				...desk,
				...drawn({ ...device('keyboard', 'pad'), name: 'Razer Tartarus V2' }),
			],
			[],
		);
		expect(at(placed, 'pad')?.x).toBeLessThan(0);
		expect(at(placed, 'pad')?.x).toBeGreaterThan(
			at(placed, 'alienware')?.x ?? 0,
		);
		// The left bulb is beyond the computer, the leftmost thing.
		const laptop = placed.find(({ device }) => device.id === 'alienware');
		const laptopLeft =
			(laptop?.placement.x ?? 0) - (laptop?.drawing.width ?? 0) / 2;
		expect(at(placed, 'bulb-1')?.x).toBeLessThan(laptopLeft);
	});

	it('keeps where the user put a device', () => {
		const moved: Placement = {
			participant: 'mouse',
			x: -400,
			y: 120,
			rotation: 90,
		};
		expect(at(arrange(desk, [moved]), 'mouse')).toEqual(moved);
	});

	it('places the same devices in the same places every time', () => {
		expect(arrange(desk, [])).toEqual(arrange(desk, []));
	});

	it('covers every device with the bounds, turned ones included', () => {
		const placed = arrange(desk, [
			{ participant: 'kbd', x: 0, y: 0, rotation: 90 },
		]);
		const box = bounds(placed, 0);
		const keyboard = placed.find(({ device }) => device.id === 'kbd');
		// Turned a quarter, its width now stands up.
		expect(box.height).toBeGreaterThanOrEqual(keyboard?.drawing.width ?? 0);
	});
});
