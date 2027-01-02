import type { Walkthrough } from '@moodlight/walkthrough';

/** The background manager presenting itself: the bank, the show, who follows. */
export const backgroundsWalkthrough: Walkthrough = {
	id: 'backgrounds',
	version: 1,
	label: 'The background manager',
	steps: [
		{
			anchor: 'bank',
			title: 'The bank',
			body: 'Your folders of pictures. Add a folder, then add a picture to the show: it leaves the bank while it is in the show.',
			placement: 'below',
		},
		{
			anchor: 'show',
			title: 'The show',
			body: 'The pictures that play, in order, as the desktop’s wallpaper. Drag one by its grip to move it; play, pause and skip with the buttons beside the title.',
			placement: 'above',
		},
		{
			anchor: 'show-options',
			title: 'The show’s options',
			body: 'How often the picture changes, whether it plays on battery, and what sets the wallpaper.',
			placement: 'below',
		},
		{
			anchor: 'followers',
			title: 'Lights follow',
			body: 'The groups that take each picture’s colours. The others are never touched by the show. It keeps running with this window closed.',
			placement: 'below',
		},
	],
};
