import type { Meta, StoryObj } from '@storybook/angular-vite';
import { ZoneLightingPanel } from './zone-lighting-panel';

const meta: Meta<ZoneLightingPanel> = {
	// No .mdx beside this one, so Storybook generates the docs page.
	tags: ['autodocs'],
	component: ZoneLightingPanel,
	title: 'Moodlight / Components / zone lighting panel',
};

export default meta;
type Story = StoryObj<ZoneLightingPanel>;

export const AlienwareKeyboard: Story = {
	args: {
		zones: [
			{ id: 'keyboard-left', label: 'Keyboard, left', color: '#ffffff' },
			{ id: 'keyboard-centre', label: 'Keyboard, centre', color: '#ffffff' },
			{ id: 'keyboard-right', label: 'Keyboard, right', color: '#ffffff' },
			{ id: 'numpad', label: 'Numpad', color: '#ff0000' },
		],
	},
};

/** Before the controller's answer has arrived. */
export const NoZonesYet: Story = {
	args: { zones: [] },
};
