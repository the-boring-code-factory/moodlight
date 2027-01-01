import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, userEvent, within } from 'storybook/test';
import { Toolbar, type ToolbarAction } from './toolbar';

const ACTIONS: ToolbarAction[] = [
	{ value: 'new', label: 'New', icon: 'M12 5v14M5 12h14' },
	{
		value: 'duplicate',
		label: 'Duplicate',
		icon: 'M8 8h12v12H8zM4 16V4h12',
	},
	{
		value: 'rename',
		label: 'Rename',
		icon: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
		shortcut: 'F2',
	},
	{
		value: 'delete',
		label: 'Delete',
		icon: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
		disabled: true,
	},
	{
		value: 'import',
		label: 'Import',
		icon: 'M12 3v12M7 10l5 5 5-5M5 21h14',
		separated: true,
	},
];

const meta: Meta<Toolbar> = {
	component: Toolbar,
	title: 'UI library / Toolbar',
	args: { actions: ACTIONS, ariaLabel: 'The library' },
};
export default meta;
type Story = StoryObj<Toolbar>;

export const Horizontal: Story = {
	name: 'Toolbar horizontal',
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.tab();
		await expect(canvas.getByRole('button', { name: 'New' })).toHaveFocus();
		await userEvent.keyboard('{ArrowRight}');
		await expect(
			canvas.getByRole('button', { name: 'Duplicate' }),
		).toHaveFocus();
	},
};

export const Vertical: Story = {
	name: 'Toolbar vertical',
	args: { orientation: 'vertical' },
};
