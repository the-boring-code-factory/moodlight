import {
	builtInEffects,
	type Device,
	single,
	still,
} from '@moodlight/backend-api';
import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, within } from 'storybook/test';
import { drawingOf } from '../../models/desk-drawing';
import { arrange } from '../../models/desk-layout';
import { DeskThumbnail } from './desk-thumbnail';

const device = (kind: Device['kind'], id: string): Device => ({
	__type: 'device',
	kind,
	id,
	name: id,
	visual: '',
});

const desk = arrange(
	[
		device('keyboard', 'kbd'),
		device('mouse', 'mouse'),
		device('mousemat', 'mat'),
		device('strip', 'twinkly'),
		device('bulb', 'bulb-1'),
		device('bulb', 'bulb-2'),
	].flatMap((each) => {
		const drawing = drawingOf(each);
		return drawing ? [{ device: each, drawing }] : [];
	}),
	[],
);

/** The library's Lagoon: a wave of blues that moves. */
const lagoon = builtInEffects().find(({ id }) => id === 'built-in-lagoon');

const meta: Meta<DeskThumbnail> = {
	component: DeskThumbnail,
	title: 'Moodlight / Components / Desk thumbnail',
	args: { placed: desk, composition: single(still('#ff5500')) },
	render: (args) => ({
		props: args,
		template:
			'<desk-thumbnail style="inline-size: 20rem" [placed]="placed" [composition]="composition" [running]="running" ariaLabel="Sunset" />',
	}),
};
export default meta;

type Story = StoryObj<DeskThumbnail>;

export const Still: Story = {
	name: 'Desk thumbnail, still',
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByRole('img', { name: 'Sunset' }),
		).toBeVisible();
	},
};

export const Running: Story = {
	name: 'Desk thumbnail, running',
	args: { composition: lagoon, running: true },
};

export const Dark: Story = {
	name: 'Desk thumbnail, nothing composed',
	args: { composition: null },
};
