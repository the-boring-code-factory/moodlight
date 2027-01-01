import { array, maxLength, minLength, pipe, safeParse, string } from 'valibot';

/**
 * The devices hidden on the studio's desk, by participant id.
 *
 * A way of looking at the desk, not a setting of the lighting: a hidden
 * device is still lit, and the backend never reads this. So it lives with
 * the window's other preferences rather than in `desk.json`. A device gone
 * since leaves a dangling id, which hides nothing.
 */
const STORAGE_KEY = 'moodlight.deskHidden';

const Saved = pipe(
	array(pipe(string(), minLength(1), maxLength(128))),
	maxLength(256),
);

/** Parsed, not cast (root AGENTS.md §6): anything odd hides nothing. */
export function readDeskHidden(storage: Storage | undefined): string[] {
	const saved = storage?.getItem(STORAGE_KEY);
	if (!saved) return [];
	try {
		const parsed = safeParse(Saved, JSON.parse(saved));
		return parsed.success ? parsed.output : [];
	} catch {
		return [];
	}
}

/** Save it. Failure is ignored: a preference is not worth an error dialog. */
export function writeDeskHidden(
	storage: Storage | undefined,
	hidden: readonly string[],
): void {
	try {
		storage?.setItem(STORAGE_KEY, JSON.stringify(hidden));
	} catch {
		// Private browsing, a full quota — the choice lasts the session.
	}
}
