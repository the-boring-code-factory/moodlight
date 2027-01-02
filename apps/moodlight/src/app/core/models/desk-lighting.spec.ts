import { type Device, single, still } from '@moodlight/backend-api';
import { drawingOf } from './desk-drawing';
import { arrange } from './desk-layout';
import { deskColours } from './desk-lighting';

const device = (kind: Device['kind'], id: string): Device => ({
	__type: 'device',
	kind,
	id,
	name: id,
	visual: '',
});

const desk = arrange(
	[device('mouse', 'mouse'), device('laptop', 'alienware')].flatMap((each) => {
		const drawing = drawingOf(each);
		return drawing ? [{ device: each, drawing }] : [];
	}),
	[],
);

describe('deskColours', () => {
	it('lights every LED of every device with the composition', () => {
		const lit = deskColours(desk, single(still('#ff5500')), 0);
		expect(lit.get('mouse')).toHaveLength(14);
		expect(new Set(lit.get('mouse'))).toEqual(new Set(['#ff5500']));
		// The zones with no column take the frame's average: the same colour.
		expect(new Set(lit.get('alienware'))).toEqual(new Set(['#ff5500']));
	});

	it('leaves everything dark with no composition', () => {
		const lit = deskColours(desk, null, 0);
		expect(new Set(lit.get('mouse'))).toEqual(new Set(['#000000']));
	});
});
