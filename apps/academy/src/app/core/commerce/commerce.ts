import { Injectable, type Signal, signal } from '@angular/core';
import { array, safeParse, string } from 'valibot';
import type { Course } from '../../models/catalogue';

/**
 * Buying a course, and knowing which ones were bought.
 *
 * Abstract so the pages never know who sells: the mock below in the browser,
 * Paddle in production. Same shape as `BackendApi` in the desktop app.
 */
export abstract class Commerce {
	/** True when nothing is really charged — the pages say so. */
	abstract readonly demo: boolean;
	/** Slugs of the courses this visitor owns. */
	abstract readonly owned: Signal<ReadonlySet<string>>;
	/** Starts a purchase; resolves true once the course is owned. */
	abstract checkout(course: Course): Promise<boolean>;
}

const STORAGE_KEY = 'academy.owned';
const OwnedCourses = array(string());

/**
 * Every purchase succeeds and is kept in this browser's storage.
 *
 * Storage is outside the application, so it is parsed like any other external
 * value: a hand-edited or stale entry is dropped rather than trusted.
 */
@Injectable()
export class MockCommerce extends Commerce {
	readonly demo = true;
	readonly #owned = signal<ReadonlySet<string>>(this.#read());
	readonly owned = this.#owned.asReadonly();

	async checkout(course: Course): Promise<boolean> {
		const next = new Set(this.#owned());
		next.add(course.slug);
		this.#owned.set(next);
		localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
		return true;
	}

	#read(): ReadonlySet<string> {
		try {
			const raw: unknown = JSON.parse(
				localStorage.getItem(STORAGE_KEY) ?? '[]',
			);
			const result = safeParse(OwnedCourses, raw);
			return new Set(result.success ? result.output : []);
		} catch {
			return new Set();
		}
	}
}
