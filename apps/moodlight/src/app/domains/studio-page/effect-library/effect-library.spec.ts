import { single, still } from '@moodlight/backend-api';
import { fireEvent, render, screen, within } from '@testing-library/angular';
import { EffectLibrary } from './effect-library';

const night = { ...single(still('#0000ff'), 'Night desk'), id: 'night' };
const dawn = { ...single(still('#ffaa00'), 'Dawn'), id: 'dawn' };

const setup = async (openId = 'night') => {
	const chosen: string[] = [];
	const renamed: { id: string; name: string }[] = [];
	const removed: string[] = [];
	const exported: string[] = [];
	let created = 0;
	let imported = 0;
	const view = await render(EffectLibrary, {
		inputs: {
			library: [night, dawn],
			openId,
			followers: { night: ['Desk'] },
			status: 'Desk follows Night desk.',
		},
		on: {
			choose: (id: string) => chosen.push(id),
			rename: (change: { id: string; name: string }) => renamed.push(change),
			remove: (id: string) => removed.push(id),
			create: () => created++,
			import: () => imported++,
			export: (which: string) => exported.push(which),
		},
	});
	const settle = () => view.fixture.whenStable();
	const handle = screen.getByRole('button', { name: /^Effects/ });
	return {
		chosen,
		renamed,
		removed,
		exported,
		created: () => created,
		imported: () => imported,
		handle,
		settle,
	};
};

const frame = () => new Promise((done) => requestAnimationFrame(done));

describe('EffectLibrary', () => {
	it('keeps a handle naming what is open, the drawer down', async () => {
		const { handle } = await setup();
		expect(handle).toHaveTextContent('Night desk');
		expect(handle).toHaveAttribute('aria-expanded', 'false');
		expect(screen.queryByRole('list', { name: 'Effects' })).toBeNull();
		expect(screen.getByRole('status')).toHaveTextContent(
			'Desk follows Night desk.',
		);
	});

	it('rises with every effect, the open one marked, and chooses one', async () => {
		const { handle, chosen, settle } = await setup();
		fireEvent.click(handle);
		await settle();
		const cards = within(
			screen.getByRole('list', { name: 'Effects' }),
		).getAllByRole('button');
		expect(
			cards.map(
				(card) => card.querySelector('.effect-library__name')?.textContent,
			),
		).toEqual(['Night desk', 'Dawn']);
		expect(cards[0]).toHaveAttribute('aria-current', 'true');
		expect(cards[0]).toHaveAccessibleDescription('1 layer · followed by Desk');

		fireEvent.click(cards[1] as HTMLElement);
		expect(chosen).toEqual(['dawn']);
	});

	it('filters the row by name', async () => {
		const { handle, settle } = await setup();
		fireEvent.click(handle);
		await settle();
		fireEvent.input(
			screen.getByRole('textbox', { name: 'Find an effect by name' }),
			{
				target: { value: 'daw' },
			},
		);
		await settle();
		expect(
			within(screen.getByRole('list', { name: 'Effects' })).getAllByRole(
				'button',
			),
		).toHaveLength(1);
	});

	it('renames a card with F2 and Enter, Escape keeping the old name', async () => {
		const { handle, renamed, settle } = await setup();
		fireEvent.click(handle);
		await settle();
		fireEvent.keyDown(screen.getByRole('button', { name: /^Dawn/ }), {
			key: 'F2',
		});
		await settle();
		const field = screen.getByRole('textbox', { name: 'Name of Dawn' });
		fireEvent.input(field, { target: { value: 'Early dawn' } });
		fireEvent.keyDown(field, { key: 'Enter' });
		await settle();
		expect(renamed).toEqual([{ id: 'dawn', name: 'Early dawn' }]);

		fireEvent.keyDown(screen.getByRole('button', { name: /^Dawn/ }), {
			key: 'F2',
		});
		await settle();
		fireEvent.keyDown(screen.getByRole('textbox', { name: 'Name of Dawn' }), {
			key: 'Escape',
		});
		await settle();
		expect(renamed).toHaveLength(1);
		expect(handle).toHaveAttribute('aria-expanded', 'true');
	});

	it('deletes the open one in two presses, saying what it costs', async () => {
		const { handle, removed, settle } = await setup();
		fireEvent.click(handle);
		await settle();
		fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
		await settle();
		const confirm = screen.getByRole('group', { name: 'Delete Night desk?' });
		expect(confirm).toHaveTextContent('Desk will follow Dawn.');
		expect(removed).toEqual([]);

		fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));
		await settle();
		expect(removed).toEqual(['night']);
	});

	it('makes a new one from its toolbar, and goes down with Escape', async () => {
		const { handle, created, settle } = await setup();
		fireEvent.click(handle);
		await settle();
		fireEvent.click(screen.getByRole('button', { name: 'New effect' }));
		expect(created()).toBe(1);

		fireEvent.keyDown(screen.getByRole('button', { name: 'New effect' }), {
			key: 'Escape',
		});
		await settle();
		await frame();
		expect(handle).toHaveAttribute('aria-expanded', 'false');
	});

	it('imports a file, and exports the open one or all of them', async () => {
		const { handle, exported, imported, settle } = await setup();
		fireEvent.click(handle);
		await settle();
		fireEvent.click(
			screen.getByRole('button', { name: 'Import effects from a file' }),
		);
		fireEvent.click(screen.getByRole('button', { name: 'Export this effect' }));
		fireEvent.click(
			screen.getByRole('button', { name: 'Export the whole library' }),
		);
		expect(imported()).toBe(1);
		expect(exported).toEqual(['night', 'all']);
	});
});
