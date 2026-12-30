import {
	provideBackendApi,
	unusedCommands,
	withMock,
} from '@moodlight/backend-api';
import type { Meta, StoryObj } from '@storybook/angular-vite';
import { applicationConfig } from '@storybook/angular-vite';
import { expect, within } from 'storybook/test';
import { DeviceFilter } from './device-filter';

const meta: Meta<DeviceFilter> = {
	component: DeviceFilter,
	title: 'Moodlight / Components / device filter',
	decorators: [
		applicationConfig({
			providers: [
				provideBackendApi(withMock({ ...unusedCommands(), devices: [] })),
			],
		}),
	],
};
export default meta;

/** Nothing found yet: the brands alone, since no kind has anything to hide. */
export const Brands: StoryObj<DeviceFilter> = {
	name: 'Brands only',
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(
			canvas.getByRole('group', { name: 'Brands to look for' }),
		).toBeVisible();
		await expect(
			canvas.queryByRole('group', { name: 'Kinds of device to show' }),
		).not.toBeInTheDocument();
	},
};
