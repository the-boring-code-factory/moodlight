import {
	provideBackendApi,
	unusedCommands,
	withMock,
} from '@moodlight/backend-api';
import {
	applicationConfig,
	type Meta,
	type StoryObj,
} from '@storybook/angular-vite';
import { expect, userEvent, within } from 'storybook/test';
import { EffectsPanel } from './effects-panel';

const meta: Meta<EffectsPanel> = {
	tags: ['autodocs'],
	component: EffectsPanel,
	title: 'Moodlight / Pages / Studio / Effects',
	decorators: [
		applicationConfig({
			providers: [provideBackendApi(withMock(unusedCommands()))],
		}),
	],
	render: () => ({
		template: '<effects-panel style="display: block; max-width: 24rem" />',
	}),
};
export default meta;
type Story = StoryObj<EffectsPanel>;

/**
 * The chosen layer's one effect: the ambience panel straight away, with no
 * stack of effects and no second blend — stacking is done with layers.
 */
export const OneEffect: Story = {
	name: 'The layer’s one effect',
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const motion = await canvas.findByRole('combobox', {
			name: 'Motion source',
		});
		await userEvent.selectOptions(motion, 'wave');
		await expect(motion).toHaveValue('wave');
		await expect(canvas.queryByRole('button', { name: '+ Effect' })).toBeNull();
	},
};
