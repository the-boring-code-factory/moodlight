import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect } from 'storybook/test';
import { PlaceIcon } from './place-icon';

const meta: Meta<PlaceIcon> = {
	component: PlaceIcon,
	title: 'Moodlight / Components / Place icon',
	render: () => ({
		template: `
			<p style="font-size: 1.5rem; display: flex; gap: 1.5rem">
				<span><place-icon place="studio" /> Effect studio</span>
				<span><place-icon place="backgrounds" /> Background manager</span>
			</p>`,
	}),
};
export default meta;

/** Both, beside the names they stand for, in the text's own colour. */
export const Both: StoryObj<PlaceIcon> = {
	play: async ({ canvasElement }) => {
		const icons = canvasElement.querySelectorAll('place-icon');
		await expect(icons).toHaveLength(2);
		for (const icon of icons) {
			await expect(icon).toHaveAttribute('aria-hidden', 'true');
			await expect(
				icon.querySelector('svg')?.childElementCount,
			).toBeGreaterThan(1);
		}
	},
};
