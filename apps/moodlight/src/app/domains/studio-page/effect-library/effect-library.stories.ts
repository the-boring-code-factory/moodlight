import { single, still } from '@moodlight/backend-api';
import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, userEvent, within } from 'storybook/test';
import { EffectLibrary } from './effect-library';

const night = { ...single(still('#0044ff'), 'Night desk'), id: 'night' };
const dawn = { ...single(still('#ffaa00'), 'Dawn'), id: 'dawn' };
const forest = { ...single(still('#00aa44'), 'Forest'), id: 'forest' };

const meta: Meta<EffectLibrary> = {
	component: EffectLibrary,
	title: 'Moodlight / Pages / Studio / Effect library',
	args: {
		library: [night, dawn, forest],
		openId: 'night',
		followers: { night: ['Desk', 'Shelf'] },
		status: 'Desk, Shelf follow Night desk.',
	},
	// Fixed at the foot of the frame, as it is at the foot of the screen.
	render: (args) => ({
		props: args,
		template: `<div style="block-size: 24rem"></div>
			<effect-library [library]="library" [openId]="openId"
				[followers]="followers" [status]="status" />`,
	}),
};
export default meta;
type Story = StoryObj<EffectLibrary>;

/** Down: only the handle, naming what is open. */
export const Down: Story = {
	play: async ({ canvasElement }) => {
		const handle = within(canvasElement).getByRole('button', {
			name: /^Effects/,
		});
		await expect(handle).toHaveTextContent('Night desk');
		await expect(handle).toHaveAttribute('aria-expanded', 'false');
	},
};

/** Up: the row of effects, drawn running, the open one marked. */
export const Up: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(canvas.getByRole('button', { name: /^Effects/ }));
		const row = await canvas.findByRole('list', { name: 'Effects' });
		await expect(within(row).getAllByRole('button')).toHaveLength(3);
		await expect(
			within(row).getByRole('button', { name: /^Night desk/ }),
		).toHaveAttribute('aria-current', 'true');
	},
};

/** A right click on a card: what the toolbar does, done to that effect. */
export const CardMenu: Story = {
	name: 'A card’s menu',
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(canvas.getByRole('button', { name: /^Effects/ }));
		const dawnCard = canvas.getByRole('button', { name: /^Dawn/ });
		dawnCard.dispatchEvent(
			new MouseEvent('contextmenu', {
				bubbles: true,
				cancelable: true,
				clientX: 40,
				clientY: 40,
			}),
		);
		const menu = await within(document.body).findByRole('menu', {
			name: 'Dawn',
		});
		const items = within(menu).getAllByRole('menuitem');
		await expect(items.map((item) => item.textContent?.trim())).toEqual([
			'Open',
			'Duplicate',
			'Rename F2',
			'Delete Delete',
			'Export this effect',
		]);
		// Rename puts the name field on that card, though it is not the open one.
		await userEvent.click(
			within(menu).getByRole('menuitem', { name: /Rename/ }),
		);
		await expect(
			await canvas.findByRole('textbox', { name: 'Name of Dawn' }),
		).toBeInTheDocument();
	},
};
