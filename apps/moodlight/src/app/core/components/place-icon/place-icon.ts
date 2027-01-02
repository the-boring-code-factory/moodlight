import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The places that have an icon: the two workspaces a group can follow. */
export type IconPlace = 'studio' | 'backgrounds';

/**
 * The sign of a workspace: layers for the effect studio, a framed picture
 * for the background manager. Shown before its name in the bar, and on a
 * group's card to say which one the group follows.
 *
 * Drawn inline, stroked in `currentColor`, so it takes the colour of the
 * text beside it — the bar's current entry, a card's muted line. Decorative:
 * the name beside it says the same thing, so it is hidden from assistive
 * technology.
 */
@Component({
	selector: 'place-icon',
	templateUrl: './place-icon.html',
	styleUrl: './place-icon.scss',
	host: { 'aria-hidden': 'true' },
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlaceIcon {
	readonly place = input.required<IconPlace>();
}
