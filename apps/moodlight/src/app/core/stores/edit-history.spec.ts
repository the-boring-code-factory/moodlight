import { TestBed } from '@angular/core/testing';
import { EditHistory } from './edit-history';

describe('EditHistory', () => {
	const setup = () => {
		const history = TestBed.inject(EditHistory);
		let value = 0;
		const set = (next: number, merge?: string, at?: number) => {
			const before = value;
			value = next;
			history.record(
				{
					label: `Set ${next}`,
					merge,
					undo: () => {
						value = before;
					},
					redo: () => {
						value = next;
					},
				},
				at,
			);
		};
		return { history, set, value: () => value };
	};

	it('takes edits back in order, and makes them again', async () => {
		const { history, set, value } = setup();
		set(1);
		set(2);
		expect(history.undoLabel()).toBe('Set 2');
		expect(await history.undo()).toBe('Set 2');
		expect(value()).toBe(1);
		await history.undo();
		expect(value()).toBe(0);
		expect(await history.undo()).toBeUndefined();
		await history.redo();
		await history.redo();
		expect(value()).toBe(2);
		expect(history.redoLabel()).toBeUndefined();
	});

	it('forgets what was undone once a new edit is made', async () => {
		const { history, set } = setup();
		set(1);
		await history.undo();
		set(5);
		expect(history.redoLabel()).toBeUndefined();
	});

	it('makes one step of quick edits of the same kind', async () => {
		const { history, set, value } = setup();
		set(1, 'drag', 1000);
		set(2, 'drag', 1500);
		set(3, 'drag', 2000);
		// Too late to be the same gesture.
		set(4, 'drag', 5000);
		await history.undo();
		expect(value()).toBe(3);
		await history.undo();
		expect(value()).toBe(0);
	});

	it('does not record what undoing itself changes', async () => {
		const history = TestBed.inject(EditHistory);
		history.record({
			label: 'Outer',
			// An undo that goes through a recorded method, as the stores' do.
			undo: () =>
				history.record({ label: 'Inner', undo: () => 0, redo: () => 0 }),
			redo: () => 0,
		});
		await history.undo();
		expect(history.undoLabel()).toBeUndefined();
		expect(history.redoLabel()).toBe('Outer');
	});
});
