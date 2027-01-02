import { readDeskHidden, writeDeskHidden } from './desk-hidden';

const storage = () => {
	const items = new Map<string, string>();
	return {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => items.set(key, value),
	} as unknown as Storage;
};

describe('the desk’s hidden devices, kept by the window', () => {
	it('reads back what it wrote', () => {
		const kept = storage();
		writeDeskHidden(kept, ['kbd', 'twinkly-left']);
		expect(readDeskHidden(kept)).toEqual(['kbd', 'twinkly-left']);
	});

	it('hides nothing when nothing was kept, or something odd', () => {
		expect(readDeskHidden(undefined)).toEqual([]);
		const odd = storage();
		odd.setItem('moodlight.deskHidden', '{"kbd": true}');
		expect(readDeskHidden(odd)).toEqual([]);
		odd.setItem('moodlight.deskHidden', 'not json');
		expect(readDeskHidden(odd)).toEqual([]);
	});
});
