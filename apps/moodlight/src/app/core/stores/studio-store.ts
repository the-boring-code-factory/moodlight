import { moveItemInArray } from '@angular/cdk/drag-drop';
import { computed, inject } from '@angular/core';
import {
	patchState,
	signalStore,
	withComputed,
	withMethods,
	withState,
} from '@ngrx/signals';
import {
	type Ambience,
	BackendApi,
	type Blend,
	Composition,
	type Cover,
	coverOf,
	type Effect,
	EffectsFile,
	type Gesture,
	effectOf,
	type Layer,
	parsedList,
	single,
	still,
} from '@moodlight/backend-api';
import { getDotPath, safeParse } from 'valibot';
import { EditHistory } from './edit-history';

/**
 * The studio: the composition being built, and the library it is saved to.
 *
 * **Its own store**, like the wallpapers': what is saved in the studio is not
 * application state the dashboard needs, and a group holds a copy of what it
 * was given, never a reference into this list.
 *
 * The draft lives here rather than in the page so that leaving the studio
 * for the dashboard and coming back finds the work where it was left.
 */
type StudioState = {
	library: Composition[];
	/** What the last save or removal refused with, if it did. */
	problem: string | null;
	draft: Composition;
	/** Index into `draft.layers` — bottom is 0. */
	layer: number;
	/** Index into that layer's effects — bottom is 0. */
	effect: number;
};

const clamp = (index: number, length: number) =>
	Math.max(0, Math.min(index, length - 1));

/**
 * What a new composition starts as: one layer, one effect, everywhere — and
 * an id of its own, since it is saved as soon as it is edited.
 */
export const freshDraft = (name = ''): Composition => ({
	...single(still('#00ff00'), name),
	id: crypto.randomUUID(),
});

/** "Effect 3": the first such name the library does not hold yet. */
export function nextName(library: readonly Composition[]): string {
	const taken = new Set(library.map(({ name }) => name));
	let n = library.length + 1;
	while (taken.has(`Effect ${n}`)) n++;
	return `Effect ${n}`;
}

/**
 * What takes a removed composition's place: the next in the library, or the
 * one before when it was the last; nothing when it was alone.
 */
export const nextAfter = (
	library: readonly Composition[],
	id: string,
): Composition | undefined => {
	const index = library.findIndex((kept) => kept.id === id);
	if (index < 0) return undefined;
	return library[index + 1] ?? library[index - 1];
};

export const StudioStore = signalStore(
	{ providedIn: 'root' },
	withState<StudioState>({
		library: [],
		problem: null,
		draft: freshDraft(),
		layer: 0,
		effect: 0,
	}),
	withComputed((store) => ({
		currentLayer: computed<Layer | undefined>(
			() => store.draft().layers[store.layer()],
		),
		currentEffect: computed<Effect | undefined>(
			() => store.draft().layers[store.layer()]?.effects[store.effect()],
		),
		/** Whether the draft is in the library — saved at least once. */
		saved: computed(() =>
			store.library().some((kept) => kept.id === store.draft().id),
		),
	})),
	withMethods(
		(store, backendApi = inject(BackendApi), history = inject(EditHistory)) => {
			/** Replaces the draft's layers through `change`, keeping the rest. */
			const layers = (change: (layers: Layer[]) => Layer[]) =>
				patchState(store, ({ draft }) => ({
					draft: { ...draft, layers: change([...draft.layers]) },
				}));

			/** Edits one layer, by index. */
			const editLayer = (index: number, change: (layer: Layer) => Layer) =>
				layers((all) =>
					all.map((layer, i) => (i === index ? change(layer) : layer)),
				);

			/** Edits the current layer's effects. */
			const effects = (change: (effects: Effect[]) => Effect[]) =>
				editLayer(store.layer(), (layer) => ({
					...layer,
					effects: change([...layer.effects]),
				}));

			const attempt = async (run: () => Promise<unknown>): Promise<boolean> => {
				try {
					await run();
					patchState(store, { problem: null });
					return true;
				} catch (thrown) {
					patchState(store, {
						problem: thrown instanceof Error ? thrown.message : String(thrown),
					});
					return false;
				} finally {
					await getLibrary();
				}
			};

			const getLibrary = async (): Promise<Composition[]> => {
				try {
					// Parsed, per item: one composition this build cannot read must
					// not cost the reader the others.
					const library = parsedList(
						Composition,
						await backendApi.invoke('compositions', {}),
						'compositions',
					);
					patchState(store, { library });
				} catch (reason) {
					console.warn('[moodlight] could not read the compositions', reason);
				}
				return store.library();
			};

			/** What an edit changes, and what undoing it puts back. */
			const snapshot = () => ({
				draft: store.draft(),
				layer: store.layer(),
				effect: store.effect(),
			});

			/**
			 * An edit made as a command: done at once, recorded with what it
			 * changed so Undo can put it back. The draft is replaced, never
			 * mutated, so an edit that changed nothing leaves the same object.
			 */
			const recorded =
				<A extends unknown[]>(
					label: string | ((...args: A) => string),
					run: (...args: A) => void,
					merge?: (...args: A) => string,
				) =>
				(...args: A): void => {
					const before = snapshot();
					run(...args);
					const after = snapshot();
					if (before.draft === after.draft) return;
					history.record({
						label: typeof label === 'function' ? label(...args) : label,
						merge: merge?.(...args),
						undo: () => patchState(store, before),
						redo: () => patchState(store, after),
					});
				};

			const methods = {
				getLibrary,

				/** Saves under its id, replacing what was kept under it. */
				save: (composition: Composition = store.draft()) =>
					attempt(() => backendApi.invoke('save_composition', { composition })),

				remove: (id: string) =>
					attempt(() => backendApi.invoke('remove_composition', { id })),

				/**
				 * Writes a file of effects (`effectsFileOf`) where the user picks.
				 * Where, or `null` when the dialog was dismissed — or the write
				 * refused, said in `problem`.
				 */
				async exportCompositions(
					file: EffectsFile,
					suggested: string,
				): Promise<string | null> {
					let path: string | null = null;
					await attempt(async () => {
						path = await backendApi.invoke('export_compositions', {
							file,
							suggested,
						});
					});
					return path;
				},

				/**
				 * A file of effects the user picks, validated whole — for the
				 * import dialog to offer. `null` when the dialog was dismissed, or
				 * the file refused, said in `problem`.
				 */
				async readEffectsFile(): Promise<EffectsFile | null> {
					let read: EffectsFile | null = null;
					await attempt(async () => {
						const answer = await backendApi.invoke('import_compositions', {});
						if (answer === null) return;
						const file = safeParse(EffectsFile, answer);
						if (!file.success) {
							const issue = file.issues[0];
							const where = getDotPath(issue);
							throw new Error(
								`This file is not in the format this version reads (${where ? `${where}: ` : ''}${issue.message}).`,
							);
						}
						read = file.output;
					});
					return read;
				},

				/**
				 * Adds imported compositions to the library. One whose id the
				 * library already holds is added beside it, with an id of its own.
				 * How many were added — `null` when the backend refused, said in
				 * `problem`.
				 */
				async addCompositions(
					compositions: readonly Composition[],
				): Promise<number | null> {
					let added: number | null = null;
					await attempt(async () => {
						const taken = new Set(store.library().map(({ id }) => id));
						for (const composition of compositions) {
							const id =
								composition.id && !taken.has(composition.id)
									? composition.id
									: crypto.randomUUID();
							taken.add(id);
							await backendApi.invoke('save_composition', {
								composition: { ...composition, id },
							});
						}
						added = compositions.length;
					});
					return added;
				},

				// ── the draft ─────────────────────────────────────────────────────

				/**
				 * Starts from a composition — one from the library, or a group's.
				 * One without an id (a group's own copy) gets one, and is saved as
				 * a new composition once edited.
				 */
				open(composition: Composition): void {
					const draft = structuredClone(composition);
					if (!draft.id) draft.id = crypto.randomUUID();
					patchState(store, {
						draft,
						layer: clamp(
							composition.layers.length - 1,
							composition.layers.length,
						),
						effect: 0,
						problem: null,
					});
				},

				/** A new composition, named "Effect N", with an id of its own. */
				startOver(): void {
					patchState(store, {
						draft: freshDraft(nextName(store.library())),
						layer: 0,
						effect: 0,
					});
				},

				rename(name: string): void {
					patchState(store, ({ draft }) => ({ draft: { ...draft, name } }));
				},

				/**
				 * A name given on saving, to a composition that had none — not an
				 * edit of the user's, so not recorded for Undo.
				 */
				nameIfBlank(): void {
					if (store.draft().name.trim()) return;
					const name = nextName(store.library());
					patchState(store, ({ draft }) => ({ draft: { ...draft, name } }));
				},

				selectLayer(index: number): void {
					patchState(store, {
						layer: clamp(index, store.draft().layers.length),
						effect: 0,
					});
				},

				selectEffect(index: number): void {
					patchState(store, {
						effect: clamp(index, store.currentLayer()?.effects.length ?? 0),
					});
				},

				/**
				 * A new layer on top, covering nothing yet, and selected: what is
				 * picked on the desk next is what it lands on.
				 */
				addLayer(): void {
					const count = store.draft().layers.length;
					layers((all) => [
						...all,
						{
							name: `Layer ${count + 1}`,
							visible: true,
							blend: 'over',
							opacity: 1,
							selection: {
								devices: {},
								shapes: {},
								otherwise: false,
								gestures: {},
							},
							effects: [effectOf(still('#ffffff'))],
						},
					]);
					patchState(store, { layer: count, effect: 0 });
				},

				/**
				 * A copy of a layer — its selection, its effect, how it lands —
				 * just above it, and chosen: the way to stack two effects on the
				 * same elements, a layer holding one effect each.
				 */
				duplicateLayer(index: number): void {
					const source = store.draft().layers[index];
					if (!source) return;
					const copy: Layer = structuredClone(source);
					copy.name = `${source.name} copy`;
					layers((all) => [
						...all.slice(0, index + 1),
						copy,
						...all.slice(index + 1),
					]);
					patchState(store, { layer: index + 1, effect: 0 });
				},

				removeLayer(index: number): void {
					layers((all) => all.filter((_, i) => i !== index));
					patchState(store, ({ draft, layer }) => ({
						layer: clamp(
							layer > index ? layer - 1 : layer,
							draft.layers.length,
						),
						effect: 0,
					}));
				},

				moveLayer(from: number, to: number): void {
					layers((all) => {
						moveItemInArray(all, from, to);
						return all;
					});
					patchState(store, { layer: to });
				},

				editLayer(index: number, change: Partial<Layer>): void {
					editLayer(index, (layer) => ({ ...layer, ...change }));
				},

				/**
				 * What the current layer covers on one shape of device. A mask that
				 * takes everything or nothing is stored as such — a 132-cell list of
				 * `true` says less than "all", and survives a resize worse.
				 */
				setCover(
					shape: string,
					mask: readonly boolean[],
					columns: number,
				): void {
					const cover: Cover = coverOf(mask, columns);
					editLayer(store.layer(), (layer) => ({
						...layer,
						selection: {
							...layer.selection,
							shapes: { ...layer.selection.shapes, [shape]: cover },
						},
					}));
				},

				/** This shape follows `otherwise` again, like any it does not name. */
				/** Several shapes at once: one pick on the desk, one step to undo. */
				/**
				 * A pick on the desk: what each device it changed now covers, kept
				 * under the device itself (`selection.devices`).
				 */
				setCovers(
					changes: readonly {
						device: string;
						mask: readonly boolean[];
						columns: number;
						/** How it was made (STU-35), kept beside the cells. */
						gestures?: readonly Gesture[];
					}[],
				): void {
					editLayer(store.layer(), (layer) => ({
						...layer,
						selection: {
							...layer.selection,
							devices: {
								...layer.selection.devices,
								...Object.fromEntries(
									changes.map(({ device, mask, columns }) => [
										device,
										coverOf(mask, columns),
									]),
								),
							},
							gestures: {
								...layer.selection.gestures,
								...Object.fromEntries(
									changes.flatMap(({ device, gestures }) =>
										gestures ? [[device, [...gestures]]] : [],
									),
								),
							},
						},
					}));
				},

				forgetShape(shape: string): void {
					editLayer(store.layer(), (layer) => {
						const rest = Object.fromEntries(
							Object.entries(layer.selection.shapes ?? {}).filter(
								([named]) => named !== shape,
							),
						);
						return {
							...layer,
							selection: { ...layer.selection, shapes: rest },
						};
					});
				},

				/** On a shape the layer does not name: the whole device, or nothing. */
				setOtherwise(otherwise: boolean): void {
					editLayer(store.layer(), (layer) => ({
						...layer,
						selection: { ...layer.selection, otherwise },
					}));
				},

				/** A new effect on top of the current layer, and selected. */
				addEffect(): void {
					const count = store.currentLayer()?.effects.length ?? 0;
					effects((all) => [
						...all,
						{ ...effectOf(still('#ffffff')), blend: 'lighter' as Blend },
					]);
					patchState(store, { effect: count });
				},

				removeEffect(index: number): void {
					effects((all) => all.filter((_, i) => i !== index));
					patchState(store, ({ effect }) => ({
						effect: clamp(
							effect > index ? effect - 1 : effect,
							store.currentLayer()?.effects.length ?? 0,
						),
					}));
				},

				moveEffect(from: number, to: number): void {
					effects((all) => {
						moveItemInArray(all, from, to);
						return all;
					});
					patchState(store, { effect: to });
				},

				editEffect(index: number, change: Partial<Effect>): void {
					effects((all) =>
						all.map((effect, i) =>
							i === index ? { ...effect, ...change } : effect,
						),
					);
				},

				/** The effect's ambience, from the panel. */
				setAmbience(ambience: Ambience): void {
					effects((all) =>
						all.map((effect, i) =>
							i === store.effect() ? { ...effect, ambience } : effect,
						),
					);
				},
			};

			return {
				...methods,
				open: recorded(
					(composition: Composition) =>
						`Open ${composition.name || 'a composition'}`,
					methods.open,
				),
				startOver: recorded('Start over', methods.startOver),
				rename: recorded('Rename', methods.rename, () => 'rename'),
				addLayer: recorded('Add a layer', methods.addLayer),
				removeLayer: recorded('Remove a layer', methods.removeLayer),
				duplicateLayer: recorded('Duplicate a layer', methods.duplicateLayer),
				moveLayer: recorded('Move a layer', methods.moveLayer),
				editLayer: recorded(
					(_: number, change: Partial<Layer>) =>
						'visible' in change
							? change.visible
								? 'Show a layer'
								: 'Hide a layer'
							: 'Change a layer',
					methods.editLayer,
					(index: number, change: Partial<Layer>) =>
						`layer-${index}-${Object.keys(change).join()}`,
				),
				setCover: recorded(
					'Pick LEDs',
					methods.setCover,
					(shape) => `cover-${shape}`,
				),
				setCovers: recorded('Pick LEDs', methods.setCovers),
				forgetShape: recorded('Forget a shape', methods.forgetShape),
				setOtherwise: recorded(
					'Change what other shapes take',
					methods.setOtherwise,
				),
				addEffect: recorded('Add an effect', methods.addEffect),
				removeEffect: recorded('Remove an effect', methods.removeEffect),
				moveEffect: recorded('Move an effect', methods.moveEffect),
				editEffect: recorded(
					'Change an effect',
					methods.editEffect,
					(index, change) => `effect-${index}-${Object.keys(change).join()}`,
				),
				setAmbience: recorded(
					'Change the effect',
					methods.setAmbience,
					() => `ambience-${store.layer()}-${store.effect()}`,
				),
			};
		},
	),
);
export type StudioStore = InstanceType<typeof StudioStore>;
