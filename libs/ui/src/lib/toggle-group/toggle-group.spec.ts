import { render, screen } from '@testing-library/angular';
import { ToggleGroup, type ToggleGroupOption } from './toggle-group';

const CIRCLE = 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18';

const SHAPES: ToggleGroupOption[] = [
	{ value: 'circle', label: 'Circles', icon: CIRCLE },
	{ value: 'square', label: 'Squares', icon: 'M4 4h16v16H4z' },
	{
		value: 'star',
		label: 'Stars',
		hint: 'Stars — not available',
		disabled: true,
	},
];

const setup = (inputs: Record<string, unknown> = {}) =>
	render(ToggleGroup, {
		inputs: { options: SHAPES, ariaLabel: 'Shapes', ...inputs },
	});

const option = (name: string) =>
	screen.getByRole('checkbox', { name }) as HTMLInputElement;

describe('ToggleGroup', () => {
	it('is a named group of checkboxes', async () => {
		await setup();

		expect(screen.getByRole('group', { name: 'Shapes' })).toBeVisible();
		expect(screen.getAllByRole('checkbox')).toHaveLength(3);
	});

	it('names an icon-only option, and shows the name as a tooltip', async () => {
		await setup();

		expect(option('Circles')).toBeInTheDocument();
		expect(option('Circles').closest('label')).toHaveAttribute(
			'title',
			'Circles',
		);
	});

	it('names a text option by its text, and shows the hint as a tooltip', async () => {
		await setup();

		// The visible text is the name — what a voice user says is what they
		// see. The hint only explains.
		expect(option('Stars').closest('label')).toHaveAttribute(
			'title',
			'Stars — not available',
		);
	});

	it('reflects the model', async () => {
		await setup({ value: ['square'] });

		expect(option('Squares')).toBeChecked();
		expect(option('Circles')).not.toBeChecked();
	});

	it('writes the model back, in the options’ order', async () => {
		const seen: (readonly string[])[] = [];
		const { fixture } = await setup({ value: ['square'] });
		fixture.componentInstance.value.subscribe((v) => seen.push(v));

		option('Circles').click();
		expect(seen.at(-1)).toEqual(['circle', 'square']);

		option('Squares').click();
		expect(seen.at(-1)).toEqual(['circle']);
	});

	it('keeps a disabled option out of reach', async () => {
		await setup();

		expect(option('Stars')).toBeDisabled();
	});

	it('disables every option at once', async () => {
		await setup({ disabled: true });

		for (const box of screen.getAllByRole('checkbox')) {
			expect(box).toBeDisabled();
		}
	});
});
