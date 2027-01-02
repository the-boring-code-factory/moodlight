import type { Walkthrough } from '@moodlight/walkthrough';

/** The settings presenting themselves, one panel at a time. */
export const settingsWalkthrough: Walkthrough = {
	id: 'settings',
	version: 1,
	label: 'The settings',
	steps: [
		{
			anchor: 'language',
			title: 'Language',
			body: 'The language of the interface.',
			placement: 'end',
		},
		{
			anchor: 'machine',
			title: 'This machine',
			body: 'What Moodlight reaches on this computer — OpenRazer, Twinkly, WiZ, Alienware, the displays — and the one-time permission that lets keys react to presses.',
			placement: 'end',
		},
		{
			anchor: 'desktop-colours',
			title: 'Desktop colours',
			body: 'Where this window’s colour comes from: your desktop’s accent, or a group’s lighting — and how that was decided.',
			placement: 'start',
		},
		{
			anchor: 'wallpaper-setter',
			title: 'Desktop wallpaper',
			body: 'Linux has no one way to set a wallpaper: the show finds the usual ones. Choose here if it guesses wrong, or give a command of your own.',
			placement: 'start',
		},
		{
			anchor: 'about',
			title: 'About',
			body: 'The version running, and the project’s page.',
			placement: 'above',
		},
	],
};
