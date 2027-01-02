import { TestBed } from '@angular/core/testing';
import { screen, waitFor } from '@testing-library/angular';
import { Walkthroughs } from './walkthrough';
import { memoryOf, WALKTHROUGH_MEMORY } from './walkthrough-memory';
import type { Walkthrough } from './walkthrough-model';

const tour = (version = 1, before?: () => void): Walkthrough => ({
	id: 'page',
	version,
	label: 'The page',
	steps: [
		{ anchor: 'tools', title: 'Tools', body: 'What they do.' },
		{ anchor: 'nowhere', title: 'Missing', body: 'Not on this page.' },
		{
			anchor: 'library',
			title: 'Library',
			body: 'Where effects are kept.',
			before,
		},
	],
});

function setup(seen: Record<string, number> = {}) {
	const memory = memoryOf(seen);
	TestBed.configureTestingModule({
		providers: [{ provide: WALKTHROUGH_MEMORY, useValue: memory }],
	});
	const walkthroughs = TestBed.inject(Walkthroughs);
	const anchors = ['tools', 'library'].map((name) => {
		const element = document.createElement('button');
		element.textContent = name;
		document.body.append(element);
		walkthroughs.register(name, element);
		return element;
	});
	return { walkthroughs, memory, anchors };
}

const heading = () => screen.findByRole('heading', { level: 2 });

describe('Walkthroughs', () => {
	afterEach(() => {
		TestBed.inject(Walkthroughs).end();
		document.body.innerHTML = '';
	});

	it('starts on a first visit, and not once it was seen at that version', async () => {
		const { walkthroughs } = setup();
		expect(walkthroughs.startIfUnseen(tour())).toBe(true);
		expect(await heading()).toHaveTextContent('Tools');
		walkthroughs.end();
		expect(walkthroughs.startIfUnseen(tour())).toBe(false);
		// The page changed: presented once more.
		expect(walkthroughs.startIfUnseen(tour(2))).toBe(true);
	});

	it('passes over a step whose part is not on the page, readying the next', async () => {
		const before = vi.fn();
		const { walkthroughs } = setup();
		await walkthroughs.start(tour(1, before));
		walkthroughs.next();
		await waitFor(() =>
			expect(walkthroughs.showing()?.step.title).toBe('Library'),
		);
		expect(before).toHaveBeenCalledTimes(1);
		expect(await heading()).toHaveTextContent('Library');
		expect(screen.getByText('3 / 3')).toBeInTheDocument();
		// Back over the missing one too.
		walkthroughs.previous();
		await waitFor(() => expect(walkthroughs.showing()?.index).toBe(0));
	});

	it('ends after the last step, remembered, and gives the focus back', async () => {
		const { walkthroughs, memory, anchors } = setup();
		anchors[1]?.focus();
		await walkthroughs.start(tour(), 2);
		await waitFor(() =>
			expect(document.activeElement).toHaveTextContent('Library'),
		);
		screen.getByRole('button', { name: 'Done' }).click();
		expect(walkthroughs.showing()).toBeNull();
		expect(memory.seen('page')).toBe(1);
		expect(document.activeElement).toBe(anchors[1]);
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('ends on Escape, from the card', async () => {
		const { walkthroughs, memory } = setup();
		await walkthroughs.start(tour());
		const dialog = await screen.findByRole('dialog');
		expect(dialog).toHaveAccessibleName('The page');
		dialog.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
		);
		expect(walkthroughs.showing()).toBeNull();
		expect(memory.seen('page')).toBe(1);
	});
});
