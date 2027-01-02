import type { Walkthrough } from '@moodlight/walkthrough';

/** What the studio does to the page for a step to show its part. */
export type StudioStage = {
	/** The Devices or the Layers tab, beside the desk — its drawer opened, on a narrow window. */
	showSide(side: 'devices' | 'layers'): void;
	/** The chosen layer's effect, under them. */
	showEffect(): void;
	/** The library's drawer, up. */
	openLibrary(): void;
};

/**
 * The studio presenting itself (STU-18): the desk, its tools and groups,
 * the two tabs beside it, the chosen layer's effect, then the library.
 * Raise `version` when the page changes enough to be shown again.
 */
export const studioWalkthrough = (stage: StudioStage): Walkthrough => ({
	id: 'studio',
	version: 1,
	label: 'The effect studio',
	steps: [
		{
			anchor: 'desk',
			title: 'The desk',
			body: 'Every device Moodlight can light, where it stands, running the effect you are building. Drag a device to match your real desk; the wheel zooms.',
			placement: 'end',
		},
		{
			anchor: 'desk-tools',
			title: 'The tools',
			body: 'Hand (H) pans, Move (V) arranges the devices. Select (S), Rectangle (M), Ellipse (E) and Lasso (L) pick the LEDs a layer lights — Shift adds, Alt takes away. Undo and redo are at the bottom.',
			placement: 'end',
		},
		{
			anchor: 'desk-groups',
			title: 'Groups',
			body: 'The groups turned on here are the ones the open effect lights: turning one on makes it follow this effect.',
			placement: 'below',
		},
		{
			anchor: 'side',
			title: 'Devices',
			body: 'The devices on the desk, each with an eye: hide one to work on the others. Hiding is a way of looking, it changes nothing lit.',
			placement: 'start',
			before: () => stage.showSide('devices'),
		},
		{
			anchor: 'side',
			title: 'Layers',
			body: 'An effect is a stack of layers. Each lights its own selection — the numpad, every other LED of a string — and lands on those beneath by its blend.',
			placement: 'start',
			before: () => stage.showSide('layers'),
		},
		{
			anchor: 'effects',
			title: 'The layer’s effect',
			body: 'What the chosen layer does: a static colour, a wave, a pulse… with its colours and its speed.',
			placement: 'start',
			before: () => stage.showEffect(),
		},
		{
			anchor: 'library',
			title: 'The library',
			body: 'Built-in effects and yours, saved as you edit. Open one to change it; right-click a card to duplicate, rename, delete or export it; import brings effects from another machine.',
			placement: 'above',
			before: () => stage.openLibrary(),
		},
	],
});
