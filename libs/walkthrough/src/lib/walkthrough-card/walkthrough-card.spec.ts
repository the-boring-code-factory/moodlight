import { fireEvent, render, screen } from '@testing-library/angular';
import { WalkthroughCard } from './walkthrough-card';

const setup = async (index: number, count = 3) => {
	const said: string[] = [];
	await render(WalkthroughCard, {
		inputs: {
			heading: 'Tools',
			body: 'What they do.',
			index,
			count,
			label: 'The studio',
		},
		on: {
			next: () => said.push('next'),
			previous: () => said.push('previous'),
			end: () => said.push('end'),
		},
	});
	return { said, dialog: screen.getByRole('dialog', { name: 'The studio' }) };
};

describe('WalkthroughCard', () => {
	it('is a modal dialog, described by its text, where the walkthrough stands', async () => {
		const { dialog } = await setup(0);
		expect(dialog).toHaveAttribute('aria-modal', 'true');
		expect(dialog).toHaveAccessibleDescription('What they do.');
		expect(screen.getByText('1 / 3')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
		expect(screen.getByRole('heading', { name: 'Tools' })).toHaveFocus();
	});

	it('goes on and back with the arrows, and ends on Escape', async () => {
		const { dialog, said } = await setup(1);
		fireEvent.keyDown(dialog, { key: 'ArrowRight' });
		fireEvent.keyDown(dialog, { key: 'ArrowLeft' });
		fireEvent.keyDown(dialog, { key: 'Escape' });
		expect(said).toEqual(['next', 'previous', 'end']);
	});

	it('ends with Done on the last step, where neither Skip nor an arrow goes on', async () => {
		const { dialog, said } = await setup(2);
		expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
		fireEvent.keyDown(dialog, { key: 'ArrowRight' });
		fireEvent.click(screen.getByRole('button', { name: 'Done' }));
		expect(said).toEqual(['end']);
	});
});
