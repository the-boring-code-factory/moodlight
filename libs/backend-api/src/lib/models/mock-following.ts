import type { ColourSource } from './ambience';
import type { GroupStatus } from './group';
import type { Mock } from './mock';
import type { Slideshow } from './slideshow';

/**
 * Whether two colour sources show the same colours from the same place —
 * drift and repeats aside. The mirror of `ColourSource::same_colours`.
 */
export function sameColours(a: ColourSource, b: ColourSource): boolean {
	const origin = (source: ColourSource) => JSON.stringify(source.origin);
	return (
		a.colours.length === b.colours.length &&
		a.colours.every(
			(colour, i) => colour.toLowerCase() === b.colours[i]?.toLowerCase(),
		) &&
		origin(a) === origin(b)
	);
}

/** An answer, whether the mock holds a value or a function of the args. */
async function answer<T>(entry: unknown, args: unknown): Promise<T> {
	return (typeof entry === 'function' ? await entry(args) : entry) as T;
}

/**
 * The rule the backend keeps between the groups and the show, kept here too:
 * **a group given other colours stops following the show** — or the next
 * picture would undo the reader's choice. Wraps a mock that has both the
 * groups and the slideshow, as the application's does.
 *
 * ⚠️ Nothing is announced: the mock cannot fire `slideshow_changed` from in
 * here. The window re-reads who follows after changing a group, in both
 * modes, so it does not depend on the event.
 */
export function withShowFollowing(mock: Mock): Mock {
	const setAmbience = mock.set_group_ambience;
	const setComposition = mock.set_group_composition;
	const follow = mock.follow_composition;
	const setShow = mock.set_slideshow;
	const release = async (ids: readonly number[]) => {
		const show = await answer<Slideshow>(mock.slideshow, {});
		if (!ids.some((id) => show.targets.includes(id))) return;
		await answer(setShow, {
			show: {
				...show,
				targets: show.targets.filter((id) => !ids.includes(id)),
			},
		});
	};
	return {
		...mock,
		// Following a studio composition ends following the show…
		follow_composition: async (args) => {
			const result = await answer<null>(follow, args);
			await release(args.ids);
			return result;
		},
		// …and joining the show ends following a studio composition: the
		// group keeps what it draws, and follows one thing.
		set_slideshow: async (args) => {
			const before = await answer<Slideshow>(mock.slideshow, {});
			const result = await answer<null>(setShow, args);
			const joined = args.show.targets.filter(
				(id) => !before.targets.includes(id),
			);
			const statuses = await answer<GroupStatus[]>(mock.groups, {});
			for (const { group } of statuses) {
				if (!joined.includes(group.id) || !group.follows) continue;
				await (group.composition
					? answer(setComposition, {
							id: group.id,
							composition: group.composition,
						})
					: answer(setAmbience, { id: group.id, ambience: group.ambience }));
			}
			return result;
		},
		set_group_ambience: async (args) => {
			const statuses = await answer<GroupStatus[]>(mock.groups, {});
			const before = statuses.find((status) => status.group.id === args.id)
				?.group.ambience;

			const result = await answer<null>(setAmbience, args);

			if (before && !sameColours(before.colour, args.ambience.colour)) {
				const show = await answer<Slideshow>(mock.slideshow, {});
				if (show.targets.includes(args.id)) {
					await answer(mock.set_slideshow, {
						show: {
							...show,
							targets: show.targets.filter((id) => id !== args.id),
						},
					});
				}
			}
			return result;
		},
		// A composition replaces the colours whatever they were.
		set_group_composition: async (args) => {
			const result = await answer<null>(setComposition, args);
			const show = await answer<Slideshow>(mock.slideshow, {});
			if (show.targets.includes(args.id)) {
				await answer(mock.set_slideshow, {
					show: {
						...show,
						targets: show.targets.filter((id) => id !== args.id),
					},
				});
			}
			return result;
		},
	};
}
