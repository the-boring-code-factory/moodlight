import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import type { Ambience } from '@moodlight/backend-api';
import { Button, NumberField, SwitchComponent } from '@moodlight/ui';
import { AmbiencePanel } from '../../../core/components/ambience-panel/ambience-panel';
import { StudioStore } from '../../../core/stores/studio-store';

/**
 * The chosen layer's effect — a colour, a motion and a brightness, with an
 * optional reaction to presses (the ambience panel a group card uses,
 * unchanged), and its beats when the composition keeps time.
 *
 * A layer holds **one** effect: two effects on the same elements are two
 * layers, the copy made with Duplicate, each with its own blend and opacity
 * — one way of mixing, not two. Follows the layer chosen in the layers
 * panel. Organism content only: the page names the section and draws its
 * frame.
 */
@Component({
	selector: 'effects-panel',
	templateUrl: './effects-panel.html',
	styleUrl: './effects-panel.scss',
	imports: [AmbiencePanel, Button, NumberField, SwitchComponent],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EffectsPanel {
	readonly #studio = inject(StudioStore);

	protected readonly draft = this.#studio.draft;
	protected readonly layer = this.#studio.currentLayer;
	/** The first: a composition saved before held a stack of them. */
	protected readonly effect = this.#studio.currentEffect;

	/** A layer left without one — from a file — takes a fresh one. */
	protected give(): void {
		this.#studio.addEffect();
	}

	protected onAmbience(ambience: Ambience): void {
		this.#studio.setAmbience(ambience);
	}

	protected onInTime(on: boolean): void {
		this.#studio.setBeats(on ? (this.effect()?.beats ?? 4) : null);
	}

	protected onBeats(beats: number): void {
		this.#studio.setBeats(beats);
	}
}

/** An effect in a few words, for its line in the list. */
export function describe(ambience: Ambience): string {
	const { colour, motion } = ambience;
	const hue =
		colour.origin?.kind === 'rainbow'
			? 'Rainbow'
			: colour.colours.length === 1
				? colour.colours[0]
				: `${colour.colours.length} colours`;
	const moves: Record<string, string> = {
		none: 'still',
		wave: 'wave',
		pulse: 'pulse',
		starlight: 'stars',
		reactive: 'on presses',
	};
	return [hue, moves[motion.type], ambience.reaction ? '+ presses' : '']
		.filter(Boolean)
		.join(' · ');
}
