import { computed, inject } from '@angular/core';
import {
	patchState,
	signalStore,
	withComputed,
	withMethods,
	withState,
} from '@ngrx/signals';
import {
	BackendApi,
	type GroupId,
	Placement,
	parsedList,
} from '@moodlight/backend-api';
import { drawingOf } from '../models/desk-drawing';
import { readDeskHidden, writeDeskHidden } from '../models/desk-hidden';
import { arrange, type Placed } from '../models/desk-layout';
import { ApplicationStore } from './application-store';
import { WallpapersStore } from './wallpapers-store';
import { EditHistory } from './edit-history';

/**
 * The studio's desk: every device Moodlight can light, where it stands —
 * and which of them it shows, group by group.
 *
 * Only what the user moved is saved (`desk.json`); every other device is
 * placed by kind (`arrange`), so a device found tomorrow takes a sensible
 * place without anything being written.
 */
type DeskState = {
	saved: Placement[];
	/** What the last save refused with, if it did. */
	problem: string | null;
	/**
	 * The groups turned off in the bar over the desk. Kept as the ones off
	 * rather than the ones on, so a group made later shows at once. Not
	 * saved, and not an edit: a way of looking, like the zoom.
	 */
	hidden: GroupId[];
	/**
	 * The studio composition the desk composes, by id — `null` outside the
	 * studio. While set, the groups on are not a way of looking but a fact:
	 * the ones following it, read from the groups themselves.
	 */
	composing: string | null;
	/**
	 * The devices hidden on the desk: drawn as ghosts, left out of the whole
	 * desk's frame and of picks. Still lit — hiding is a way of looking,
	 * like the zoom. Kept by the window (`desk-hidden.ts`), never undone.
	 */
	ghosts: string[];
};

const storage = () =>
	typeof localStorage === 'undefined' ? undefined : localStorage;

/** A group as the bar over the desk offers it: its devices on the desk. */
export type DeskGroup = { id: GroupId; name: string; members: string[] };

/** Degrees, kept between 0 and 360. */
const turned = (degrees: number) => ((degrees % 360) + 360) % 360;

export const DeskStore = signalStore(
	{ providedIn: 'root' },
	withState<DeskState>(() => ({
		saved: [],
		problem: null,
		hidden: [],
		composing: null,
		ghosts: readDeskHidden(storage()),
	})),
	withComputed(
		(
			store,
			app = inject(ApplicationStore),
			wallpapers = inject(WallpapersStore),
		) => {
			/**
			 * The devices on the desk. Every device the application found and can
			 * light — a WiZ bulb or an Alienware is found only while its source is
			 * switched on — drawn and placed.
			 */
			const placed = computed<Placed[]>(() =>
				arrange(
					app.devices().flatMap((device) => {
						const drawing = drawingOf(device);
						return drawing ? [{ device, drawing }] : [];
					}),
					store.saved(),
				),
			);

			/**
			 * The groups with a device on the desk, as the bar offers them. A
			 * composition is given to a group, so the desk shows groups.
			 */
			const groups = computed<DeskGroup[]>(() => {
				const here = new Set(placed().map(({ device }) => device.id));
				return app.groups().flatMap(({ group }) => {
					const members = group.members.filter((id) => here.has(id));
					return members.length
						? [{ id: group.id, name: group.name, members }]
						: [];
				});
			});

			/**
			 * The groups turned on in the bar. While a composition is open, the
			 * ones that follow it — a group fed by the show follows the show,
			 * whatever it last followed; otherwise the ones not turned off.
			 */
			const shownGroups = computed<GroupId[]>(() => {
				const composing = store.composing();
				if (composing === null) {
					return groups()
						.map(({ id }) => id)
						.filter((id) => !store.hidden().includes(id));
				}
				const fed = new Set(wallpapers.show().targets);
				const follows = new Map(
					app.groups().map(({ group }) => [group.id, group.follows]),
				);
				return groups()
					.map(({ id }) => id)
					.filter((id) => !fed.has(id) && follows.get(id) === composing);
			});

			/**
			 * What each group on the desk follows, in words — for the bar to say
			 * why one is off. Nothing for a group following nothing.
			 */
			const following = computed<ReadonlyMap<GroupId, 'show' | string>>(() => {
				const fed = new Set(wallpapers.show().targets);
				return new Map(
					app
						.groups()
						.flatMap(({ group }): [GroupId, string][] =>
							fed.has(group.id)
								? [[group.id, 'show']]
								: group.follows
									? [[group.id, group.follows]]
									: [],
						),
				);
			});

			/**
			 * What the desk draws and picks on: the devices of the groups turned
			 * on. A device in no group is never drawn — nothing could take what
			 * is composed on it.
			 */
			const shown = computed<Placed[]>(() => {
				const on = new Set(shownGroups());
				const members = new Set(
					groups()
						.filter(({ id }) => on.has(id))
						.flatMap(({ members }) => members),
				);
				return placed().filter(({ device }) => members.has(device.id));
			});

			/** The devices on the desk not hidden: what is framed and picked. */
			const visible = computed<Placed[]>(() => {
				const ghosts = new Set(store.ghosts());
				return shown().filter(({ device }) => !ghosts.has(device.id));
			});

			return { placed, groups, shownGroups, following, shown, visible };
		},
	),
	withMethods(
		(store, backendApi = inject(BackendApi), history = inject(EditHistory)) => {
			const write = async (saved: Placement[]): Promise<boolean> => {
				const before = store.saved();
				// At once, so a drag or a held arrow key is not held back by the
				// round trip; put back if the backend refuses.
				patchState(store, { saved, problem: null });
				try {
					await backendApi.invoke('set_desk', { placements: saved });
					return true;
				} catch (reason) {
					patchState(store, { saved: before, problem: String(reason) });
					return false;
				}
			};

			return {
				/**
				 * The studio composition the desk composes — the groups on become
				 * its followers — or `null` to look freely again.
				 */
				compose(id: string | null): void {
					patchState(store, { composing: id });
				},

				/** Shows the devices of these groups, and hides the others'. */
				showGroups(ids: readonly GroupId[]): void {
					patchState(store, {
						hidden: store
							.groups()
							.map(({ id }) => id)
							.filter((id) => !ids.includes(id)),
					});
				},

				/** Hides these devices, or shows them again. */
				setHidden(ids: readonly string[], hidden: boolean): void {
					const rest = store.ghosts().filter((id) => !ids.includes(id));
					const ghosts = hidden ? [...rest, ...ids] : rest;
					patchState(store, { ghosts });
					writeDeskHidden(storage(), ghosts);
				},

				/** Hides every device on the desk but this one. */
				isolate(id: string): void {
					const ghosts = [
						...store
							.ghosts()
							.filter((one) =>
								store.shown().every(({ device }) => device.id !== one),
							),
						...store
							.shown()
							.map(({ device }) => device.id)
							.filter((one) => one !== id),
					];
					patchState(store, { ghosts });
					writeDeskHidden(storage(), ghosts);
				},

				/** Restores one device's initial position: its place by kind. */
				resetPlace(participant: string): Promise<boolean> {
					const before = store.saved();
					if (!before.some((kept) => kept.participant === participant)) {
						return Promise.resolve(true);
					}
					const after = before.filter(
						(kept) => kept.participant !== participant,
					);
					const name =
						store.placed().find(({ device }) => device.id === participant)
							?.device.name ?? 'a device';
					history.record({
						label: `Restore the initial position of ${name}`,
						undo: () => write(before),
						redo: () => write(after),
					});
					return write(after);
				},

				async load(): Promise<void> {
					try {
						const saved = parsedList(
							Placement,
							await backendApi.invoke('desk', {}),
							'desk',
						);
						patchState(store, { saved });
					} catch (reason) {
						console.warn('[moodlight] could not read the desk', reason);
					}
				},

				/** Moves a device to a place — and turns it, when told how far. */
				place(
					participant: string,
					x: number,
					y: number,
					rotation?: number,
				): Promise<boolean> {
					const current = store
						.placed()
						.find(({ device }) => device.id === participant)?.placement;
					const placement: Placement = {
						participant,
						x: Math.round(x * 10) / 10,
						y: Math.round(y * 10) / 10,
						rotation: turned(rotation ?? current?.rotation ?? 0),
					};
					const before = store.saved();
					const after = [
						...before.filter((kept) => kept.participant !== participant),
						placement,
					];
					const name =
						store.placed().find(({ device }) => device.id === participant)
							?.device.name ?? 'a device';
					const turning =
						rotation !== undefined && rotation !== current?.rotation;
					history.record({
						label: `${turning ? 'Turn' : 'Move'} ${name}`,
						// A held arrow key is one move, not forty.
						merge: `desk-${participant}`,
						undo: () => write(before),
						redo: () => write(after),
					});
					return write(after);
				},

				/** Forgets every move: each device goes back to its place by kind. */
				arrangeAgain(): Promise<boolean> {
					const before = store.saved();
					if (before.length) {
						history.record({
							label: 'Reset the arrangement',
							undo: () => write(before),
							redo: () => write([]),
						});
					}
					return write([]);
				},
			};
		},
	),
);
export type DeskStore = InstanceType<typeof DeskStore>;
