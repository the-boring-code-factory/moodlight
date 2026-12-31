import { inject, provideAppInitializer } from '@angular/core';
import {
	mockStudio,
	provideBackendApi,
	single,
	still,
	unusedCommands,
	withMock,
} from '@moodlight/backend-api';
import {
	applicationConfig,
	type Meta,
	type StoryObj,
} from '@storybook/angular-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { ApplicationStore } from '../../stores/application-store';
import { DeskView } from './desk-view';

const meta: Meta<DeskView> = {
	tags: ['autodocs'],
	component: DeskView,
	title: 'Moodlight / Components / Desk',
	args: { composition: single(still('#ff5500')), frozenAt: 0 },
	decorators: [
		applicationConfig({
			providers: [
				provideBackendApi(
					withMock({
						...unusedCommands(),
						...mockStudio(),
						devices: [
							{
								serial: 'kbd',
								kind: 'keyboard',
								vendor_id: 0x1532,
								product_id: 0x226,
								name: 'Razer Huntsman Elite',
							},
							{
								serial: 'pad',
								kind: 'keyboard',
								vendor_id: 0x1532,
								product_id: 0x22b,
								name: 'Razer Tartarus V2',
							},
							{
								serial: 'mouse',
								kind: 'mouse',
								vendor_id: 0x1532,
								product_id: 0x86,
								name: 'Razer Basilisk Ultimate',
							},
							{
								serial: 'mat',
								kind: 'mousemat',
								vendor_id: 0x1532,
								product_id: 0xc02,
								name: 'Razer Goliathus Extended',
							},
						],
					}),
				),
				// The desk shows what the application found: find it first.
				provideAppInitializer(() => inject(ApplicationStore).getDevices()),
			],
		}),
	],
};
export default meta;
type Story = StoryObj<DeskView>;

/** A keyboard, a keypad and a mouse on a mat, placed by kind and lit. */
export const Placed: Story = {
	name: 'Placed by kind, and lit',
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const desk = canvas.getByRole('group', {
			name: 'Your devices, where they stand',
		});
		const keyboard = await within(desk).findByRole('group', {
			name: 'Razer Huntsman Elite',
		});
		const mouse = within(desk).getByRole('group', {
			name: 'Razer Basilisk Ultimate',
		});
		// The mouse to the right of the keyboard.
		await expect(mouse.getBoundingClientRect().left).toBeGreaterThan(
			keyboard.getBoundingClientRect().right - 1,
		);
		// Lit by the composition, key by key.
		await expect(keyboard.querySelector('.desk-view__led')).toHaveAttribute(
			'fill',
			'#ff5500',
		);
	},
};

/** Moved and turned without a pointer: the arrows, then R. */
export const MovedFromTheKeyboard: Story = {
	name: 'Moved and turned from the keyboard',
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const mouse = await canvas.findByRole('group', {
			name: 'Razer Basilisk Ultimate',
		});
		const before = mouse.getBoundingClientRect().left;
		mouse.focus();
		await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
		await waitFor(() =>
			expect(mouse.getBoundingClientRect().left).toBeGreaterThan(before),
		);
		await userEvent.keyboard('r');
		await expect(
			await canvas.findByText('Razer Basilisk Ultimate turned to 15°.'),
		).toBeVisible();
	},
};

/** The view's actions sit on the floating bar, named on hover. */
export const ViewActions: Story = {
	name: 'Zoomed from the bar, and reset',
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const desk = canvas.getByRole('group', {
			name: 'Your devices, where they stand',
		});
		const before = desk.getAttribute('viewBox');
		const bar = canvas.getByRole('toolbar', { name: 'View' });
		await userEvent.click(
			within(bar).getByRole('button', { name: 'Zoom in (+)' }),
		);
		await waitFor(() => expect(desk.getAttribute('viewBox')).not.toBe(before));
		await userEvent.click(
			within(bar).getByRole('button', { name: 'Whole desk (0)' }),
		);
		await waitFor(() => expect(desk.getAttribute('viewBox')).toBe(before));
		await userEvent.click(
			within(bar).getByRole('button', { name: 'Reset the arrangement' }),
		);
		await expect(
			await canvas.findByText('Every device is back in its place by kind.'),
		).toBeVisible();
	},
};
