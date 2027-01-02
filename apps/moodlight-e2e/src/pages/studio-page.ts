import type { Locator, Page } from '@playwright/test';

/**
 * Page object for `/studio` — the effect studio, on the browser+mock path.
 * Useful here because it lets the three ambience channels be exercised
 * without a group being set up first — which is exactly what `po`'s
 * journeys.md §4 asks to be verified independently of one.
 *
 * The studio lights only the groups turned on over its desk, and none is at
 * first: `goto` turns the mock's "All devices" on, so the desk has LEDs to
 * read the composition from.
 */
export class StudioPage {
	constructor(private readonly page: Page) {}

	async goto(): Promise<void> {
		await this.page.goto('/studio');
		await this.page.getByRole('checkbox', { name: /^All devices/ }).click();
	}

	get panel(): Locator {
		return this.page.locator('ambience-panel');
	}

	get preview(): Locator {
		return this.page.locator('desk-view');
	}

	private firstLed(): Locator {
		// Not a mat's ring: it is lit by its stroke, and has no fill.
		return this.preview
			.locator('.desk-view__led:not(.desk-view__led--ring)')
			.first();
	}

	/**
	 * The rendered colour of the desk's first filled LED, as the browser normalises
	 * it (`rgb(r, g, b)`) — read from the live style rather than parsed out of
	 * an attribute, so it reflects whatever Angular actually painted.
	 */
	previewColour(): Promise<string> {
		return this.firstLed().evaluate((el) => getComputedStyle(el).fill);
	}

	colourSourceSelect(): Locator {
		return this.panel.getByLabel('Colour source');
	}

	motionSourceSelect(): Locator {
		return this.panel.getByLabel('Motion source');
	}

	brightnessSourceSelect(): Locator {
		return this.panel.getByLabel('Brightness source');
	}

	async setFixedColour(hex: string): Promise<void> {
		await this.panel.getByLabel('Chosen colour').fill(hex);
	}

	async setBrightnessLevel(percent: number): Promise<void> {
		await this.panel.getByLabel('Brightness level').fill(String(percent));
	}

	// exact: the slider's name is a prefix of its number field's, "Wave
	// speed, exactly", and getByLabel matches substrings by default.
	async setWaveSpeed(percent: number): Promise<void> {
		await this.panel
			.getByLabel('Wave speed', { exact: true })
			.fill(String(percent));
	}

	waveSpeed(): Promise<string> {
		return this.panel.getByLabel('Wave speed', { exact: true }).inputValue();
	}
}
