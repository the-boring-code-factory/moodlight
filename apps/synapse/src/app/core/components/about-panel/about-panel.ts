import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Panel } from '@synapse-copycat/ui';

/** Where the source lives. */
export const PROJECT_URL =
	'https://github.com/the-boring-code-factory/moodlight';

@Component({
	selector: 'about-panel',
	templateUrl: './about-panel.html',
	styleUrl: './about-panel.scss',
	imports: [Panel],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AboutPanel {
	protected readonly projectUrl = PROJECT_URL;

	/**
	 * The version the binary reports (`app_version`, from `tauri.conf.json`).
	 * Absent until it has answered: no number is better than a wrong one.
	 */
	readonly version = input<string | undefined>(undefined);
}
