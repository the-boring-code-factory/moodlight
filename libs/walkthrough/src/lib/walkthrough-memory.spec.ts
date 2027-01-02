import { allSeen, memoryOf, storedMemory } from './walkthrough-memory';

describe('walkthrough memory', () => {
	beforeEach(() => localStorage.clear());

	it('keeps the version seen, in localStorage, beside the others', () => {
		const memory = storedMemory(localStorage);
		expect(memory.seen('studio')).toBeNull();
		memory.remember('studio', 2);
		memory.remember('dashboard', 1);
		expect(storedMemory(localStorage).seen('studio')).toBe(2);
		expect(JSON.parse(localStorage.getItem('walkthrough.seen') ?? '')).toEqual({
			studio: 2,
			dashboard: 1,
		});
	});

	it('forgets what it cannot read, rather than failing', () => {
		localStorage.setItem('walkthrough.seen', 'not json');
		expect(storedMemory(localStorage).seen('studio')).toBeNull();
		expect(storedMemory(undefined).seen('studio')).toBeNull();
	});

	it('has a memory for tests, and one where everything was seen', () => {
		const memory = memoryOf({ studio: 1 });
		memory.remember('dashboard', 3);
		expect([memory.seen('studio'), memory.seen('dashboard')]).toEqual([1, 3]);
		expect(allSeen().seen('anything')).toBe(Number.POSITIVE_INFINITY);
	});
});
