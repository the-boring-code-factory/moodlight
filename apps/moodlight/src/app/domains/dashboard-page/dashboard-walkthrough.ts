import type { Walkthrough } from '@moodlight/walkthrough';

/** The dashboard presenting itself: the groups, the tray, the new group. */
export const dashboardWalkthrough: Walkthrough = {
	id: 'dashboard',
	version: 1,
	label: 'The dashboard',
	steps: [
		{
			anchor: 'group',
			title: 'A group',
			body: 'Devices lit together by one ambience. The switch starts and stops it, a click on its name renames it, and its settings choose what it plays: a colour, an effect from the studio, or the show’s pictures.',
			placement: 'end',
		},
		{
			anchor: 'tray',
			title: 'Waiting for a group',
			body: 'The devices in no group. Drag one onto a group to add it, or back here to take it out — without a mouse, pick it up with its handle and put it down with the group’s button. Click a device for its own settings.',
			placement: 'above',
		},
		{
			anchor: 'device-filter',
			title: 'What is shown',
			body: 'The brands looked for, and the kinds of device shown here.',
			placement: 'below',
		},
		{
			anchor: 'new-group',
			title: 'A new group',
			body: 'Gathers devices to light them together — your desk, the living room.',
			placement: 'above',
		},
	],
};
