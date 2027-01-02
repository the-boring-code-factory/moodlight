import {
	ChangeDetectionStrategy,
	Component,
	computed,
	inject,
} from '@angular/core';
import { Button } from '@moodlight/ui';
import { DeskStore } from '../../../core/stores/desk-store';

const EYE =
	'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z';
const EYE_OFF =
	'M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7a10 10 0 0 0 5.4-1.6';

/** A device's line: its name, its kind, and whether the desk shows it. */
type DeviceLine = { id: string; name: string; kind: string; shown: boolean };

/**
 * The devices on the desk, group by group, each with an eye (STU-27): what
 * the desk shows or keeps as a ghost.
 *
 * Only the groups turned on over the desk: they are the ones being composed
 * for. Hiding is a way of looking — a hidden device is still lit. Organism
 * content only: the page names the section and draws its frame.
 */
@Component({
	selector: 'devices-panel',
	templateUrl: './devices-panel.html',
	styleUrl: './devices-panel.scss',
	imports: [Button],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DevicesPanel {
	readonly #desk = inject(DeskStore);

	protected readonly eye = EYE;
	protected readonly eyeOff = EYE_OFF;

	protected readonly groups = computed(() => {
		const on = new Set(this.#desk.shownGroups());
		const ghosts = new Set(this.#desk.ghosts());
		const devices = new Map(
			this.#desk.placed().map(({ device }) => [device.id, device]),
		);
		return this.#desk
			.groups()
			.filter(({ id }) => on.has(id))
			.map(({ id, name, members }) => {
				const lines: DeviceLine[] = members.flatMap((member) => {
					const device = devices.get(member);
					return device
						? [
								{
									id: member,
									name: device.name,
									kind: device.kind,
									shown: !ghosts.has(member),
								},
							]
						: [];
				});
				return {
					id,
					name,
					devices: lines,
					shown: lines.some((line) => line.shown),
				};
			});
	});

	/** Whether any group exists at all, turned on or not. */
	protected readonly anyGroup = computed(() => this.#desk.groups().length > 0);

	protected toggle(line: DeviceLine): void {
		this.#desk.setHidden([line.id], line.shown);
	}

	/** Hides the whole group when any of it shows; shows it all otherwise. */
	protected toggleGroup(group: {
		devices: DeviceLine[];
		shown: boolean;
	}): void {
		this.#desk.setHidden(
			group.devices.map(({ id }) => id),
			group.shown,
		);
	}
}
