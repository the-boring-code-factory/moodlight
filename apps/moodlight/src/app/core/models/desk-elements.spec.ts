import type { Device } from '@moodlight/backend-api';
import { drawingOf } from './desk-drawing';
import {
	byGroupOrder,
	elementsOf,
	groupName,
	groupsOf,
	inGroup,
} from './desk-elements';

const device = (
	kind: Device['kind'],
	id: string,
	extra: Partial<Device> = {},
): Device => ({
	__type: 'device',
	kind,
	id,
	name: id,
	visual: '',
	...extra,
});

const lit = (...devices: Device[]) =>
	devices.flatMap((each) => {
		const drawing = drawingOf(each);
		return drawing ? [{ device: each, drawing }] : [];
	});

describe('the desk’s elements', () => {
	const desk = lit(
		device('keyboard', 'kbd'),
		device('mouse', 'mouse'),
		device('laptop', 'aw'),
		device('strip', 'twinkly-left', { lights: 10 }),
		device('strip', 'twinkly-right', { lights: 10 }),
		device('bulb', 'wiz-1'),
		device('headset', 'kraken'),
	);
	const elements = elementsOf(desk);

	it('gives every element an id of its own on the desk', () => {
		const ids = elements.map((each) => each.id);
		expect(new Set(ids).size).toBe(ids.length);
		expect(ids).toContain('kbd/Numpad7');
		expect(ids).toContain('twinkly-left/led-3');
		expect(ids).toContain('twinkly-right/led-3');
		expect(ids).toContain('mouse/right-side-1');
		expect(ids).toContain('wiz-1/bulb');
	});

	it('names each element by the cell the engine paints', () => {
		const seven = elements.find((each) => each.id === 'kbd/Numpad7');
		expect(seven).toMatchObject({ row: 2, column: 18, label: 'Num 7' });
		const third = elements.find((each) => each.id === 'twinkly-left/led-3');
		expect(third).toMatchObject({ row: 0, column: 2 });
	});

	it('counts two drawn cups lighting one cell as one element', () => {
		expect(elements.filter((each) => each.device === 'kraken')).toHaveLength(1);
	});

	it('leaves out the zones the engine only averages', () => {
		expect(elements.some((each) => each.id === 'aw/hood')).toBe(false);
		expect(elements.filter((each) => each.device === 'aw')).toHaveLength(6);
	});

	it('finds a group on every device that has it', () => {
		const numpad = inGroup(elements, 'numpad');
		expect(new Set(numpad.map((each) => each.device))).toEqual(
			new Set(['kbd', 'aw']),
		);
		expect(numpad.filter((each) => each.device === 'kbd')).toHaveLength(17);

		const even = inGroup(elements, 'even').filter(
			(each) => each.device === 'twinkly-left',
		);
		expect(even.map((each) => each.element)).toEqual([
			'led-2',
			'led-4',
			'led-6',
			'led-8',
			'led-10',
		]);
		expect(
			inGroup(elements, 'right-side').map((each) => each.element),
		).toHaveLength(6);
		expect(groupsOf(elements)).toEqual(
			expect.arrayContaining(['numpad', 'row-1', 'even', 'odd', 'wasd']),
		);
	});
});

describe('groups, for a person', () => {
	it('names them', () => {
		expect(groupName('row-3')).toBe('Row 3');
		expect(groupName('even')).toBe('Even LEDs');
		expect(groupName('right-side')).toBe('Right side');
	});

	it('orders rows top to bottom, then the rest by name', () => {
		expect(['numpad', 'row-10', 'arrows', 'row-2'].sort(byGroupOrder)).toEqual([
			'row-2',
			'row-10',
			'arrows',
			'numpad',
		]);
	});
});
