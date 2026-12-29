import { computed, inject } from '@angular/core';
import {
	patchState,
	signalStore,
	withComputed,
	withMethods,
	withState,
} from '@ngrx/signals';
import { ContentApi } from '../content/content-api';
import type { Course } from '../../models/catalogue';
import type { Instructor } from '../../models/instructor';

type CatalogueState = {
	courses: Course[];
	instructor: Instructor | null;
	loaded: boolean;
};

export const CatalogueStore = signalStore(
	{ providedIn: 'root' },
	withState<CatalogueState>({
		courses: [],
		instructor: null,
		loaded: false,
	}),
	withComputed(({ courses }) => ({
		sellable: computed(() => courses().filter((c) => c.status !== 'planned')),
		planned: computed(() => courses().filter((c) => c.status === 'planned')),
	})),
	withMethods((store, content = inject(ContentApi)) => ({
		/** Loaded once; every page after the first reads the store. */
		async load(): Promise<void> {
			if (store.loaded()) {
				return;
			}
			// Both are read by every page, so the routes' resolver waits for both.
			const [{ courses }, instructor] = await Promise.all([
				content.catalogue(),
				content.instructor(),
			]);
			patchState(store, { courses, instructor, loaded: true });
		},
		find(slug: string): Course | undefined {
			return store.courses().find((c) => c.slug === slug);
		},
	})),
);
export type CatalogueStore = InstanceType<typeof CatalogueStore>;
