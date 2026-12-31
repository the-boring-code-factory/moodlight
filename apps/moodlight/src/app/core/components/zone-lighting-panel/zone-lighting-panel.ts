import {
	ChangeDetectionStrategy,
	Component,
	input,
	output,
} from '@angular/core';
import { ColorPicker, Panel } from '@moodlight/ui';
import type { ZoneLighting } from '../../models/strip-lighting';

/** One zone's new colour, always `#rrggbb`. */
export type ZoneColorChange = { zone: string; color: string };

/**
 * A colour per zone of a machine that lights several — an Alienware laptop's
 * keyboard thirds, numpad, logo and the rest.
 *
 * Like `strip-lighting-panel`, an input and an output rather than a model:
 * the colours belong to the store, which is what the controller was told.
 */
@Component({
	selector: 'zone-lighting-panel',
	templateUrl: './zone-lighting-panel.html',
	styleUrl: './zone-lighting-panel.scss',
	imports: [ColorPicker, Panel],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZoneLightingPanel {
	readonly zones = input<readonly ZoneLighting[]>([]);

	readonly zoneColorChange = output<ZoneColorChange>();

	protected onColorChange(zone: string, color: string | undefined): void {
		if (color) this.zoneColorChange.emit({ zone, color });
	}
}
