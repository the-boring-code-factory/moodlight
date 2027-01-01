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

/** The bar and the desk: the composition named, then saved. */
export const Composing: Story = {
	name: 'Naming it: saved as it is typed',
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(
			await canvas.findByRole('group', {
				name: 'Your devices, where they stand',
			}),
		).toBeVisible();

		await userEvent.type(
			canvas.getByRole('textbox', { name: 'Name' }),
			'Night desk',
		);
		// No save button: the name is kept as it is typed, and the library
		// offers it to open.
		await expect(canvas.queryByRole('button', { name: 'Save' })).toBeNull();
		await waitFor(
			() =>
				expect(
					canvas.getByRole('option', { name: 'Night desk' }),
				).toBeInTheDocument(),
			{ timeout: 3000 },
		);
	},
};
