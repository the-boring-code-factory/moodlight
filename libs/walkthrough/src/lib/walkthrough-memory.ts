import { InjectionToken } from '@angular/core';

/**
 * Which walkthroughs were seen, and at which version — so one starts on its
 * own only on a first visit, or when its page has changed since.
 */
export interface WalkthroughMemory {
	/** The version last seen, or `null` for never. */
	seen(id: string): number | null;
	remember(id: string, version: number): void;
}

const KEY = 'walkthrough.seen';

/** Kept in `localStorage`; a browser that refuses it forgets, and says nothing. */
export function storedMemory(
	storage: Storage | undefined = globalThis.localStorage,
): WalkthroughMemory {
	const read = (): Record<string, number> => {
		try {
			const parsed: unknown = JSON.parse(storage?.getItem(KEY) ?? '{}');
			return parsed && typeof parsed === 'object'
				? (parsed as Record<string, number>)
				: {};
		} catch {
			return {};
		}
	};
	return {
		seen: (id) => {
			const version = read()[id];
			return typeof version === 'number' ? version : null;
		},
		remember: (id, version) => {
			try {
				storage?.setItem(KEY, JSON.stringify({ ...read(), [id]: version }));
			} catch {
				// Private browsing, a full disk: it shows again next time.
			}
		},
	};
}

/** Kept in memory: for tests, and stories that start one by hand. */
export function memoryOf(seen: Record<string, number> = {}): WalkthroughMemory {
	const kept = { ...seen };
	return {
		seen: (id) => kept[id] ?? null,
		remember: (id, version) => {
			kept[id] = version;
		},
	};
}

/**
 * Every walkthrough already seen: what end-to-end tests and story plays
 * provide, so no walkthrough opens over what they drive.
 */
export const allSeen = (): WalkthroughMemory => ({
	seen: () => Number.POSITIVE_INFINITY,
	remember: () => undefined,
});

export const WALKTHROUGH_MEMORY = new InjectionToken<WalkthroughMemory>(
	'WALKTHROUGH_MEMORY',
	{ providedIn: 'root', factory: () => storedMemory() },
);
