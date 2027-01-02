import { Component, inject } from '@angular/core';
import { moduleMetadata } from '@storybook/angular-vite';
import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { Walkthroughs } from './walkthrough';
import { WalkthroughAnchor } from './walkthrough-anchor';
import { memoryOf, WALKTHROUGH_MEMORY } from './walkthrough-memory';
import type { Walkthrough } from './walkthrough-model';

const page: Walkthrough = {
	id: 'story',
	version: 1,
	label: 'A page',
	steps: [
		{
			anchor: 'tools',
			title: 'Tools',
			body: 'The tools, each with the letter that picks it.',
			placement: 'end',
		},
		{
			anchor: 'canvas',
			title: 'The canvas',
			body: 'Where the work is. The card moves to whichever side has room.',
		},
		{
			anchor: 'missing',
			title: 'Not on this page',
			body: 'Passed over: its anchor is nowhere.',
		},
		{
			anchor: 'panel',
			title: 'The panel',
			body: 'Settings for what is chosen.',
			placement: 'start',
		},
	],
};

/** A page with three parts to present, and a button that starts it. */
@Component({
	selector: 'syn-walkthrough-story-host',
	imports: [WalkthroughAnchor],
	template: `
		<div style="display: grid; grid-template-columns: 4rem 1fr 14rem; gap: 1rem; block-size: 24rem">
			<nav synWalkthroughAnchor="tools" style="border: 1px dashed currentColor; border-radius: 0.5rem"></nav>
			<main synWalkthroughAnchor="canvas" style="border: 1px dashed currentColor; border-radius: 0.5rem; padding: 1rem">
				<button type="button" (click)="start()">Show me around</button>
			</main>
			<aside synWalkthroughAnchor="panel" style="border: 1px dashed currentColor; border-radius: 0.5rem"></aside>
		</div>
	`,
})
class WalkthroughStoryHost {
	readonly #walkthroughs = inject(Walkthroughs);
	start(): void {
		void this.#walkthroughs.start(page);
	}
}

const meta: Meta = {
	title: 'Walkthrough / Walkthrough',
	tags: ['autodocs'],
	decorators: [
		moduleMetadata({
			imports: [WalkthroughStoryHost],
			providers: [
				{ provide: WALKTHROUGH_MEMORY, useFactory: () => memoryOf() },
			],
		}),
	],
	render: () => ({ template: '<syn-walkthrough-story-host />' }),
};
export default meta;

type Story = StoryObj;

const overlay = () => within(document.body);

export const Presenting: Story = {
	name: 'Presenting a page',
	play: async ({ canvasElement }) => {
		const start = within(canvasElement).getByRole('button', {
			name: 'Show me around',
		});
		await userEvent.click(start);
		const dialog = await overlay().findByRole('dialog', { name: 'A page' });
		const heading = within(dialog).getByRole('heading', { name: 'Tools' });
		// The focus is on the step, for the keyboard and a screen reader.
		await waitFor(() => expect(heading).toHaveFocus());
		await expect(within(dialog).getByText('1 / 4')).toBeInTheDocument();

		await userEvent.keyboard('{ArrowRight}');
		await waitFor(() =>
			expect(within(dialog).getByRole('heading')).toHaveTextContent(
				'The canvas',
			),
		);
		// The missing part is passed over.
		await userEvent.click(within(dialog).getByRole('button', { name: 'Next' }));
		await waitFor(() =>
			expect(within(dialog).getByRole('heading')).toHaveTextContent(
				'The panel',
			),
		);
		await expect(within(dialog).getByText('4 / 4')).toBeInTheDocument();

		await userEvent.keyboard('{Escape}');
		await waitFor(() => expect(overlay().queryByRole('dialog')).toBeNull());
		// Back where it was started from.
		await expect(start).toHaveFocus();
	},
};

/** Open on its second step, for the eye. */
export const Open: Story = {
	name: 'Open',
	play: async ({ canvasElement }) => {
		await userEvent.click(
			within(canvasElement).getByRole('button', { name: 'Show me around' }),
		);
		await overlay().findByRole('dialog');
		await userEvent.keyboard('{ArrowRight}');
	},
};
