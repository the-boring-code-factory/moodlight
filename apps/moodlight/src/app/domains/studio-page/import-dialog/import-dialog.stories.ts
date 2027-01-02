import { Dialog } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { moduleMetadata } from '@storybook/angular-vite';
import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import {
	ImportDialog,
	type ImportDialogData,
	type ImportDialogResult,
} from './import-dialog';
import { importDesk, importFile } from './import-dialog.fixtures';

/** Opened the way the studio opens it: through the CDK's `Dialog`. */
@Component({
	selector: 'import-dialog-story-host',
	template: `
		<button type="button" (click)="ask()">Import</button>
		<pre data-testid="answer">{{ answer() }}</pre>
	`,
})
class ImportDialogStoryHost {
	readonly #dialog = inject(Dialog);
	readonly answer = signal('—');

	ask(): void {
		this.#dialog
			.open<ImportDialogResult, ImportDialogData>(ImportDialog, {
				data: { file: importFile(), placed: importDesk() },
				panelClass: 'syn-dialog-panel',
				ariaLabel: 'Import effects',
			})
			.closed.subscribe((result) =>
				this.answer.set(
					result
						? result.compositions
								.map(
									({ name, layers }) =>
										`${name}: ${Object.keys(layers[0]?.selection.devices ?? {}).join(', ')}`,
								)
								.join('\n')
						: 'cancelled',
				),
			);
	}
}

const meta: Meta<ImportDialog> = {
	tags: ['autodocs'],
	component: ImportDialog,
	title: 'Moodlight / Studio / import dialog',
	decorators: [moduleMetadata({ imports: [ImportDialogStoryHost] })],
	render: () => ({ template: '<import-dialog-story-host />' }),
};
export default meta;

type Story = StoryObj<ImportDialog>;

const overlay = () => within(document.body);

export const Importing: Story = {
	name: 'Importing a friend’s effects',
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(canvas.getByRole('button', { name: 'Import' }));
		await overlay().findByRole('checkbox', { name: 'Night desk' });

		await userEvent.click(overlay().getByRole('checkbox', { name: 'Dawn' }));
		await userEvent.click(
			overlay().getByRole('checkbox', { name: 'Shelf lights' }),
		);
		await expect(
			overlay().getByRole('list', { name: 'What does not carry' }),
		).toHaveTextContent('led-31 not there');
		await userEvent.click(
			overlay().getByRole('button', { name: 'Import 1 effect' }),
		);

		await waitFor(async () => {
			await expect(canvas.getByTestId('answer')).toHaveTextContent(
				'Night desk: PM-MINE, twinkly-a8bb50000002, twinkly-shelf',
			);
		});
	},
};

export const Open: Story = {
	name: 'Open, as it first shows',
	play: async ({ canvasElement }) => {
		await userEvent.click(
			within(canvasElement).getByRole('button', { name: 'Import' }),
		);
		await overlay().findByRole('checkbox', { name: 'Night desk' });
	},
};
