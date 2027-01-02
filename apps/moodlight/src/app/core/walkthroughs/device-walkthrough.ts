import type { Walkthrough, WalkthroughStep } from '@moodlight/walkthrough';

/** What each section of a device's page is for, by its title. */
const SECTIONS: Record<string, { title: string; body: string }> = {
	customize: {
		title: 'Customize',
		body: 'What each key or button does, on each assignment layer — pick one on the picture to change it.',
	},
	lighting: {
		title: 'Lighting',
		body: 'This device’s own brightness and effect, when no group drives it — or for every device at once, with “Apply to all devices”. And when its lights go out.',
	},
	performance: {
		title: 'Performance',
		body: 'The sensitivity, in DPI, and how often the mouse reports to the computer.',
	},
	power: {
		title: 'Power',
		body: 'When it goes to sleep without use, and the battery level that turns on low-power mode.',
	},
	zones: {
		title: 'Zones',
		body: 'A colour for each zone of the machine: the lighting section’s colour sets them all at once.',
	},
};

/** What a camera's customize section is, in place of a keyboard's. */
const CAMERA_CUSTOMIZE = {
	title: 'Customize',
	body: 'The camera itself on one side, the picture it produces on the other.',
};

/**
 * A device's detail presenting itself: which device, its sections, then
 * each section in turn — shown by `show` before it is outlined. One per
 * kind of device, remembered as such.
 */
export const deviceWalkthrough = (
	kind: 'keyboard' | 'mouse' | 'mousemat' | 'strip' | 'camera',
	sections: readonly string[],
	show: (section: string) => void,
): Walkthrough => ({
	id: `device-${kind}`,
	version: 1,
	label: `The ${kind}’s settings`,
	steps: [
		{
			anchor: 'device-identity',
			title: 'The device',
			body: 'Its name, and what it is doing now: the group driving it and what that group plays.',
			placement: 'below',
		},
		{
			anchor: 'device-sections',
			title: 'Its sections',
			body: 'What can be set on this device, one section at a time. The section you leave it on is the one it opens on next time.',
			placement: 'below',
		},
		...sections.map(
			(section): WalkthroughStep => ({
				anchor: `device-section-${section}`,
				...((kind === 'camera' && section === 'customize'
					? CAMERA_CUSTOMIZE
					: SECTIONS[section]) ?? { title: section, body: '' }),
				placement: 'start',
				before: () => show(section),
			}),
		),
	],
});
