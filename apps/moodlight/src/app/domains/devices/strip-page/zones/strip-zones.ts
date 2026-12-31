import {
	ChangeDetectionStrategy,
	Component,
	computed,
	inject,
	input,
} from '@angular/core';
import type { Device } from '@moodlight/backend-api';
import {
	type ZoneColorChange,
	ZoneLightingPanel,
} from '../../../../core/components/zone-lighting-panel/zone-lighting-panel';
import { DeviceLayout } from '../../../../core/layout/device-layout/device-layout';
import { ApplicationStore } from '../../../../core/stores/application-store';

/**
 * The zones section of the strip page — only an Alienware machine has one.
 * The lighting section's colour sets every zone; this one sets each.
 */
@Component({
	selector: 'strip-zones-section',
	template: `
    <device-layout [device]="device()">
      <zone-lighting-panel
        [zones]="zones()"
        (zoneColorChange)="onZoneColorChange($event)"
      ></zone-lighting-panel>
    </device-layout>
  `,
	imports: [DeviceLayout, ZoneLightingPanel],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StripZonesSection {
	readonly #store = inject(ApplicationStore);

	readonly device = input<Device | undefined>(undefined);

	protected readonly zones = computed(() =>
		this.#store.zonesFor(this.device()?.id),
	);

	protected onZoneColorChange({ zone, color }: ZoneColorChange): void {
		const id = this.device()?.id;
		if (id) this.#store.setZoneColor(id, zone, color);
	}
}
