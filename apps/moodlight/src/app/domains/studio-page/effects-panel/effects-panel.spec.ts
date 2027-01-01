import { TestBed } from '@angular/core/testing';
import {
	provideBackendApi,
	single,
	still,
	unusedCommands,
	withMock,
} from '@moodlight/backend-api';
import { fireEvent, render, screen } from '@testing-library/angular';
import { StudioStore } from '../../../core/stores/studio-store';
import { describe as summary, EffectsPanel } from './effects-panel';

const setup = async () => {
	const view = await render(EffectsPanel, {
		providers: [provideBackendApi(withMock(unusedCommands()))],
	});
	await view.fixture.whenStable();
	const settle = () => view.fixture.whenStable();
	return {
		view,
		studio: TestBed.inject(StudioStore),
		click: async (element: HTMLElement) => {
			fireEvent.click(element);
			await settle();
		},
		choose: async (element: HTMLElement, value: string) => {
			fireEvent.change(element, { target: { value } });
			await settle();
		},
	};
};

describe('EffectsPanel', () => {
	it('edits the chosen layer’s one effect, with no stack of them', async () => {
		const { choose, studio } = await setup();
		expect(
			screen.queryByRole('list', { name: 'effects, top first' }),
		).toBeNull();
		expect(screen.queryByRole('button', { name: '+ Effect' })).toBeNull();
		expect(
			screen.queryByRole('combobox', {
				name: 'How the effect lands on the effects beneath it',
			}),
		).toBeNull();
		await choose(
			screen.getByRole('combobox', { name: 'Motion source' }),
			'wave',
		);
		expect(studio.currentEffect()?.ambience.motion.type).toBe('wave');
	});

	it('says when a layer from before holds several, and edits the first', async () => {
		const { studio, view } = await setup();
		const old = single(still('#ff0000'), 'Old');
		studio.open({
			...old,
			layers: old.layers.map((layer) => ({
				...layer,
				effects: [...layer.effects, ...layer.effects],
			})),
		});
		await view.fixture.whenStable();
		expect(screen.getByText(/holds 2 effects/)).toBeVisible();
		expect(studio.currentEffect()?.ambience).toEqual(still('#ff0000'));
	});

	it('follows the layer chosen elsewhere', async () => {
		const { choose, studio, view } = await setup();
		studio.addLayer();
		await view.fixture.whenStable();
		await choose(
			screen.getByRole('combobox', { name: 'Motion source' }),
			'pulse',
		);
		expect(studio.draft().layers[1]?.effects[0]?.ambience.motion.type).toBe(
			'pulse',
		);
		expect(studio.draft().layers[0]?.effects[0]?.ambience.motion.type).not.toBe(
			'pulse',
		);
	});

	it('keeps an effect in time with the tempo, when there is one', async () => {
		const { click, studio, view } = await setup();
		expect(
			screen.queryByRole('switch', { name: 'In time with the tempo' }),
		).toBeNull();

		studio.setTempo(120);
		await view.fixture.whenStable();
		await click(screen.getByRole('switch', { name: 'In time with the tempo' }));

		expect(studio.currentEffect()?.beats).toBe(4);
	});

	it('sums an effect up in a few words', () => {
		expect(
			summary({
				colour: {
					type: 'palette',
					colours: ['#ff0000'],
					turnsPerSecond: 0,
					repeats: 0,
				},
				motion: { type: 'none' },
				brightness: { type: 'fixed', level: 1 },
			} as never),
		).toBe('#ff0000 · still');
	});
});
