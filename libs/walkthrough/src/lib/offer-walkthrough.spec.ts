import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { render, screen, waitFor } from '@testing-library/angular';
import { offerWalkthrough } from './offer-walkthrough';
import { Walkthroughs } from './walkthrough';
import { WalkthroughAnchor } from './walkthrough-anchor';
import { memoryOf, WALKTHROUGH_MEMORY } from './walkthrough-memory';
import type { Walkthrough } from './walkthrough-model';

const page: Walkthrough = {
	id: 'page',
	version: 1,
	label: 'The page',
	steps: [{ anchor: 'tools', title: 'Tools', body: 'What they do.' }],
};

@Component({
	selector: 'syn-offering-page',
	imports: [WalkthroughAnchor],
	template: '<nav synWalkthroughAnchor="tools">Tools</nav>',
})
class OfferingPage {
	constructor() {
		offerWalkthrough(page);
	}
}

const automated = (value: boolean) =>
	Object.defineProperty(navigator, 'webdriver', {
		configurable: true,
		get: () => value,
	});

const setup = async (seen: Record<string, number> = {}) => {
	const memory = memoryOf(seen);
	const view = await render(OfferingPage, {
		providers: [{ provide: WALKTHROUGH_MEMORY, useValue: memory }],
	});
	return { view, memory, walkthroughs: TestBed.inject(Walkthroughs) };
};

describe('offerWalkthrough', () => {
	afterEach(() => {
		TestBed.inject(Walkthroughs).end();
		automated(false);
	});

	it('opens on a first visit, for a person', async () => {
		automated(false);
		const { walkthroughs } = await setup();
		expect(
			await screen.findByRole('dialog', { name: 'The page' }),
		).toBeInTheDocument();
		expect(walkthroughs.offered()).toBe(page);
	});

	it('does not open by itself under a test, nor once seen — the help button starts it', async () => {
		automated(true);
		const { walkthroughs } = await setup();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(screen.queryByRole('dialog')).toBeNull();
		walkthroughs.startOffered();
		expect(
			await screen.findByRole('dialog', { name: 'The page' }),
		).toBeInTheDocument();
	});

	it('is withdrawn with its page, which ends it unseen', async () => {
		automated(false);
		const { view, walkthroughs, memory } = await setup();
		await screen.findByRole('dialog');
		view.fixture.destroy();
		expect(walkthroughs.offered()).toBeNull();
		expect(walkthroughs.showing()).toBeNull();
		expect(memory.seen('page')).toBeNull();
		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
	});
});

describe('Walkthroughs, with nothing of it on the page', () => {
	it('shows nothing and does not count it as seen', async () => {
		const memory = memoryOf();
		TestBed.configureTestingModule({
			providers: [{ provide: WALKTHROUGH_MEMORY, useValue: memory }],
		});
		const walkthroughs = TestBed.inject(Walkthroughs);
		await walkthroughs.start(page);
		expect(walkthroughs.showing()).toBeNull();
		expect(memory.seen('page')).toBeNull();
	});
});
