import { inject, provideAppInitializer } from '@angular/core';
import {
	mockGroups,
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
						...mockGroups(['kbd', 'pad', 'mouse', 'mat']),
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
				provideAppInitializer(() => {
					const app = inject(ApplicationStore);
					return Promise.all([app.getDevices(), app.getGroups()]);
				}),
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
		const bar = canvas.getByRole('group', { name: 'Workspace' });
		const devices = canvas.getByRole('group', { name: 'Devices' });
		await userEvent.click(
			within(bar).getByRole('button', { name: 'Zoom in (+)' }),
		);
		await waitFor(() => expect(desk.getAttribute('viewBox')).not.toBe(before));
		await userEvent.click(
			within(bar).getByRole('button', { name: 'Whole desk (0)' }),
		);
		await waitFor(() => expect(desk.getAttribute('viewBox')).toBe(before));
		await userEvent.click(
			within(devices).getByRole('button', { name: 'Reset the arrangement' }),
		);
		await expect(
			await canvas.findByText('Every device is back in its place by kind.'),
		).toBeVisible();
	},
};

/** The bar's last section takes back the last edit, and names it. */
export const UndoFromTheBar: Story = {
	name: 'A move undone from the bar',
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const history = await canvas.findByRole('group', { name: 'History' });
		const undo = within(history).getByRole('button', { name: 'Undo' });
		const keyboard = await canvas.findByRole('group', {
			name: 'Razer Huntsman Elite',
		});
		const before = keyboard.getAttribute('transform');
		keyboard.focus();
		await userEvent.keyboard('{ArrowRight}{ArrowRight}');
		await waitFor(() =>
			expect(keyboard.getAttribute('transform')).not.toBe(before),
		);
		await waitFor(() =>
			expect(undo).toHaveAttribute(
				'title',
				'Undo Move Razer Huntsman Elite (Ctrl+Z)',
			),
		);
		await userEvent.click(undo);
		await waitFor(() =>
			expect(keyboard.getAttribute('transform')).toBe(before),
		);
		await expect(
			within(history).getByRole('button', { name: 'Redo' }),
		).toBeEnabled();
	},
};

/** The groups' bar over the desk: a group turned off takes its devices away. */
export const ShownByGroup: Story = {
	name: 'Shown group by group',
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const bar = await canvas.findByRole('group', {
			name: 'Groups shown on the desk',
		});
		const group = within(bar).getByRole('checkbox', { name: 'All devices' });
		await expect(group).toBeChecked();
		await expect(
			canvas.getByRole('group', { name: 'Razer Huntsman Elite' }),
		).toBeInTheDocument();

		await userEvent.click(group);
		await expect(
			await canvas.findByText('Turn a group on to see its devices.'),
		).toBeInTheDocument();
		await expect(
			canvas.queryByRole('group', { name: 'Razer Huntsman Elite' }),
		).toBeNull();

		await userEvent.click(group);
		await expect(
			await canvas.findByRole('group', { name: 'Razer Huntsman Elite' }),
		).toBeInTheDocument();
	},
};

/** The menu on a device: hide it, and it stays as a ghost; show all again. */
export const HiddenFromItsMenu: Story = {
	name: 'Hidden from its menu, as a ghost',
	play: async ({ canvasElement }) => {
		localStorage.removeItem('moodlight.deskHidden');
		const canvas = within(canvasElement);
		const mouse = await canvas.findByRole('group', {
			name: 'Razer Basilisk Ultimate',
		});
		mouse.dispatchEvent(
			new MouseEvent('contextmenu', {
				bubbles: true,
				clientX: 200,
				clientY: 200,
				button: 2,
			}),
		);
		const menu = await within(document.body).findByRole('menu', {
			name: 'Razer Basilisk Ultimate',
		});
		await userEvent.click(within(menu).getByRole('menuitem', { name: 'Hide' }));
		await waitFor(() =>
			expect(mouse).toHaveAttribute('aria-roledescription', 'hidden device'),
		);
		await expect(mouse).toHaveClass('desk-view__device--ghost');

		mouse.dispatchEvent(
			new MouseEvent('contextmenu', {
				bubbles: true,
				clientX: 200,
				clientY: 200,
				button: 2,
			}),
		);
		const again = await within(document.body).findByRole('menu');
		await userEvent.click(
			within(again).getByRole('menuitem', { name: 'Show all' }),
		);
		await waitFor(() =>
			expect(mouse).toHaveAttribute('aria-roledescription', 'movable device'),
		);
	},
};

/** The empty desk's menu: every element shown, then none, for the layer. */
export const SelectAllFromTheDesk: Story = {
	name: 'Every element selected from the desk’s menu, then none',
	args: {
		selection: { devices: {}, shapes: {}, otherwise: false },
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const desk = canvas.getByRole('group', {
			name: 'Your devices, where they stand',
		});
		await canvas.findByRole('group', { name: 'Razer Huntsman Elite' });
		desk.dispatchEvent(
			new MouseEvent('contextmenu', {
				bubbles: true,
				clientX: 20,
				clientY: 20,
				button: 2,
			}),
		);
		const menu = await within(document.body).findByRole('menu', {
			name: 'The desk',
		});
		await expect(
			within(menu).getByRole('menuitem', { name: /Select all/ }),
		).toBeEnabled();
		await expect(
			within(menu).getByRole('menuitem', { name: /Select none/ }),
		).toBeInTheDocument();
	},
};

/** The device's menu, then its "Select" sub-menu, opened. */
async function groupsOffered(
	canvasElement: HTMLElement,
	name: string,
): Promise<HTMLElement> {
	localStorage.removeItem('moodlight.deskHidden');
	const canvas = within(canvasElement);
	const page = within(document.body);
	const device = await canvas.findByRole('group', { name });
	device.dispatchEvent(
		new MouseEvent('contextmenu', {
			bubbles: true,
			clientX: 200,
			clientY: 200,
			button: 2,
		}),
	);
	const menu = await page.findByRole('menu', { name });
	// A bare click, without the pointer travelling there first: travelling
	// already opens it, and the click would close it again. The keyboard path
	// (menu key, arrows, →) is checked in the app itself.
	within(menu)
		.getByRole('menuitem', { name: /^Select/ })
		.click();
	const every = await page.findByRole('menuitem', { name: 'Every element' });
	return every.closest('[role="menu"]') as HTMLElement;
}

/** A keyboard's menu offers its rows and its numpad to pick. */
export const KeyboardGroups: Story = {
	name: 'A keyboard’s groups, in its menu',
	args: { selection: { devices: {}, shapes: {}, otherwise: false } },
	play: async ({ canvasElement }) => {
		const offered = within(
			await groupsOffered(canvasElement, 'Razer Huntsman Elite'),
		);
		await expect(
			offered.getByRole('menuitem', { name: 'Numpad' }),
		).toBeInTheDocument();
		await expect(
			offered.getByRole('menuitem', { name: 'Row 1' }),
		).toBeInTheDocument();
	},
};

/** A mouse's menu offers its sides — never a row. */
export const MouseGroups: Story = {
	name: 'A mouse’s groups, in its menu',
	args: { selection: { devices: {}, shapes: {}, otherwise: false } },
	play: async ({ canvasElement }) => {
		const offered = within(
			await groupsOffered(canvasElement, 'Razer Basilisk Ultimate'),
		);
		await expect(
			offered.getByRole('menuitem', { name: 'Left side' }),
		).toBeInTheDocument();
		await expect(offered.queryByRole('menuitem', { name: /Row/ })).toBeNull();
	},
};
