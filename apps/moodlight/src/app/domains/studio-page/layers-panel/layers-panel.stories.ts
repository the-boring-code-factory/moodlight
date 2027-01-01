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
import { LayersPanel } from './layers-panel';

const meta: Meta<LayersPanel> = {
	tags: ['autodocs'],
	component: LayersPanel,
	title: 'Moodlight / Pages / Studio / Layers',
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
				// The element groups are the desk's: find its devices, and the
				// groups that show them, first.
				provideAppInitializer(() => {
					const app = inject(ApplicationStore);
					return Promise.all([app.getDevices(), app.getGroups()]);
				}),
			],
		}),
	],
	render: () => ({
		template: '<layers-panel style="display: block; max-width: 20rem" />',
	}),
};
export default meta;
type Story = StoryObj<LayersPanel>;

/** A new layer, added on top and chosen, then renamed where it is listed. */
export const RenamedInPlace: Story = {
	name: 'A layer added, then renamed in place',
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(
			await canvas.findByRole('button', { name: '+ Layer' }),
		);
		await expect(
			await canvas.findByRole('button', { name: /^Layer 2\s+0 elements/ }),
		).toHaveAttribute('aria-current', 'true');

		await userEvent.dblClick(
			canvas.getByRole('button', { name: /^Layer 2\s+0 elements/ }),
		);
		const field = await canvas.findByRole('textbox', {
			name: 'Name of layer 2',
		});
		await userEvent.clear(field);
		await userEvent.type(field, 'Numpad glow{Enter}');
		await expect(
			await canvas.findByRole('button', { name: /^Numpad glow/ }),
		).toBeVisible();
	},
};
