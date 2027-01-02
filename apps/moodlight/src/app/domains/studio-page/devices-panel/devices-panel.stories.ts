import { inject, provideAppInitializer } from '@angular/core';
import {
	mockGroups,
	mockStudio,
	provideBackendApi,
	unusedCommands,
	withMock,
} from '@moodlight/backend-api';
import {
	applicationConfig,
	type Meta,
	type StoryObj,
} from '@storybook/angular-vite';
import { expect, userEvent, within } from 'storybook/test';
import { ApplicationStore } from '../../../core/stores/application-store';
import { DevicesPanel } from './devices-panel';

const meta: Meta<DevicesPanel> = {
	tags: ['autodocs'],
	component: DevicesPanel,
	title: 'Moodlight / Pages / Studio / Devices',
	decorators: [
		applicationConfig({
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
				provideAppInitializer(() => {
					const app = inject(ApplicationStore);
					return Promise.all([app.getDevices(), app.getGroups()]);
				}),
			],
		}),
	],
	render: () => ({
		template: '<devices-panel style="display: block; max-width: 20rem" />',
	}),
};
export default meta;
type Story = StoryObj<DevicesPanel>;

/** The mouse hidden from its eye: its line fades, its eye is crossed. */
export const OneHidden: Story = {
	name: 'A device hidden from its eye',
	play: async ({ canvasElement }) => {
		localStorage.removeItem('moodlight.deskHidden');
		const canvas = within(canvasElement);
		const eye = await canvas.findByRole('button', {
			name: 'Show Razer Basilisk Ultimate',
		});
		await expect(eye).toHaveAttribute('aria-pressed', 'true');
		await userEvent.click(eye);
		await expect(eye).toHaveAttribute('aria-pressed', 'false');
	},
};
