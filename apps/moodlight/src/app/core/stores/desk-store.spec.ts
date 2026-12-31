import { TestBed } from '@angular/core/testing';
import {
	type Mock,
	mockStudio,
	provideBackendApi,
	unusedCommands,
	withMock,
} from '@moodlight/backend-api';
import { ApplicationStore } from './application-store';
import { DeskStore } from './desk-store';

const setup = (mock: Partial<Mock> = {}) => {
	const backend = { ...unusedCommands(), ...mockStudio(), ...mock } as Mock;
	TestBed.configureTestingModule({
		providers: [provideBackendApi(withMock(backend))],
	});
	return {
		desk: TestBed.inject(DeskStore),
		app: TestBed.inject(ApplicationStore),
		backend,
	};
};

describe('DeskStore', () => {
	it('saves a move, rounded and turned back within a turn, and reads it back', async () => {
		const { desk } = setup();
		expect(await desk.place('kbd', 12.34, -5, 370)).toBe(true);

		await desk.load();
		expect(desk.saved()).toEqual([
			{ participant: 'kbd', x: 12.3, y: -5, rotation: 10 },
		]);
	});

	it('forgets every move when arranged again', async () => {
		const { desk } = setup(
			mockStudio([], [{ participant: 'kbd', x: 1, y: 2, rotation: 0 }]),
		);
		await desk.load();
		expect(desk.saved()).toHaveLength(1);
		await desk.arrangeAgain();
		await desk.load();
		expect(desk.saved()).toEqual([]);
	});

	it('drops a placement it cannot read, and keeps the others', async () => {
		const { desk } = setup({
			desk: () => [
				{ participant: 'kbd', x: 1, y: 2, rotation: 0 },
				{ participant: 'far', x: 1e9, y: 0, rotation: 0 },
			],
		});
		await desk.load();
		expect(desk.saved().map(({ participant }) => participant)).toEqual(['kbd']);
	});

	it('puts back a move the backend refused, and says why', async () => {
		const { desk } = setup({
			set_desk: () => {
				throw new Error('kbd is placed twice');
			},
		});
		expect(await desk.place('kbd', 1, 1)).toBe(false);
		expect(desk.saved()).toEqual([]);
		expect(desk.problem()).toMatch(/placed twice/);
	});

	it('draws every device found that has a light, and only those', async () => {
		const { desk, app } = setup({
			devices: () => [
				{
					serial: 'kbd',
					kind: 'keyboard',
					vendor_id: 0x1532,
					product_id: 0x226,
					name: 'Huntsman',
				},
				{
					serial: 'cam',
					kind: 'streaming',
					vendor_id: 0x1532,
					product_id: 0xe03,
					name: 'Kiyo',
				},
			],
		});
		await app.getDevices();
		expect(desk.placed().map(({ device }) => device.id)).toEqual(['kbd']);
	});
});
