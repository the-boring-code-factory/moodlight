import { provideRouter } from '@angular/router';
import {
	mockGroups,
	provideBackendApi,
	unusedCommands,
	withMock,
} from '@moodlight/backend-api';
import {
	applicationConfig,
	type Meta,
	type StoryObj,
} from '@storybook/angular-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { StudioPage } from './studio-page';

const meta: Meta<StudioPage> = {
	// No .mdx beside this one, so Storybook generates the docs page.
	tags: ['autodocs'],
	component: StudioPage,
	title: 'Moodlight / Pages / Studio',
	decorators: [
		applicationConfig({
			providers: [
				provideRouter([]),
				provideBackendApi(
					withMock({
						...unusedCommands(),
						...mockGroups(['XX0000000088'], '#0044ff'),
					}),
				),
			],
		}),
	],
};
export default meta;
type Story = StoryObj<StudioPage>;

/**
 * The desk, and the library in its drawer at the foot: a new effect made
 * there is saved at once and named for it, with no save button anywhere.
 */
export const Composing: Story = {
	name: 'A new effect, from the library',
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(
			await canvas.findByRole('group', {
				name: 'Your devices, where they stand',
			}),
		).toBeVisible();
		await expect(canvas.queryByRole('button', { name: 'Save' })).toBeNull();

		const handle = canvas.getByRole('button', { name: /^Effects/ });
		await userEvent.click(handle);
		await userEvent.click(canvas.getByRole('button', { name: 'New effect' }));
		await waitFor(
			() =>
				expect(
					canvas.getByRole('button', { name: /^Effect 1/ }),
				).toHaveAttribute('aria-current', 'true'),
			{ timeout: 3000 },
		);
		await expect(handle).toHaveTextContent('Effect 1');
	},
};
