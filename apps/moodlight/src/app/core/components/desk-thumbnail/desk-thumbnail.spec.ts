import { type Device, single, still } from '@moodlight/backend-api';
import { render, screen } from '@testing-library/angular';
import { drawingOf } from '../../models/desk-drawing';
import { arrange } from '../../models/desk-layout';
import { DeskThumbnail } from './desk-thumbnail';

const device = (kind: Device['kind'], id: string): Device => ({
	__type: 'device',
	kind,
	id,
	name: id,
	visual: '',
});

const desk = arrange(
	[device('keyboard', 'kbd'), device('mouse', 'mouse')].flatMap((each) => {
		const drawing = drawingOf(each);
		return drawing ? [{ device: each, drawing }] : [];
	}),
	[],
);

describe('DeskThumbnail', () => {
	it('draws each device lit by the composition, named as one image', async () => {
		const { container } = await render(DeskThumbnail, {
			inputs: {
				placed: desk,
				composition: single(still('#3399ff')),
				ariaLabel: 'Lagoon',
			},
		});
		expect(screen.getByRole('img', { name: 'Lagoon' })).toBeTruthy();
		expect(container.querySelectorAll('.desk-thumbnail__body')).toHaveLength(2);
		const fills = [...container.querySelectorAll('svg rect, svg ellipse')].map(
			(led) => led.getAttribute('fill'),
		);
		expect(fills.length).toBeGreaterThan(100);
		expect(new Set(fills)).toEqual(new Set(['#3399ff']));
	});

	it('draws the devices dark with no composition', async () => {
		const { container } = await render(DeskThumbnail, {
			inputs: { placed: desk },
		});
		const fills = [...container.querySelectorAll('svg rect')].map((led) =>
			led.getAttribute('fill'),
		);
		expect(new Set(fills)).toEqual(new Set(['#000000']));
	});
});
