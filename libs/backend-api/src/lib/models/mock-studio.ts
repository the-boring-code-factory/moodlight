import type { Composition } from './composition';
import type { Placement } from './desk';
import type { Mock } from './mock';

/**
 * The studio's library and its desk, in memory, for the browser path — the
 * same rules as `studio.rs` and `desk.rs`: kept by name, a name saved again
 * replaced in place, a nameless one refused; a device placed twice refused.
 * Gone on reload, which is what a browser without a backend can honestly
 * offer.
 */
export function mockStudio(
	saved: Composition[] = [],
	placed: Placement[] = [],
): Pick<
	Mock,
	| 'compositions'
	| 'save_composition'
	| 'remove_composition'
	| 'export_compositions'
	| 'import_compositions'
	| 'desk'
	| 'set_desk'
> {
	let library = [...saved];
	// No file system in a browser: the last export is the file an import
	// reads back.
	let file: Record<string, unknown> | null = null;
	let desk = [...placed];
	return {
		desk: () => desk,
		set_desk: ({ placements }) => {
			const ids = placements.map(({ participant }) => participant);
			const twice = ids.find((id, index) => ids.indexOf(id) !== index);
			if (twice) throw new Error(`${twice} is placed twice`);
			desk = [...placements];
			return null;
		},
		compositions: () => library,
		save_composition: ({ composition }) => {
			if (!composition.name.trim()) {
				throw new Error('a composition needs a name to be saved');
			}
			const kept = composition.id
				? composition
				: { ...composition, id: crypto.randomUUID() };
			library = library.some(({ id }) => id === kept.id)
				? library.map((each) => (each.id === kept.id ? kept : each))
				: [...library, kept];
			return null;
		},
		remove_composition: ({ id }) => {
			library = library.filter((kept) => kept.id !== id);
			return null;
		},
		export_compositions: ({ file: written, suggested }) => {
			file = structuredClone(written);
			return `~/${suggested}.json`;
		},
		import_compositions: () => (file ? structuredClone(file) : null),
	};
}
