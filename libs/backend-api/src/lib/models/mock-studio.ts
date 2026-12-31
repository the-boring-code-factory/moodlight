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
	| 'desk'
	| 'set_desk'
> {
	let library = [...saved];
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
			library = library.some((kept) => kept.name === composition.name)
				? library.map((kept) =>
						kept.name === composition.name ? composition : kept,
					)
				: [...library, composition];
			return null;
		},
		remove_composition: ({ name }) => {
			library = library.filter((kept) => kept.name !== name);
			return null;
		},
	};
}
