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
import { DevicesPanel } from './devices-panel';

const setup = async () => {
	const view = await render(DevicesPanel, {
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
	const app = TestBed.inject(ApplicationStore);
	await Promise.all([app.getDevices(), app.getGroups()]);
	await view.fixture.whenStable();
	return {
		desk: TestBed.inject(DeskStore),
		click: async (element: HTMLElement) => {
			fireEvent.click(element);
			await view.fixture.whenStable();
		},
		settle: () => view.fixture.whenStable(),
	};
};

describe('DevicesPanel', () => {
	afterEach(() => localStorage.clear());

	it('lists the devices of each group turned on, each with its eye', async () => {
		await setup();

		const group = screen.getByRole('region', { name: 'All devices' });
		expect(
			within(group)
				.getAllByRole('listitem')
				.map((item) => item.textContent?.replace(/\s+/g, ' ').trim()),
		).toEqual([
			'Razer Huntsman Elite keyboard',
			'Razer Basilisk Ultimate mouse',
		]);
		expect(
			screen.getByRole('button', { name: 'Show Razer Huntsman Elite' }),
		).toHaveAttribute('aria-pressed', 'true');
	});

	it('hides a device, then the whole group, and shows them again', async () => {
		const { desk, click } = await setup();
		const visible = () => desk.visible().map(({ device }) => device.id);

		await click(
			screen.getByRole('button', { name: 'Show Razer Huntsman Elite' }),
		);
		expect(visible()).toEqual(['mouse']);

		const group = screen.getByRole('button', {
			name: 'Show the group All devices',
		});
		// Something of it still shows: the group's eye hides the rest.
		await click(group);
		expect(visible()).toEqual([]);
		expect(group).toHaveAttribute('aria-pressed', 'false');

		await click(group);
		expect(visible()).toEqual(['kbd', 'mouse']);
	});

	it('lists nothing for a group turned off over the desk', async () => {
		const { desk, settle } = await setup();
		desk.showGroups([]);
		await settle();

		expect(screen.queryByRole('region')).toBeNull();
		expect(
			screen.getByText(
				'Turn a group on over the desk to see its devices here.',
			),
		).toBeVisible();
	});
});
