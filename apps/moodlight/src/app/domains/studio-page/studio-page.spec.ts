import { TestBed } from '@angular/core/testing';
import {
	ActivatedRoute,
	convertToParamMap,
	provideRouter,
} from '@angular/router';
import {
	BackendApi,
	type GroupStatus,
	type Mock,
	emptySlideshow,
	mockGroups,
	mockStudio,
	provideBackendApi,
	single,
	still,
	unusedCommands,
	withMock,
} from '@moodlight/backend-api';
import { fireEvent, render, screen, within } from '@testing-library/angular';
import { ApplicationStore } from '../../core/stores/application-store';
import { DeskStore } from '../../core/stores/desk-store';
import { StudioStore } from '../../core/stores/studio-store';
import { WallpapersStore } from '../../core/stores/wallpapers-store';
import { StudioPage } from './studio-page';

const setup = async (
	query: Record<string, string> = {},
	mock: Partial<Mock> = {},
) => {
	const view = await render(StudioPage, {
		providers: [
			provideRouter([]),
			provideBackendApi(
				withMock({
					...unusedCommands(),
					...mockGroups(['kbd'], '#ff0000'),
					devices: [
						{
							serial: 'kbd',
							kind: 'keyboard',
							vendor_id: 0x1532,
							product_id: 0x226,
							name: 'Razer Huntsman Elite',
						},
					],
					...mock,
				}),
			),
			{
				provide: ActivatedRoute,
				useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
			},
		],
	});
	await view.fixture.whenStable();
	const settle = () => view.fixture.whenStable();
	const user = {
		click: async (element: HTMLElement) => {
			fireEvent.click(element);
			await settle();
		},
		type: async (element: HTMLElement, value: string) => {
			fireEvent.input(element, { target: { value } });
			await settle();
		},
		choose: async (element: HTMLElement, value: string) => {
			fireEvent.change(element, { target: { value } });
			await settle();
		},
		key: async (element: HTMLElement, key: string) => {
			fireEvent.keyDown(element, { key });
			await settle();
		},
	};
	/** Turns a group on — or off — in the bar over the desk. */
	const press = async (name: string) => {
		await TestBed.inject(ApplicationStore).getDevices();
		await settle();
		const bar = screen.getByRole('group', { name: 'Groups shown on the desk' });
		await user.click(within(bar).getByRole('checkbox', { name }));
		await settle();
	};
	return { user, view, press };
};

/** Longer than the pause before an edit is saved. */
const wait = () => new Promise((done) => setTimeout(done, 650));

describe('StudioPage', () => {
	// Hidden devices are kept by the window: one test's must not reach the next.
	afterEach(() => localStorage.clear());

	it('is titled, and shows the desk with its tools', async () => {
		await setup();

		expect(
			screen.getByRole('heading', { name: 'Effect studio' }),
		).toBeVisible();
		expect(
			screen.getByRole('group', { name: 'Your devices, where they stand' }),
		).toBeVisible();
		expect(screen.getByRole('radio', { name: 'Move (V)' })).toBeChecked();
	});

	it('shows the layers beside the desk, then the chosen layer’s effect', async () => {
		await setup();

		expect(screen.getByRole('tab', { name: 'Layers' })).toHaveAttribute(
			'aria-selected',
			'true',
		);
		expect(screen.getByRole('tabpanel', { name: 'Layers' })).toBeVisible();
		expect(
			screen.getByRole('heading', { name: 'Effect of Ambience' }),
		).toBeVisible();
		expect(
			screen.getByRole('combobox', { name: 'Colour source' }),
		).toBeVisible();
	});

	it('shows the devices on the desk under their own tab, group by group', async () => {
		const { user, press } = await setup();

		await press('All devices');
		await user.click(screen.getByRole('tab', { name: 'Devices' }));
		const panel = screen.getByRole('tabpanel', { name: 'Devices' });
		expect(
			within(panel).getByRole('button', { name: 'Show the group All devices' }),
		).toHaveAttribute('aria-pressed', 'true');
		const keyboard = within(panel).getByRole('button', {
			name: 'Show Razer Huntsman Elite',
		});
		await user.click(keyboard);
		expect(keyboard).toHaveAttribute('aria-pressed', 'false');
		expect(TestBed.inject(DeskStore).ghosts()).toEqual(['kbd']);
	});

	it('selects every element shown with Ctrl+A, and none with Ctrl+Shift+A', async () => {
		const { view, press } = await setup();
		await press('All devices');
		const studio = TestBed.inject(StudioStore);
		studio.addLayer();
		await view.fixture.whenStable();

		fireEvent.keyDown(document.body, { key: 'a', ctrlKey: true });
		await view.fixture.whenStable();
		// Every key: kept as cells, the keyboard filling only some of its grid.
		const all = studio.currentLayer()?.selection.devices?.['kbd'];
		expect(all?.kind).toBe('cells');
		expect(all?.kind === 'cells' && all.cells.length).toBeGreaterThan(100);

		fireEvent.keyDown(document.body, {
			key: 'A',
			ctrlKey: true,
			shiftKey: true,
		});
		await view.fixture.whenStable();
		expect(studio.currentLayer()?.selection.devices?.['kbd']).toEqual({
			kind: 'none',
		});
	});

	it('picks a tool by its letter, but not while a field is being typed in', async () => {
		const { user } = await setup();

		await user.key(document.body, 'h');
		expect(screen.getByRole('radio', { name: 'Hand (H)' })).toBeChecked();

		await user.click(screen.getByRole('button', { name: /^Effects/ }));
		await user.key(
			screen.getByRole('textbox', { name: 'Find an effect by name' }),
			'v',
		);
		expect(screen.getByRole('radio', { name: 'Hand (H)' })).toBeChecked();
	});

	it('saves every edit, with no save button, naming one that has none', async () => {
		const { view } = await setup();
		const studio = TestBed.inject(StudioStore);
		expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();

		studio.addLayer();
		await view.fixture.whenStable();
		await wait();

		expect(studio.library().map(({ name }) => name)).toEqual(['Effect 1']);
		expect(studio.library()[0]?.layers).toHaveLength(2);
		expect(studio.library()[0]?.id).toBe(studio.draft().id);
	});

	it('keeps a rename as the same composition, under its id', async () => {
		const { user, view } = await setup();
		const studio = TestBed.inject(StudioStore);
		studio.addLayer();
		await view.fixture.whenStable();
		await wait();

		await user.click(screen.getByRole('button', { name: /^Effects/ }));
		await user.key(screen.getByRole('button', { name: /^Effect 1/ }), 'F2');
		await new Promise((done) => requestAnimationFrame(done));
		const field = screen.getByRole('textbox', { name: 'Name of Effect 1' });
		fireEvent.input(field, { target: { value: 'Night desk' } });
		await user.key(field, 'Enter');
		await wait();

		expect(studio.library().map(({ name }) => name)).toEqual(['Night desk']);
	});

	it('opens the one chosen in the library, and the groups follow it', async () => {
		const { user, view, press } = await setup();
		await press('All devices');
		const studio = TestBed.inject(StudioStore);
		await user.click(screen.getByRole('button', { name: /^Effects/ }));
		// Turned on, it follows Effect 1, saved for it; a new one takes it along.
		await user.click(screen.getByRole('button', { name: 'New effect' }));
		await wait();
		expect(studio.draft().name).toBe('Effect 2');

		await user.click(screen.getByRole('button', { name: /^Effect 1/ }));
		await view.fixture.whenStable();
		expect(studio.draft().name).toBe('Effect 1');
		expect(screen.getByRole('button', { name: /^Effects/ })).toHaveTextContent(
			'Effect 1',
		);
		const groups = (await TestBed.inject(BackendApi).invoke(
			'groups',
			{},
		)) as GroupStatus[];
		expect(groups[0]?.group.follows).toBe(studio.draft().id);
	});

	it('makes a group turned on follow the one open, and one turned off stop', async () => {
		const { press } = await setup();
		const follows = async () =>
			(
				(await TestBed.inject(BackendApi).invoke('groups', {})) as GroupStatus[]
			)[0]?.group.follows ?? null;

		await press('All devices');
		expect(
			await screen.findByText('All devices follows Effect 1.'),
		).toBeVisible();
		expect(await follows()).toBe(TestBed.inject(StudioStore).draft().id);
		expect(TestBed.inject(DeskStore).shownGroups()).toEqual([0]);

		await press('All devices');
		expect(
			await screen.findByText(
				'All devices keeps Effect 1, and follows nothing.',
			),
		).toBeVisible();
		expect(await follows()).toBeNull();
		expect(TestBed.inject(DeskStore).shownGroups()).toEqual([]);
	});

	it('keeps the groups on when the one open is deleted: they follow the next', async () => {
		const night = { ...single(still('#0000ff'), 'Night desk'), id: 'night' };
		const dawn = { ...single(still('#ffaa00'), 'Dawn'), id: 'dawn' };
		localStorage.setItem('moodlight.studioLast', 'night');
		const { user, press } = await setup({}, mockStudio([night, dawn]));
		await press('All devices');
		expect(TestBed.inject(DeskStore).shownGroups()).toEqual([0]);

		await user.click(screen.getByRole('button', { name: /^Effects/ }));
		await user.click(screen.getByRole('button', { name: 'Delete' }));
		const confirm = screen.getByRole('group', { name: 'Delete Night desk?' });
		expect(confirm).toHaveTextContent('All devices will follow Dawn.');
		await user.click(within(confirm).getByRole('button', { name: 'Delete' }));
		await wait();

		const studio = TestBed.inject(StudioStore);
		expect(studio.library().map(({ name }) => name)).toEqual(['Dawn']);
		expect(studio.draft().name).toBe('Dawn');
		expect(TestBed.inject(DeskStore).shownGroups()).toEqual([0]);
		const groups = (await TestBed.inject(BackendApi).invoke(
			'groups',
			{},
		)) as GroupStatus[];
		expect(groups[0]?.group.follows).toBe('dawn');
	});

	it('shows a group the background show feeds as off, whatever it followed', async () => {
		const night = { ...single(still('#0000ff'), 'Night desk'), id: 'night' };
		localStorage.setItem('moodlight.studioLast', 'night');
		await setup(
			{},
			{
				...mockStudio([night]),
				slideshow: { ...emptySlideshow(), targets: [0] },
			},
		);
		await TestBed.inject(ApplicationStore).followComposition([0], 'night');
		await TestBed.inject(WallpapersStore).refreshFollowers();
		// The mock's slideshow is a fixed answer: still feeding the group.
		expect(TestBed.inject(StudioStore).draft().name).toBe('Night desk');
		expect(TestBed.inject(DeskStore).shownGroups()).toEqual([]);
	});

	it('opens the effect last edited when entered again', async () => {
		const night = { ...single(still('#0000ff'), 'Night desk'), id: 'night' };
		const dawn = { ...single(still('#ffaa00'), 'Dawn'), id: 'dawn' };
		localStorage.setItem('moodlight.studioLast', 'dawn');
		const { view, user } = await setup({}, mockStudio([night, dawn]));
		expect(TestBed.inject(StudioStore).draft().name).toBe('Dawn');
		await user.click(screen.getByRole('button', { name: /^Effects/ }));
		expect(screen.getByRole('button', { name: /^Dawn/ })).toHaveAttribute(
			'aria-current',
			'true',
		);

		// An edit makes the one edited the one to resume.
		await user.click(screen.getByRole('button', { name: /^Night desk/ }));
		TestBed.inject(StudioStore).addLayer();
		await view.fixture.whenStable();
		await wait();
		expect(localStorage.getItem('moodlight.studioLast')).toBe('night');
	});

	it('leaves the groups alone while nothing is edited', async () => {
		await setup();
		await TestBed.inject(ApplicationStore).getDevices();
		await wait();
		const groups = (await TestBed.inject(BackendApi).invoke(
			'groups',
			{},
		)) as GroupStatus[];
		expect(groups[0]?.group.follows ?? null).toBeNull();
		expect(TestBed.inject(StudioStore).library()).toEqual([]);
	});

	it('saves the last edit on leaving, before its pause is over', async () => {
		const { view } = await setup();
		const studio = TestBed.inject(StudioStore);
		studio.addLayer();
		await view.fixture.whenStable();
		view.fixture.destroy();
		await wait();
		expect(studio.library()).toHaveLength(1);
	});

	it('opens what a group shows when asked from its card', async () => {
		await setup({ group: '0' });

		expect(
			await screen.findByText('Opened what All devices shows.'),
		).toBeVisible();
		expect(TestBed.inject(StudioStore).draft().name).toBe('All devices');
	});

	it('keeps effects in time: the tempo writes their speeds', async () => {
		const { user, view } = await setup();
		const studio = TestBed.inject(StudioStore);
		studio.setAmbience({
			...still('#00ff00'),
			motion: { type: 'pulse', period: 2000 },
		});
		await view.fixture.whenStable();

		await user.click(screen.getByRole('switch', { name: 'Tempo' }));
		expect(
			screen.getByRole('spinbutton', { name: 'Tempo, beats per minute' }),
		).toHaveValue(120);

		// Turned on, it put the moving effect in time at once: four beats at
		// 120 bpm, two seconds a breath.
		expect(studio.currentEffect()?.beats).toBe(4);
		expect(screen.getByText('1 effect in time')).toBeVisible();
		expect(studio.currentEffect()?.ambience.motion).toEqual({
			type: 'pulse',
			period: 2000,
		});

		fireEvent.change(
			screen.getByRole('spinbutton', { name: 'Tempo, beats per minute' }),
			{ target: { value: '60' } },
		);
		await view.fixture.whenStable();
		expect(studio.currentEffect()?.ambience.motion).toEqual({
			type: 'pulse',
			period: 4000,
		});
	});

	it('lets a speed moved by hand leave the tempo', async () => {
		const { view } = await setup();
		const studio = TestBed.inject(StudioStore);
		studio.setTempo(120);
		studio.setAmbience({
			...still('#00ff00'),
			motion: { type: 'pulse', period: 1000 },
		});
		studio.setBeats(2);
		expect(studio.currentEffect()?.ambience.motion).toEqual({
			type: 'pulse',
			period: 1000,
		});

		studio.setAmbience({
			...still('#00ff00'),
			motion: { type: 'pulse', period: 1700 },
		});
		await view.fixture.whenStable();
		expect(studio.currentEffect()?.beats).toBeNull();
	});
});
