import {
	type Device,
	EffectsFile,
	single,
	still,
} from '@moodlight/backend-api';
import { safeParse } from 'valibot';
import { drawingOf } from './desk-drawing';
import { arrange } from './desk-layout';
import { cellsOf } from './desk-select';
import { effectsFileOf } from './effects-export';

const keyboard: Device = {
	__type: 'device',
	kind: 'keyboard',
	id: 'kbd',
	name: 'Razer Huntsman Elite',
	visual: '',
};

const placed = arrange(
	[keyboard].flatMap((each) => {
		const drawing = drawingOf(each);
		return drawing ? [{ device: each, drawing }] : [];
	}),
	[],
);

describe('an export', () => {
	it('describes the devices its selections name, and gives old cells gestures', () => {
		const wasd = cellsOf(placed).filter((cell) => cell.groups.includes('wasd'));
		const effect = single(still('#ff8a30'), 'Keys');
		const [layer] = effect.layers;
		if (!layer) throw new Error('a single effect has a layer');
		layer.selection = {
			devices: {
				kbd: {
					kind: 'cells',
					cells: wasd.map(({ row, column }) => [row, column]),
				},
				// Named, but not on this desk: kept as cells, not described.
				gone: { kind: 'all' },
			},
			shapes: {},
			otherwise: false,
			gestures: {},
		};
		const file = effectsFileOf([effect], placed);

		expect(safeParse(EffectsFile, file).success).toBe(true);
		expect(Object.keys(file.devices)).toEqual(['kbd']);
		expect(file.devices['kbd']).toMatchObject({
			kind: 'keyboard',
			name: 'Razer Huntsman Elite',
		});
		expect(file.effects[0]?.layers[0]?.selection.gestures).toEqual({
			kbd: [{ mode: 'replace', group: 'wasd' }],
		});
		// The library's own copy is left as it was.
		expect(layer.selection.gestures).toEqual({});
	});
});
