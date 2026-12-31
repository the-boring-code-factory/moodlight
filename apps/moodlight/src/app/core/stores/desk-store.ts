import { computed, inject } from '@angular/core';
import {
	patchState,
	signalStore,
	withComputed,
	withMethods,
	withState,
} from '@ngrx/signals';
import { BackendApi, Placement, parsedList } from '@moodlight/backend-api';
import { drawingOf } from '../models/desk-drawing';
import { arrange, type Placed } from '../models/desk-layout';
import { ApplicationStore } from './application-store';
import { EditHistory } from './edit-history';

/**
 * The studio's desk: every device Moodlight can light, where it stands.
 *
 * Only what the user moved is saved (`desk.json`); every other device is
 * placed by kind (`arrange`), so a device found tomorrow takes a sensible
 * place without anything being written.
 */
type DeskState = {
	saved: Placement[];
	/** What the last save refused with, if it did. */
	problem: string | null;
};

/** Degrees, kept between 0 and 360. */
const turned = (degrees: number) => ((degrees % 360) + 360) % 360;

export const DeskStore = signalStore(
	{ providedIn: 'root' },
	withState<DeskState>({ saved: [], problem: null }),
	withComputed((store, app = inject(ApplicationStore)) => ({
		/**
		 * The devices on the desk. Every device the application found and can
		 * light — a WiZ bulb or an Alienware is found only while its source is
		 * switched on — drawn and placed.
		 */
		placed: computed<Placed[]>(() =>
			arrange(
				app.devices().flatMap((device) => {
					const drawing = drawingOf(device);
					return drawing ? [{ device, drawing }] : [];
				}),
				store.saved(),
			),
		),
	})),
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
