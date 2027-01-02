import { safeParse } from 'valibot';
import { still } from './ambience';
import { at, composeMatrix } from './compose';
import {
	blend,
	Composition,
	composeLayers,
	coverOf,
	everything,
	type Layer,
	leadOf,
	maskOf,
	type Selection,
	single,
} from './composition';

/**
 * The same cases as `razer::engine::composition`'s tests, under the same
 * names, so the preview and the hardware agree.
 */

const RED = '#ff0000';
const BLUE = '#0000ff';

const layer = (colour: string, selection: Selection): Layer => ({
	name: 'layer',
	visible: true,
	blend: 'over',
	opacity: 1,
	selection,
	effects: [{ ambience: still(colour), blend: 'over', beats: null }],
});

const of = (layers: Layer[]): Composition => ({
	id: '',
	name: 'test',
	layers,
	tempo: null,
});

const cells = (list: [number, number][]): Selection => ({
	devices: {},
	shapes: { '6x22': { kind: 'cells', cells: list } },
	otherwise: false,
	gestures: {},
});

describe('composeLayers', () => {
	it('draws a single ambience exactly as the ambience does', () => {
		const ambience = still('#0ac81e');
		expect(composeLayers(single(ambience), 6, 22, at(1.5))).toEqual(
			composeMatrix(ambience, 6, 22, at(1.5)),
		);
	});

	it('lands a layer on its cells only', () => {
		const frame = composeLayers(
			of([
				layer(BLUE, everything()),
				layer(
					RED,
					cells([
						[2, 3],
						[3, 3],
					]),
				),
			]),
			6,
			22,
			at(0),
		);
		expect(frame[2][3]).toBe(RED);
		expect(frame[3][3]).toBe(RED);
		expect(frame[2][4]).toBe(BLUE);
		expect(frame[0][0]).toBe(BLUE);
	});

	it('draws nothing for a hidden layer or an empty selection', () => {
		const hidden = { ...layer(RED, everything()), visible: false };
		const frame = composeLayers(
			of([layer(BLUE, everything()), hidden, layer(RED, cells([]))]),
			6,
			22,
			at(0),
		);
		expect(frame[0][0]).toBe(BLUE);
	});

	it('mixes opacity with what is beneath', () => {
		const half = { ...layer('#ffffff', everything()), opacity: 0.5 };
		const frame = composeLayers(
			of([layer('#000000', everything()), half]),
			6,
			22,
			at(0),
		);
		expect(frame[0][0]).toBe('#808080');
	});

	it('stacks effects inside a layer with their own blend', () => {
		const both = layer(RED, everything());
		both.effects.push({ ambience: still(BLUE), blend: 'add', beats: null });
		expect(composeLayers(of([both]), 1, 14, at(0))[0][5]).toBe('#ff00ff');
	});
});

describe('maskOf', () => {
	it('follows otherwise for a shape the selection does not name', () => {
		const keysOnly = cells([[0, 0]]);
		expect(maskOf(keysOnly, 1, 14)).toBeNull();
		expect(maskOf({ ...keysOnly, otherwise: true }, 1, 14)).toEqual(
			Array(14).fill(true),
		);
	});

	it('takes a device named before its shape', () => {
		// Two strips of one size: the left one lit whole, the right one on its
		// first LED only, and any other strip on none of it.
		const selection: Selection = {
			devices: {
				'twinkly-left': { kind: 'all' },
				'twinkly-right': { kind: 'cells', cells: [[0, 0]] },
			},
			shapes: { '1x14': { kind: 'none' } },
			otherwise: true,
			gestures: {},
		};
		expect(maskOf(selection, 1, 14, 'twinkly-left')).toEqual(
			Array(14).fill(true),
		);
		const right = maskOf(selection, 1, 14, 'twinkly-right');
		expect(right?.filter(Boolean)).toHaveLength(1);
		expect(right?.[0]).toBe(true);
		expect(maskOf(selection, 1, 14, 'twinkly-other')).toBeNull();
		expect(maskOf(selection, 1, 14)).toBeNull();

		// A device given nothing stays dark, whatever its shape would take.
		const dark: Selection = {
			devices: { 'twinkly-left': { kind: 'none' } },
			shapes: {},
			otherwise: true,
			gestures: {},
		};
		expect(maskOf(dark, 1, 14, 'twinkly-left')).toBeNull();
		expect(maskOf(dark, 1, 14, 'twinkly-other')).toEqual(Array(14).fill(true));
	});

	it('ignores a cell outside the device', () => {
		const mask = maskOf(
			cells([
				[0, 0],
				[9, 40],
			]),
			6,
			22,
		);
		expect(mask?.filter(Boolean)).toHaveLength(1);
	});
});

describe('composeLayers, per device', () => {
	it('draws two devices of one shape with their own layers', () => {
		const only = (device: string): Selection => ({
			devices: { [device]: { kind: 'all' } },
			shapes: {},
			otherwise: false,
			gestures: {},
		});
		const composition = of([
			layer(RED, only('twinkly-left')),
			layer(BLUE, only('twinkly-right')),
		]);
		const draw = (device: string) =>
			composeLayers(composition, 1, 14, at(0), [], device)[0]?.[5];
		expect(draw('twinkly-left')).toBe(RED);
		expect(draw('twinkly-right')).toBe(BLUE);
	});

	it('keeps a mask as all, none, or its cells', () => {
		expect(coverOf([true, true], 2)).toEqual({ kind: 'all' });
		expect(coverOf([false, false], 2)).toEqual({ kind: 'none' });
		expect(coverOf([false, true, true, false], 2)).toEqual({
			kind: 'cells',
			cells: [
				[0, 1],
				[1, 0],
			],
		});
	});

	it('reads a selection saved before devices were named', () => {
		const parsed = safeParse(Composition, {
			name: 'old',
			layers: [
				{
					name: 'WASD',
					visible: true,
					opacity: 1,
					selection: { shapes: { '6x22': { kind: 'all' } }, otherwise: false },
					effects: [],
				},
			],
		});
		expect(
			parsed.success && parsed.output.layers[0]?.selection.devices,
		).toEqual({});
	});
});

describe('blend', () => {
	it('has the four modes Rust has', () => {
		const below = '#c86400';
		const above = '#64c8ff';
		expect(blend('over', below, above)).toBe(above);
		expect(blend('lighter', below, above)).toBe('#c8c8ff');
		expect(blend('add', below, above)).toBe('#ffffff');
		expect(blend('multiply', below, above)).toBe('#4e4e00');
	});
});

describe('Composition', () => {
	it('takes the lead from the first visible effect', () => {
		const hidden = { ...layer(RED, everything()), visible: false };
		expect(leadOf(of([hidden, layer(BLUE, everything())]))).toEqual(
			still(BLUE),
		);
	});

	it('reads what Rust writes', () => {
		const parsed = safeParse(Composition, {
			name: 'Night desk',
			tempo: 96,
			layers: [
				{
					name: 'WASD',
					visible: true,
					blend: 'lighter',
					opacity: 0.8,
					selection: {
						shapes: {
							'6x22': { kind: 'cells', cells: [[2, 3]] },
							'1x14': { kind: 'all' },
						},
						otherwise: false,
					},
					effects: [{ ambience: still(RED), blend: 'add', beats: 2 }],
				},
			],
		});
		expect(parsed.success).toBe(true);
	});
});
