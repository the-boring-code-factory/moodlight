import { TestBed } from '@angular/core/testing';
import {
	mockGroups,
	mockStudio,
	provideBackendApi,
	unusedCommands,
	withMock,
} from '@moodlight/backend-api';
import { fireEvent, render, screen, within } from '@testing-library/angular';
import { ApplicationStore } from '../../../core/stores/application-store';
import { DeskStore } from '../../../core/stores/desk-store';
import { StudioStore } from '../../../core/stores/studio-store';
import { LayersPanel } from './layers-panel';

const setup = async () => {
	const view = await render(LayersPanel, {
		providers: [
			provideBackendApi(
				withMock({
					...unusedCommands(),
					...mockStudio(),
					...mockGroups(['kbd', 'mouse']),
					devices: [
						{
							serial: 'kbd',
							kind: 'keyboard',
							vendor_id: 0x1532,
							product_id: 0x226,
							name: 'Razer Huntsman Elite',
						},
						{
							serial: 'mouse',
							kind: 'mouse',
							vendor_id: 0x1532,
							product_id: 0x86,
							name: 'Razer Basilisk Ultimate',
						},
					],
				}),
			),
		],
	});
	await TestBed.inject(ApplicationStore).getDevices();
	await TestBed.inject(ApplicationStore).getGroups();
	await TestBed.inject(DeskStore).load();
	await view.fixture.whenStable();
	const settle = () => view.fixture.whenStable();
	return {
		settle,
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

/** Each layer's line, top first: its name and what it holds. */
const lines = () =>
	within(screen.getByRole('list', { name: 'layers, top first' }))
		.getAllByRole('listitem')
		.map(
			(item) =>
				item
					.querySelector('.stack-list__name')
					?.textContent?.replace(/\s+/g, ' ')
					.trim()
					.split(' · ')[0],
		);

/** Opens a layer's menu, as a right click does. */
const menuOf = async (name: RegExp, settle: () => Promise<unknown>) => {
	fireEvent.contextMenu(screen.getByRole('button', { name }));
	await settle();
	return screen.getByRole('menu');
};

describe('LayersPanel', () => {
	it('lists the layers top first, each with what it covers', async () => {
		await setup();
		// The keyboard's 103 keys and the mouse's 14 LEDs.
		expect(lines()).toEqual(['Ambience 117 elements']);
	});

	it('starts a new layer on top, chosen, covering nothing yet', async () => {
		const { click, studio } = await setup();
		await click(screen.getByRole('button', { name: '+ Layer' }));

		expect(lines()).toEqual(['Layer 2 0 elements', 'Ambience 117 elements']);
		expect(studio.layer()).toBe(1);
		expect(screen.getByRole('button', { name: /^Layer 2/ })).toHaveAttribute(
			'aria-current',
			'true',
		);
	});

	it('renames a layer where it is listed: F2, typed, Enter', async () => {
		const { click, studio, settle } = await setup();
		await click(screen.getByRole('button', { name: '+ Layer' }));

		fireEvent.keyDown(screen.getByRole('button', { name: /^Layer 2/ }), {
			key: 'F2',
		});
		await settle();
		const field = screen.getByRole('textbox', { name: 'Name of layer 2' });
		fireEvent.input(field, { target: { value: 'Numpad glow' } });
		fireEvent.keyDown(field, { key: 'Enter' });
		await settle();

		expect(studio.currentLayer()?.name).toBe('Numpad glow');
		expect(lines()[0]).toBe('Numpad glow 0 elements');
	});

	it('keeps the old name on Escape, and on an empty one', async () => {
		const { studio, settle } = await setup();
		const name = screen.getByRole('button', { name: /^Ambience/ });

		fireEvent.dblClick(name);
		await settle();
		const field = screen.getByRole('textbox', { name: 'Name of layer 1' });
		fireEvent.input(field, { target: { value: 'Base' } });
		fireEvent.keyDown(field, { key: 'Escape' });
		await settle();
		expect(studio.currentLayer()?.name).toBe('Ambience');

		fireEvent.dblClick(screen.getByRole('button', { name: /^Ambience/ }));
		await settle();
		const again = screen.getByRole('textbox', { name: 'Name of layer 1' });
		fireEvent.input(again, { target: { value: '   ' } });
		fireEvent.blur(again);
		await settle();
		expect(studio.currentLayer()?.name).toBe('Ambience');
	});

	it('shows the chosen layer’s selection when another is chosen', async () => {
		const { click, studio } = await setup();
		await click(screen.getByRole('button', { name: '+ Layer' }));
		await click(screen.getByRole('button', { name: /^Ambience/ }));

		expect(studio.layer()).toBe(0);
		expect(screen.getByRole('button', { name: /^Ambience/ })).toHaveAttribute(
			'aria-current',
			'true',
		);
	});

	it('unfolds how a layer lands on a click, and folds it on the next', async () => {
		const { click, choose, studio } = await setup();
		const name = screen.getByRole('button', { name: /^Ambience/ });
		expect(name).toHaveAttribute('aria-expanded', 'false');
		expect(screen.queryByRole('slider', { name: 'Layer opacity' })).toBeNull();

		await click(name);
		expect(name).toHaveAttribute('aria-expanded', 'true');
		await choose(
			screen.getByRole('combobox', {
				name: 'How the layer lands on what is beneath',
			}),
			'add',
		);
		expect(studio.currentLayer()?.blend).toBe('add');
		fireEvent.input(screen.getByRole('slider', { name: 'Layer opacity' }), {
			target: { value: '40' },
		});
		expect(studio.currentLayer()?.opacity).toBe(0.4);

		await click(name);
		expect(name).toHaveAttribute('aria-expanded', 'false');
		expect(screen.queryByRole('slider', { name: 'Layer opacity' })).toBeNull();
	});

	it('unfolds another layer as it is chosen', async () => {
		const { click, studio, settle } = await setup();
		studio.addLayer();
		await settle();
		await click(screen.getByRole('button', { name: /^Ambience/ }));
		expect(studio.layer()).toBe(0);
		expect(
			screen.getByRole('group', { name: 'How Ambience lands' }),
		).toBeVisible();
	});

	it('says in each line what the layer does where it lands', async () => {
		await setup();
		expect(
			screen.getByRole('button', { name: /^Ambience/ }).textContent,
		).toMatch(/117 elements · .+/);
	});

	it('duplicates a layer from its menu, the copy chosen above it', async () => {
		const { settle, studio } = await setup();
		const menu = await menuOf(/^Ambience/, settle);
		fireEvent.click(within(menu).getByRole('menuitem', { name: /Duplicate/ }));
		await settle();
		expect(lines()).toEqual([
			'Ambience copy 117 elements',
			'Ambience 117 elements',
		]);
		expect(studio.layer()).toBe(1);
	});

	it('hides, moves, clears and removes a layer from its menu', async () => {
		const { settle, studio } = await setup();
		studio.addLayer();
		await settle();

		let menu = await menuOf(/^Ambience/, settle);
		expect(
			within(menu).getByRole('menuitem', { name: 'Move down' }),
		).toHaveAttribute('aria-disabled', 'true');
		expect(
			within(menu).getByRole('menuitem', { name: 'Clear selection' }),
		).not.toHaveAttribute('aria-disabled', 'true');
		fireEvent.click(within(menu).getByRole('menuitem', { name: 'Hide' }));
		await settle();
		expect(studio.draft().layers[0]?.visible).toBe(false);

		menu = await menuOf(/^Ambience/, settle);
		fireEvent.click(within(menu).getByRole('menuitem', { name: 'Move up' }));
		await settle();
		expect(lines()).toEqual(['Ambience 117 elements', 'Layer 2 0 elements']);

		menu = await menuOf(/^Ambience/, settle);
		fireEvent.click(
			within(menu).getByRole('menuitem', { name: 'Clear selection' }),
		);
		await settle();
		expect(lines()[0]).toBe('Ambience 0 elements');

		menu = await menuOf(/^Ambience/, settle);
		fireEvent.click(within(menu).getByRole('menuitem', { name: 'Remove' }));
		await settle();
		expect(lines()).toEqual(['Layer 2 0 elements']);
	});
});
