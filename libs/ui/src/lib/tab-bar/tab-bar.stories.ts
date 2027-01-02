import type { Meta, StoryObj } from '@storybook/angular-vite';
import { componentWrapperDecorator } from '@storybook/angular-vite';
import { expect, userEvent, within } from 'storybook/test';
import { TabBar, type TabBarOption } from './tab-bar';

const TABS: TabBarOption[] = [
	{ value: 'devices', label: 'Devices' },
	{ value: 'layers', label: 'Layers' },
];

const meta: Meta<TabBar> = {
	component: TabBar,
	title: 'UI library / Tab bar',
	args: { options: TABS, ariaLabel: 'Side panels', idPrefix: 'side' },
	decorators: [
		componentWrapperDecorator(
			(story) => `<div style="padding:1.5rem; max-width: 24rem">${story}</div>`,
		),
	],
};

export default meta;
type Story = StoryObj<TabBar>;

export const Default: Story = {
	name: 'Tab bar',
	render: (args) => ({
		props: args,
		template:
			'<syn-tab-bar [options]="options" [ariaLabel]="ariaLabel" [idPrefix]="idPrefix" />',
	}),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const devices = canvas.getByRole('tab', { name: 'Devices' });
		const layers = canvas.getByRole('tab', { name: 'Layers' });
		await expect(devices).toHaveAttribute('aria-selected', 'true');

		devices.focus();
		await userEvent.keyboard('{ArrowRight}');
		await expect(layers).toHaveAttribute('aria-selected', 'true');
		await expect(layers).toHaveFocus();
	},
};
