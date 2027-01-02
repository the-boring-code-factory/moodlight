import {
	type Device,
	type EffectsFile,
	single,
	still,
} from '@moodlight/backend-api';
import { drawingOf } from '../../../core/models/desk-drawing';
import { arrange, type Placed } from '../../../core/models/desk-layout';

/**
 * A file and a desk for the import dialog's spec and stories: a friend's
 * keyboard and string, and the user's own keyboard of another model and two
 * strings.
 */

const device = (
	kind: Device['kind'],
	id: string,
	name: string,
	extra: Partial<Device> = {},
): Device => ({ __type: 'device', kind, id, name, visual: '', ...extra });

export const importDesk = (): Placed[] =>
	arrange(
		[
			device('keyboard', 'PM-MINE', 'Razer BlackWidow V4'),
			device('strip', 'twinkly-a8bb50000002', 'Twinkly', { lights: 20 }),
			device('strip', 'twinkly-shelf', 'Shelf lights', { lights: 10 }),
		].flatMap((each) => {
			const drawing = drawingOf(each);
			return drawing ? [{ device: each, drawing }] : [];
		}),
		[],
	);

export function importFile(): EffectsFile {
	const night = single(still('#ff8a30'), 'Night desk');
	const [layer] = night.layers;
	if (layer) {
		layer.selection = {
			devices: {
				'PM-THEIRS': { kind: 'all' },
				'twinkly-a8bb50000001': { kind: 'all' },
			},
			shapes: {},
			otherwise: false,
			gestures: {
				'PM-THEIRS': [
					{ mode: 'replace', group: 'wasd' },
					{ mode: 'add', group: 'numpad' },
				],
				// `led-31` is past the end of a string of twenty: said, not dropped.
				'twinkly-a8bb50000001': [
					{ mode: 'replace', group: 'even' },
					{ mode: 'subtract', elements: ['led-31'] },
				],
			},
		};
	}
	return {
		format: 'moodlight-effects',
		version: 1,
		devices: {
			'PM-THEIRS': {
				kind: 'keyboard',
				name: 'Razer Huntsman Elite',
				rows: 6,
				columns: 22,
			},
			'twinkly-a8bb50000001': {
				kind: 'strip',
				name: 'Twinkly',
				rows: 1,
				columns: 50,
			},
		},
		effects: [night, single(still('#3060ff'), 'Dawn')],
	};
}
