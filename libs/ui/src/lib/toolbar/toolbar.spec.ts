import { fireEvent, render, screen } from '@testing-library/angular';
import { Toolbar, type ToolbarAction } from './toolbar';

const ACTIONS: ToolbarAction[] = [
	{ value: 'new', label: 'New', icon: 'M12 5v14M5 12h14' },
	{ value: 'rename', label: 'Rename', icon: 'M4 20h4', shortcut: 'F2' },
	{
		value: 'delete',
		label: 'Delete',
		icon: 'M5 7h14',
		disabled: true,
		separated: true,
	},
];

const setup = async () => {
	const pressed: string[] = [];
	const view = await render(Toolbar, {
		inputs: { actions: ACTIONS, ariaLabel: 'The library' },
		on: { action: (value: string) => pressed.push(value) },
	});
	return { pressed, view };
};

describe('Toolbar', () => {
	it('is a named toolbar of buttons named by their labels', async () => {
		await setup();
		expect(screen.getByRole('toolbar', { name: 'The library' })).toBeTruthy();
		const rename = screen.getByRole('button', { name: 'Rename' });
		expect(rename).toHaveAttribute('title', 'Rename (F2)');
		expect(rename).toHaveAttribute('aria-keyshortcuts', 'F2');
	});

	it('says which action was pressed, and nothing for a disabled one', async () => {
		const { pressed } = await setup();
		fireEvent.click(screen.getByRole('button', { name: 'New' }));
		const remove = screen.getByRole('button', { name: 'Delete' });
		expect(remove).toHaveAttribute('aria-disabled', 'true');
		fireEvent.click(remove);
		expect(pressed).toEqual(['new']);
	});

	it('is one Tab stop, the arrows moving along it', async () => {
		const { view } = await setup();
		const [first, second, third] = screen.getAllByRole('button');
		expect(first).toHaveAttribute('tabindex', '0');
		expect(second).toHaveAttribute('tabindex', '-1');

		fireEvent.keyDown(first as HTMLElement, { key: 'ArrowRight' });
		await view.fixture.whenStable();
		expect(document.activeElement).toBe(second);
		expect(second).toHaveAttribute('tabindex', '0');

		fireEvent.keyDown(second as HTMLElement, { key: 'End' });
		await view.fixture.whenStable();
		// A disabled action stays reachable, so a reader learns it exists.
		expect(document.activeElement).toBe(third);
	});
});
