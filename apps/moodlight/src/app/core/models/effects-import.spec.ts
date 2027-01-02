import {
	type Device,
	type EffectsFile,
	single,
	still,
} from '@moodlight/backend-api';
import { drawingOf } from './desk-drawing';
import { arrange } from './desk-layout';
import { cellsOf } from './desk-select';
import { citedIn, firstChoice, transpose } from './effects-import';

const device = (
	kind: Device['kind'],
	id: string,
	name: string,
	extra: Partial<Device> = {},
): Device => ({ __type: 'device', kind, id, name, visual: '', ...extra });

const desk = (devices: readonly Device[]) =>
	arrange(
		devices.flatMap((each) => {
			const drawing = drawingOf(each);
			return drawing ? [{ device: each, drawing }] : [];
		}),
		[],
	);

/** A file naming a keyboard's WASD and a string's even LEDs but the first. */
function file(): EffectsFile {
	const effect = single(still('#ff8a30'), 'Night desk');
	const [layer] = effect.layers;
	if (!layer) throw new Error('a single effect has a layer');
	layer.selection = {
		devices: {
			'PM-THEIRS': { kind: 'all' },
			'twinkly-a8bb50000001': { kind: 'all' },
		},
		shapes: {},
		otherwise: false,
		gestures: {
			'PM-THEIRS': [{ mode: 'replace', group: 'wasd' }],
			'twinkly-a8bb50000001': [
				{ mode: 'replace', group: 'even' },
				{ mode: 'subtract', elements: ['led-2', 'led-40'] },
			],
		},
	};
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
		effects: [effect, single(still('#000000'), 'Dark')],
	};
}

describe('importing a file of effects', () => {
	const mine = desk([
		device('keyboard', 'PM-MINE', 'Razer Huntsman Elite'),
		device('strip', 'twinkly-a8bb50000002', 'Twinkly', { lights: 20 }),
	]);

	it('names the devices the kept effects cite, with the user’s of each kind', () => {
		const cited = citedIn(file(), [true, false], mine);
		expect(cited.map(({ id }) => id)).toEqual([
			'PM-THEIRS',
			'twinkly-a8bb50000001',
		]);
		expect(cited[0]?.candidates.map(({ device }) => device.id)).toEqual([
			'PM-MINE',
		]);
	});

	it('chooses the same device in advance, then the same model, then the same size', () => {
		// The same model: the keyboard, and a Twinkly of another length.
		expect(firstChoice(file(), mine).targets).toEqual({
			'PM-THEIRS': ['PM-MINE'],
			'twinkly-a8bb50000001': ['twinkly-a8bb50000002'],
		});
		// Another model of the same size, and the very device when it is here.
		const other = desk([
			device('keyboard', 'PM-OTHER', 'Razer BlackWidow'),
			device('strip', 'twinkly-a8bb50000001', 'Living room', { lights: 50 }),
		]);
		expect(firstChoice(file(), other).targets).toEqual({
			'PM-THEIRS': ['PM-OTHER'],
			'twinkly-a8bb50000001': ['twinkly-a8bb50000001'],
		});
		// Nothing alike: chosen by hand, or left out.
		const unlike = desk([
			device('strip', 'twinkly-x', 'Other lights', { lights: 20 }),
		]);
		expect(firstChoice(file(), unlike).targets).toEqual({
			'PM-THEIRS': [],
			'twinkly-a8bb50000001': [],
		});
	});

	it('replays each selection on the devices given, and says what does not carry', () => {
		const choice = {
			effects: [true, false],
			targets: {
				'PM-THEIRS': ['PM-MINE'],
				'twinkly-a8bb50000001': ['twinkly-a8bb50000002'],
			},
		};
		const { compositions, warnings } = transpose(file(), choice, mine);
		expect(compositions.map(({ name }) => name)).toEqual(['Night desk']);
		const selection = compositions[0]?.layers[0]?.selection;
		expect(Object.keys(selection?.devices ?? {})).toEqual([
			'PM-MINE',
			'twinkly-a8bb50000002',
		]);
		const wasd = cellsOf(mine).filter((cell) => cell.groups.includes('wasd'));
		const keys = selection?.devices['PM-MINE'];
		expect(keys?.kind === 'cells' && keys.cells).toHaveLength(wasd.length);
		// Ten even LEDs on a string of twenty, `led-2` taken out: nine.
		const lit = selection?.devices['twinkly-a8bb50000002'];
		expect(lit?.kind === 'cells' && lit.cells).toHaveLength(9);
		expect(selection?.gestures['PM-MINE']).toEqual([
			{ mode: 'replace', group: 'wasd' },
		]);
		expect(warnings).toEqual(['Night desk on Twinkly: led-40 not there.']);
	});

	it('gives one cited device to several, or to none', () => {
		const two = desk([
			device('strip', 'twinkly-left', 'Twinkly', { lights: 20 }),
			device('strip', 'twinkly-right', 'Twinkly', { lights: 20 }),
		]);
		const { compositions, warnings } = transpose(
			file(),
			{
				effects: [true, false],
				targets: {
					'PM-THEIRS': [],
					'twinkly-a8bb50000001': ['twinkly-left', 'twinkly-right'],
				},
			},
			two,
		);
		expect(
			Object.keys(compositions[0]?.layers[0]?.selection.devices ?? {}),
		).toEqual(['twinkly-left', 'twinkly-right']);
		expect(warnings).toContain('Razer Huntsman Elite: not applied.');
	});
});
