import {
	ChangeDetectionStrategy,
	Component,
	computed,
	DestroyRef,
	effect,
	inject,
	input,
	signal,
} from '@angular/core';
import type { Composition } from '@moodlight/backend-api';
import type { DeskLed } from '../../models/desk-drawing';
import { bounds, type Placed } from '../../models/desk-layout';
import { deskColours } from '../../models/desk-lighting';

/**
 * The instant a still miniature shows: far enough in that a wave has moved
 * and a star has lit, rather than the first frame, where most effects start
 * from the same place.
 */
export const STILL_AT = 1.5;

const BLACK = '#000000';

/**
 * The studio's desk in miniature, lit by a composition — a snapshot of what
 * the effect would look like on the devices, where they stand.
 *
 * Drawn with the desk's own drawings and lighting (`deskColours`), without
 * its tools: no names, no picking, no moving. Still by default, at
 * `STILL_AT` seconds; `running` sets it going, so a row of them can show
 * only the one looked at moving.
 *
 * Takes inputs only: the host says which devices, as the desk's store
 * places them.
 */
@Component({
	selector: 'desk-thumbnail',
	templateUrl: './desk-thumbnail.html',
	styleUrl: './desk-thumbnail.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		class: 'desk-thumbnail',
		role: 'img',
		'[attr.aria-label]': 'ariaLabel()',
	},
})
export class DeskThumbnail {
	/** The devices, where they stand on the desk. */
	readonly placed = input.required<readonly Placed[]>();
	/** What lights them. Nothing: they are drawn dark. */
	readonly composition = input<Composition | null | undefined>(undefined);
	/** Whether it moves. Still, it shows `STILL_AT`. */
	readonly running = input(false);
	readonly ariaLabel = input('Desk preview');

	protected readonly seconds = signal(STILL_AT);

	/** The mat first: it lies under the keyboard and the mouse. */
	protected readonly drawn = computed(() =>
		[...this.placed()].sort(
			(a, b) => Number(!!b.drawing.beneath) - Number(!!a.drawing.beneath),
		),
	);

	protected readonly viewBox = computed(() => {
		const { x, y, width, height } = bounds(this.placed(), 20);
		return `${x} ${y} ${width} ${height}`;
	});

	protected readonly colours = computed(() =>
		deskColours(this.placed(), this.composition(), this.seconds()),
	);

	protected transformOf({ drawing, placement }: Placed): string {
		return `translate(${placement.x} ${placement.y}) rotate(${placement.rotation}) translate(${-drawing.width / 2} ${-drawing.height / 2})`;
	}

	protected colourOf(id: string, index: number): string {
		return this.colours().get(id)?.[index] ?? BLACK;
	}

	protected trackLed(index: number, led: DeskLed): string {
		return `${index}:${led.row}:${led.column}`;
	}

	constructor() {
		let frame = 0;
		const stop = () => {
			cancelAnimationFrame(frame);
			frame = 0;
		};
		inject(DestroyRef).onDestroy(stop);

		effect(() => {
			if (!this.running()) {
				stop();
				this.seconds.set(STILL_AT);
				return;
			}
			// `prefers-reduced-motion` is honoured: the still frame already
			// shows the colours.
			const reduced =
				typeof matchMedia === 'function' &&
				matchMedia('(prefers-reduced-motion: reduce)').matches;
			if (reduced || frame || typeof requestAnimationFrame !== 'function')
				return;
			// From the still instant on, so starting does not jump.
			const started = performance.now() - STILL_AT * 1000;
			const draw = (now: number) => {
				this.seconds.set((now - started) / 1000);
				frame = requestAnimationFrame(draw);
			};
			frame = requestAnimationFrame(draw);
		});
	}
}
