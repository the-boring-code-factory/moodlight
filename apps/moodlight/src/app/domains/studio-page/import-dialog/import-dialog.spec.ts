import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { fireEvent, render, screen } from '@testing-library/angular';
import { ImportDialog, type ImportDialogResult } from './import-dialog';
import { importDesk, importFile } from './import-dialog.fixtures';

const setup = async () => {
	const closed: (ImportDialogResult | undefined)[] = [];
	await render(ImportDialog, {
		providers: [
			{
				provide: DialogRef,
				useValue: {
					close: (r: ImportDialogResult | undefined) => closed.push(r),
				},
			},
			{
				provide: DIALOG_DATA,
				useValue: { file: importFile(), placed: importDesk() },
			},
		],
	});
	return { closed };
};

const box = (name: string) =>
	screen.getByRole('checkbox', { name }) as HTMLInputElement;

const click = (name: string) => fireEvent.click(box(name));

describe('ImportDialog', () => {
	it('offers every effect, and each device named with the user’s chosen in advance', async () => {
		await setup();
		expect(box('Night desk').checked).toBe(true);
		expect(box('Dawn').checked).toBe(true);
		// Another keyboard model, of the same size: chosen in advance.
		expect(box('Razer BlackWidow V4').checked).toBe(true);
		// The same model of string, another length; the shelf is not chosen.
		expect(box('Twinkly').checked).toBe(true);
		expect(box('Shelf lights').checked).toBe(false);
		expect(
			screen.getByRole('list', { name: 'What does not carry' }),
		).toHaveTextContent('Night desk on Twinkly: led-31 not there.');
	});

	it('adds only the effects kept, on the devices given', async () => {
		const { closed } = await setup();
		click('Dawn');
		click('Shelf lights');
		fireEvent.click(screen.getByRole('button', { name: 'Import 1 effect' }));
		const [result] = closed;
		expect(result?.compositions.map(({ name }) => name)).toEqual([
			'Night desk',
		]);
		expect(
			Object.keys(result?.compositions[0]?.layers[0]?.selection.devices ?? {}),
		).toEqual(['PM-MINE', 'twinkly-a8bb50000002', 'twinkly-shelf']);
	});

	it('imports nothing with nothing kept, and nothing when cancelled', async () => {
		const { closed } = await setup();
		click('Night desk');
		click('Dawn');
		expect(
			screen.getByRole('button', { name: 'Import 0 effects' }),
		).toBeDisabled();
		fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
		expect(closed).toEqual([undefined]);
	});
});
