import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, within } from 'storybook/test';
import { AboutPanel } from './about-panel';

const meta: Meta<AboutPanel> = {
	// No .mdx beside this one, so Storybook generates the docs page.
	tags: ['autodocs'],
	component: AboutPanel,
	title: 'Synapse application / Components / about panel',
};
export default meta;

type Story = StoryObj<AboutPanel>;

export const Default: Story = {
	name: 'About panel',
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		await expect(
			canvas.getByRole('link', { name: /the-boring-code-factory\/moodlight/ }),
		).toHaveAttribute('rel', expect.stringContaining('noopener'));
		// No version given, so none is claimed.
		await expect(canvas.queryByText(/Version/)).not.toBeInTheDocument();
	},
};

/** With the version the binary reports. */
export const WithVersion: Story = {
	name: 'With a version',
	args: { version: '0.1.0' },
};
