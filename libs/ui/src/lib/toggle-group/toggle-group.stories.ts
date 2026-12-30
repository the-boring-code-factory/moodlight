import type { Meta, StoryObj } from '@storybook/angular-vite';
import { componentWrapperDecorator } from '@storybook/angular-vite';
import { expect, userEvent, within } from 'storybook/test';
import { ToggleGroup, type ToggleGroupOption } from './toggle-group';

const SHAPES: ToggleGroupOption[] = [
	{
		value: 'circle',
		label: 'Circles',
		icon: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18',
	},
	{ value: 'square', label: 'Squares', icon: 'M4 4h16v16H4z' },
	{ value: 'triangle', label: 'Triangles', icon: 'M12 3l9 17H3z' },
	{
		value: 'star',
		label: 'Stars — not available',
		icon: 'M12 3l2.6 6 6.4.6-4.9 4.3 1.5 6.4L12 17l-5.6 3.3 1.5-6.4L3 9.6l6.4-.6z',
		disabled: true,
	},
];

const meta: Meta<ToggleGroup> = {
	component: ToggleGroup,
	title: 'UI library / Toggle group',
	args: { options: SHAPES, value: ['circle', 'triangle'], ariaLabel: 'Shapes' },
	decorators: [
		componentWrapperDecorator(
			(story) => `<div style="padding:1.5rem">${story}</div>`,
		),
	],
};

export default meta;
type Story = StoryObj<ToggleGroup>;

export const Default: Story = {
	name: 'Toggle group',
	render: (args) => ({
		props: args,
		template:
			'<syn-toggle-group [options]="options" [(value)]="value" [ariaLabel]="ariaLabel" />',
	}),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		await expect(canvas.getByRole('group', { name: 'Shapes' })).toBeVisible();
		const square = canvas.getByRole('checkbox', { name: 'Squares' });
		await expect(square).not.toBeChecked();
		await userEvent.click(square);
		await expect(square).toBeChecked();
		await expect(
			canvas.getByRole('checkbox', { name: 'Stars — not available' }),
		).toBeDisabled();
	},
};

/** Labels instead of icons, for when there is no picture to draw. */
export const Text: Story = {
	name: 'Text labels',
	args: {
		options: SHAPES.map((option) => ({ ...option, icon: undefined })),
	},
};
