import { TestBed } from '@angular/core/testing';
import {
	provideBackendApi,
	unusedCommands,
	withMock,
} from '@moodlight/backend-api';
import { render, screen } from '@testing-library/angular';
import { ApplicationStore } from '../../stores/application-store';
import { DeviceFilter } from './device-filter';

const setup = async () => {
	const view = await render(DeviceFilter, {
		providers: [
			provideBackendApi(
				withMock({
					...unusedCommands(),
					devices: [
						{
							serial: 'XX0000000001',
							product_id: 1,
							vendor_id: 2,
							kind: 'mouse',
							name: 'Test mouse',
						},
						{
							serial: 'XX0000000002',
							product_id: 3,
							vendor_id: 2,
							kind: 'keyboard',
							name: 'Test keyboard',
						},
					],
					// The mouse waits; a keyboard is found but sits in a group,
					// so the tray holds no keyboard to hide.
					groups: [],
					unassigned_participants: ['XX0000000001'],
					wiz_bulbs: [
						{
							participant: 'wiz-a8bb50000001',
							name: 'WiZ_000001',
							address: '192.168.1.74',
							module: 'ESP01_SHRGB1C_31',
							firmware: '1.35.0',
							colour: true,
						},
					],
				}),
			),
		],
	});
	const store = TestBed.inject(ApplicationStore);
	await store.getDevices();
	await store.getDiscovered();
	await store.getGroups();
	view.fixture.detectChanges();
	return { ...view, store };
};

const chip = (name: string) => screen.getByRole('checkbox', { name });

describe('DeviceFilter', () => {
	beforeEach(() => localStorage.clear());

	it('offers every brand, Govee shown but out of reach', async () => {
		await setup();

		expect(chip('Razer')).toBeChecked();
		expect(chip('Twinkly')).toBeChecked();
		expect(chip('WiZ')).toBeChecked();
		expect(chip('Govee')).toBeDisabled();
	});

	it('stops looking for a brand, and its tiles go at once', async () => {
		// The cost of forgetting is a network sweep the user asked not to
		// happen, on every launch.
		const { fixture, store } = await setup();

		chip('Twinkly').click();
		fixture.detectChanges();

		expect(store.sources().twinkly).toBe(false);
		chip('WiZ').click();
		await fixture.whenStable();
		fixture.detectChanges();
		// Not at the next sweep, fifteen seconds on: now.
		expect(store.bulbs()).toEqual([]);
		expect(
			screen.queryByRole('checkbox', { name: 'Show bulbs' }),
		).not.toBeInTheDocument();
		expect(chip('Twinkly')).not.toBeChecked();
		expect(localStorage.getItem('moodlight.sources')).toContain(
			'"twinkly":false',
		);
	});

	it('offers only the kinds that are waiting', async () => {
		await setup();

		expect(chip('Show mice')).toBeChecked();
		expect(chip('Show bulbs')).toBeChecked();
		expect(
			screen.queryByRole('checkbox', { name: 'Show keyboards' }),
		).not.toBeInTheDocument();
	});

	it('hides a kind, and remembers it', async () => {
		const { fixture, store } = await setup();

		chip('Show bulbs').click();
		fixture.detectChanges();

		expect(store.hiddenKinds()).toEqual(['bulb']);
		expect(chip('Show bulbs')).not.toBeChecked();
		expect(localStorage.getItem('moodlight.hidden-kinds')).toBe('["bulb"]');
	});
});
