import {
	provideBackendApi,
	unusedCommands,
	withMock,
} from '@synapse-copycat/backend-api';
import { render, screen, within } from '@testing-library/angular';
import { TestBed } from '@angular/core/testing';
import { ApplicationStore } from '../../core/stores/application-store';
import { SettingsPage } from './settings-page';

const setup = () =>
	render(SettingsPage, {
		providers: [
			provideBackendApi(
				withMock({
					...unusedCommands(),
					devices: [],
				}),
			),
		],
	});

describe('SettingsPage', () => {
	it('is titled, and shows every panel', async () => {
		await setup();

		expect(screen.getByRole('heading', { name: 'Settings' })).toBeVisible();
		expect(screen.getByRole('heading', { name: 'Language' })).toBeVisible();
		expect(
			screen.getByRole('heading', { name: 'Where to look for devices' }),
		).toBeVisible();
		expect(screen.getByRole('heading', { name: 'About' })).toBeVisible();
	});

	it('switches a source off, and remembers it', async () => {
		// The cost of forgetting is a network sweep the user asked not to
		// happen, on every launch.
		const { fixture } = await setup();

		screen.getByRole('switch', { name: 'Look for Twinkly' }).click();
		fixture.detectChanges();

		expect(
			screen.getByRole('switch', { name: 'Look for Twinkly' }),
		).not.toBeChecked();
		expect(localStorage.getItem('synapse.sources')).toContain(
			'"twinkly":false',
		);
	});

	it('has no tab bar', async () => {
		await setup();

		// One page, nothing to choose between: a bar would be furniture.
		expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
	});

	it('opens on English, the only language there is', async () => {
		await setup();

		const language = screen.getByRole('combobox', {
			name: 'Interface language',
		}) as HTMLSelectElement;
		expect(language.value).toBe('en');
		expect(within(language).getAllByRole('option')).toHaveLength(1);
	});

	it('points at the project rather than describing it', async () => {
		await setup();

		// A real link: copyable, openable in a new tab, announced as a link.
		const link = screen.getByRole('link', {
			name: /the-boring-code-factory\/moodlight/,
		});
		expect(link).toHaveAttribute(
			'href',
			'https://github.com/the-boring-code-factory/moodlight',
		);
		expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
	});

	it('shows no version before the binary has said one', async () => {
		await setup();

		// Asked by the route's resolver, not by the page: rendered alone, it
		// has no number — and shows none rather than a wrong one.
		expect(screen.queryByText(/Version/)).not.toBeInTheDocument();
	});

	it('shows the version the binary reports', async () => {
		const { fixture } = await setup();
		await TestBed.inject(ApplicationStore).getAppVersion();
		fixture.detectChanges();

		expect(screen.getByText('Version 0.0.0-browser')).toBeVisible();
	});
});
