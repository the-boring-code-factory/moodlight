import { TestBed } from '@angular/core/testing';
import {
	type Composition,
	type EffectsFile,
	provideBackendApi,
	single,
	still,
	unusedCommands,
	withMock,
} from '@moodlight/backend-api';
import { effectsFileOf } from '../models/effects-export';
import { nextAfter, StudioStore } from './studio-store';

describe('StudioStore', () => {
	const setup = () => {
		TestBed.configureTestingModule({
			providers: [provideBackendApi(withMock(unusedCommands()))],
		});
		return TestBed.inject(StudioStore);
	};

	it('saves by id, and the same id saved again replaces it, renamed', async () => {
		const store = setup();
		const night = { ...single(still('#ff0000'), 'Night desk'), id: 'a1' };
		expect(await store.save(night)).toBe(true);
		expect(
			await store.save({
				...single(still('#00ff00'), 'Night desk, warmer'),
				id: 'a1',
			}),
		).toBe(true);

		expect(store.library()).toHaveLength(1);
		expect(store.library()[0]?.name).toBe('Night desk, warmer');
		expect(store.library()[0]?.layers[0]?.effects[0]?.ambience).toEqual(
			still('#00ff00'),
		);
	});

	it('names a new composition "Effect N", with an id of its own', () => {
		const store = setup();
		store.startOver();
		expect(store.draft().name).toBe('Effect 1');
		expect(store.draft().id).not.toBe('');
	});

	it('says why a nameless composition was not saved', async () => {
		const store = setup();
		expect(await store.save(single(still('#ff0000'), ' '))).toBe(false);
		expect(store.problem()).toMatch(/needs a name/);
		expect(store.library()).toEqual([]);
	});

	it('removes one, by id', async () => {
		const store = setup();
		await store.save({ ...single(still('#ff0000'), 'A'), id: 'a' });
		await store.remove('a');
		expect(store.library()).toEqual([]);
	});

	it('keeps a pick on the desk under each device, in one step', async () => {
		const store = setup();
		store.setCovers([
			{ device: 'twinkly-left', columns: 4, mask: [true, false, true, false] },
			{
				device: 'twinkly-right',
				columns: 4,
				mask: [false, false, false, false],
			},
		]);

		expect(store.currentLayer()?.selection.devices).toEqual({
			'twinkly-left': {
				kind: 'cells',
				cells: [
					[0, 0],
					[0, 2],
				],
			},
			'twinkly-right': { kind: 'none' },
		});
		// The shapes are left alone: they are what carries a selection away.
		expect(store.currentLayer()?.selection.shapes).toEqual({});
	});

	it('duplicates a layer just above it, chosen, and the copy edits apart', () => {
		const store = setup();
		store.addLayer();
		store.setCovers([{ device: 'kbd', columns: 2, mask: [true, false] }]);
		store.editLayer(1, { blend: 'add', opacity: 0.5 });
		store.addLayer();

		store.duplicateLayer(1);

		const names = store.draft().layers.map(({ name }) => name);
		expect(names).toEqual(['Ambience', 'Layer 2', 'Layer 2 copy', 'Layer 3']);
		expect(store.layer()).toBe(2);
		const [, source, copy] = store.draft().layers;
		expect(copy?.selection).toEqual(source?.selection);
		expect(copy?.blend).toBe('add');
		expect(copy?.opacity).toBe(0.5);

		store.setAmbience(still('#ff0000'));
		expect(source?.effects[0]?.ambience).toEqual(still('#ffffff'));
		expect(store.currentEffect()?.ambience).toEqual(still('#ff0000'));
	});

	it('exports to a file, and imports it back beside what is kept', async () => {
		const store = setup();
		const night = { ...single(still('#0000ff'), 'Night desk'), id: 'night' };
		await store.save(night);

		expect(
			await store.exportCompositions(effectsFileOf([night], []), 'Night desk'),
		).toBe('~/Night desk.json');
		// The same id is taken: imported beside it, not over it.
		const file = await store.readEffectsFile();
		expect(file?.effects.map(({ name }) => name)).toEqual(['Night desk']);
		expect(await store.addCompositions(file?.effects ?? [])).toBe(1);
		expect(store.library().map(({ name }) => name)).toEqual([
			'Night desk',
			'Night desk',
		]);
		const [first, second] = store.library();
		expect(second?.id).not.toBe(first?.id);
	});

	it('refuses a file of another format, saying why', async () => {
		const store = setup();
		// A file exported before version 1 described its devices.
		const old = { format: 'moodlight-effects', version: 1, effects: [] };
		await store.exportCompositions(old as unknown as EffectsFile, 'Old');
		expect(await store.readEffectsFile()).toBeNull();
		expect(store.problem()).toMatch(/not in the format this version reads/);
	});

	it('imports nothing when no file was chosen', async () => {
		const store = setup();
		expect(await store.readEffectsFile()).toBeNull();
		expect(store.library()).toEqual([]);
	});

	it('gives a removed composition’s place to the next, or the one before', () => {
		const [a, b, c] = ['a', 'b', 'c'].map((id) => ({
			...single(still('#000000'), id),
			id,
		}));
		const library = [a, b, c] as Composition[];
		expect(nextAfter(library, 'a')?.id).toBe('b');
		expect(nextAfter(library, 'c')?.id).toBe('b');
		expect(nextAfter([a] as Composition[], 'a')).toBeUndefined();
	});
});
