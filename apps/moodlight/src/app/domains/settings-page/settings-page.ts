import {
	ChangeDetectionStrategy,
	Component,
	computed,
	inject,
} from '@angular/core';
import { AboutPanel } from '../../core/components/about-panel/about-panel';
import { LanguagePanel } from '../../core/components/language-panel/language-panel';
import { MachinePanel } from '../../core/components/machine-panel/machine-panel';
import type { InterfaceColour } from '../../core/models/interface-colour';
import { ThemingPanel } from '../../core/components/theming-panel/theming-panel';
import { WallpaperSetterPanel } from '../../core/components/wallpaper-setter-panel/wallpaper-setter-panel';
import type { SetterChoice } from '@moodlight/backend-api';
import { Panel } from '@moodlight/ui';
import type { CompositorChoice } from '../../core/models/compositor-choice';
import type { Language } from '../../core/models/language';
import { ApplicationStore } from '../../core/stores/application-store';
import { WallpapersStore } from '../../core/stores/wallpapers-store';
import { offerWalkthrough, WalkthroughAnchor } from '@moodlight/walkthrough';
import { settingsWalkthrough } from './settings-walkthrough';

/**
 * The application's own settings, as opposed to a device's.
 *
 * No page bar: a bar exists to choose between sections, and there is one page
 * here. Adding one for a single tab would be furniture.
 */
@Component({
	selector: 'settings-page',
	templateUrl: './settings-page.html',
	styleUrl: './settings-page.scss',
	imports: [
		WalkthroughAnchor,
		LanguagePanel,
		MachinePanel,
		Panel,
		ThemingPanel,
		WallpaperSetterPanel,
		AboutPanel,
	],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPage {
	readonly #store = inject(ApplicationStore);
	readonly #library = inject(WallpapersStore);

	/** How the wallpaper is set — the show's, since the rotation reads it. */
	protected readonly setters = this.#library.setters;
	protected readonly setterChoice = computed(() => this.#library.show().setter);

	constructor() {
		// Presented on a first visit, and again from the bar's help button.
		offerWalkthrough(settingsWalkthrough);
		// The show and the setters, read on the way in: the choice is saved
		// with the show, and a settings page opened first must not save an
		// empty show over the real one.
		void this.#library.load();
	}

	protected onSetterChange(choice: SetterChoice): void {
		void this.#library.setSetter(choice);
	}

	protected readonly language = this.#store.language;
	protected readonly machine = this.#store.machine;
	protected readonly appVersion = this.#store.appVersion;
	protected readonly displays = this.#store.displays;
	protected readonly inputStatus = this.#store.inputStatus;
	protected readonly theming = this.#store.theming;
	protected readonly interfaceColour = this.#store.interfaceColour;

	protected onInterfaceColour(choice: InterfaceColour): void {
		this.#store.setInterfaceColour(choice);
	}
	protected readonly compositor = this.#store.compositor;

	/** What discovery already holds — Twinkly is built in, nothing to ask. */
	protected readonly twinkly = computed(() => ({
		enabled: this.#store.sources().twinkly,
		found: this.#store.discovered().length,
	}));

	protected readonly wiz = computed(() => ({
		enabled: this.#store.sources().wiz,
		found: this.#store.bulbs().length,
	}));

	protected readonly alienware = computed(() => ({
		enabled: this.#store.sources().alienware,
		found: this.#store.laptops().length,
	}));

	protected onLanguageChange(language: Language): void {
		this.#store.setLanguage(language);
	}

	protected onCompositorChange(compositor: CompositorChoice): void {
		void this.#store.setCompositor(compositor);
	}
}
