import { maxLength, minLength, pipe, safeParse, string } from 'valibot';

/**
 * The studio composition last edited, by id — what the studio opens, and
 * what its library shows chosen, when it is entered again.
 *
 * A way of resuming, not a setting of the lighting: the backend never reads
 * it, so it lives with the window's other preferences. A composition removed
 * since leaves a dangling id, which opens nothing.
 */
const STORAGE_KEY = 'moodlight.studioLast';

const Saved = pipe(string(), minLength(1), maxLength(128));

/** Parsed, not cast (root AGENTS.md §6): anything odd opens nothing. */
export function readStudioLast(storage: Storage | undefined): string | null {
	const parsed = safeParse(Saved, storage?.getItem(STORAGE_KEY));
	return parsed.success ? parsed.output : null;
}

/** Save it. Failure is ignored: a preference is not worth an error dialog. */
export function writeStudioLast(
	storage: Storage | undefined,
	id: string,
): void {
	try {
		storage?.setItem(STORAGE_KEY, id);
	} catch {
		// Private browsing, a full quota — it lasts the session.
	}
}
