import { type Device, type Selection } from '@moodlight/backend-api';
import { gesturesAfter, gesturesFromCells, replay } from './desk-gestures';
import { drawingOf } from './desk-drawing';
import { arrange } from './desk-layout';
import { cellsOf, type DeskCell, masksOf, pick } from './desk-select';

const device = (
	kind: Device['kind'],
	id: string,
	extra: Partial<Device> = {},
): Device => ({ __type: 'device', kind, id, name: id, visual: '', ...extra });

/** The cells of these devices, placed on a desk. */
const cellsFor = (devices: readonly Device[]): DeskCell[] =>
	cellsOf(
		arrange(
			devices.flatMap((each) => {
				const drawing = drawingOf(each);
				return drawing ? [{ device: each, drawing }] : [];
			}),
			[],
		),
	);

const nothing: Selection = {
	devices: {},
	shapes: {},
	otherwise: false,
	gestures: {},
};

const on = (cells: readonly DeskCell[], device: string, group: string) =>
	cells.filter((cell) => cell.device === device && cell.groups.includes(group));

/** A selection after a pick, as the studio store would keep it. */
function apply(
	selection: Selection,
	cells: readonly DeskCell[],
	taken: readonly DeskCell[],
	mode: 'replace' | 'add' | 'subtract',
	group?: string,
): Selection {
	const changes = pick(selection, cells, taken, mode);
	const gestures = gesturesAfter(
		selection,
		cells,
		changes.map(({ device }) => device),
		taken,
		mode,
		group,
	);
	const next: Selection = structuredClone(selection);
	for (const { device, mask, columns } of changes) {
		next.devices[device] = {
			kind: 'cells',
			cells: mask.flatMap((hit, i) =>
				hit ? [[Math.floor(i / columns), i % columns] as [number, number]] : [],
			),
		};
		next.gestures[device] = gestures.get(device) ?? [];
	}
	return next;
}

describe('selection gestures', () => {
	const keyboard = device('keyboard', 'kbd');
	const cells = cellsFor([keyboard]);
	const own = cells.filter((cell) => cell.device === 'kbd');

	it('keeps a group by its name and a drawn shape by the keys it caught', () => {
		const wasd = on(cells, 'kbd', 'wasd');
		let selection = apply(nothing, cells, wasd, 'replace', 'wasd');
		const keyW = own.filter((cell) => cell.element === 'KeyW');
		selection = apply(selection, cells, keyW, 'subtract');
		expect(selection.gestures['kbd']).toEqual([
			{ mode: 'replace', group: 'wasd' },
			{ mode: 'subtract', elements: ['KeyW'] },
		]);
	});

	it('replays its gestures to the very cells it picked', () => {
		let selection = apply(
			nothing,
			cells,
			on(cells, 'kbd', 'row-3'),
			'add',
			'row-3',
		);
		selection = apply(
			selection,
			cells,
			on(cells, 'kbd', 'wasd'),
			'add',
			'wasd',
		);
		const keyW = own.filter((cell) => cell.element === 'KeyW');
		selection = apply(selection, cells, keyW, 'subtract');
		const picked = masksOf(selection, cells).get('kbd')?.mask;
		const { mask, missing } = replay(selection.gestures['kbd'] ?? [], own);
		expect(mask).toEqual(picked);
		expect(missing).toEqual([]);
	});

	it('starts again on a replacing pick, and empties a device it did not reach', () => {
		const mouse = device('mouse', 'mouse');
		const both = cellsFor([keyboard, mouse]);
		let selection = apply(
			nothing,
			both,
			on(both, 'kbd', 'wasd'),
			'add',
			'wasd',
		);
		const mouseCells = both.filter((cell) => cell.device === 'mouse');
		selection = apply(selection, both, mouseCells, 'replace', 'all');
		expect(selection.gestures['mouse']).toEqual([
			{ mode: 'replace', group: 'all' },
		]);
		expect(selection.gestures['kbd']).toEqual([]);
	});

	it('turns cells picked before gestures were kept into element names', () => {
		const keyW = own.find((cell) => cell.element === 'KeyW');
		if (!keyW) throw new Error('a keyboard has a W');
		const old: Selection = {
			...nothing,
			devices: { kbd: { kind: 'cells', cells: [[keyW.row, keyW.column]] } },
		};
		expect(gesturesFromCells(old, cells, 'kbd')).toEqual([
			{ mode: 'replace', elements: ['KeyW'] },
		]);
		// And a pick adds to them, rather than forgetting what was there.
		const next = apply(old, cells, on(cells, 'kbd', 'wasd'), 'add', 'wasd');
		expect(next.gestures['kbd']).toEqual([
			{ mode: 'replace', elements: ['KeyW'] },
			{ mode: 'add', group: 'wasd' },
		]);
	});

	it('finds back the groups an old selection held whole', () => {
		const mask = new Set(
			[...on(cells, 'kbd', 'letters'), ...on(cells, 'kbd', 'arrows')].map(
				(cell) => `${cell.row},${cell.column}`,
			),
		);
		const escape = own.find((cell) => cell.element === 'Escape');
		if (!escape) throw new Error('a keyboard has an Escape');
		mask.add(`${escape.row},${escape.column}`);
		const old: Selection = {
			...nothing,
			devices: {
				kbd: {
					kind: 'cells',
					cells: [...mask].map(
						(key) => key.split(',').map(Number) as [number, number],
					),
				},
			},
		};
		const gestures = gesturesFromCells(old, cells, 'kbd');
		expect(gestures).toEqual([
			{ mode: 'replace', group: 'letters' },
			{ mode: 'add', group: 'arrows' },
			{ mode: 'add', elements: ['Escape'] },
		]);
		// `wasd` is inside `letters`: not said twice. And replayed, the same keys.
		expect(replay(gestures, own).mask).toEqual(
			masksOf(old, cells).get('kbd')?.mask,
		);
	});

	it('carries a group to a device of another size, and says what is missing', () => {
		const short = cellsFor([
			device('strip', 's', { lights: 10 } as Partial<Device>),
		]);
		const long = cellsFor([
			device('strip', 'l', { lights: 30 } as Partial<Device>),
		]);
		const gestures = [
			{ mode: 'replace' as const, group: 'even' },
			{ mode: 'subtract' as const, elements: ['led-20'] },
		];
		const onShort = replay(gestures, short);
		const onLong = replay(gestures, long);
		expect(onShort.mask.filter(Boolean)).toHaveLength(5);
		expect(onShort.missing).toEqual(['led-20']);
		expect(onLong.mask.filter(Boolean)).toHaveLength(14);
		expect(onLong.missing).toEqual([]);
	});
});
