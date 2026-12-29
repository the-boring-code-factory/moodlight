import { Component } from '@angular/core';
import { CheckboxComponent, Panel } from '@moodlight/ui';

@Component({
	selector: 'lighting-switch-off-panel',
	templateUrl: './lighting-switch-off-panel.html',
	styleUrl: './lighting-switch-off-panel.scss',
	imports: [CheckboxComponent, Panel],
})
export class LightingSwitchOffPanelComponent {}
