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

type CatalogueState = { courses: Course[]; loaded: boolean };

export const CatalogueStore = signalStore(
	{ providedIn: 'root' },
	withState<CatalogueState>({ courses: [], loaded: false }),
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
			const { courses } = await content.catalogue();
			patchState(store, { courses, loaded: true });
		},
		find(slug: string): Course | undefined {
			return store.courses().find((c) => c.slug === slug);
		},
	})),
);
export type CatalogueStore = InstanceType<typeof CatalogueStore>;
