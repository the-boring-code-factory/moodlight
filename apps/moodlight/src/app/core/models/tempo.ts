import type { Ambience } from '@moodlight/backend-api';

/**
 * Keeping time: an effect's speeds written from a tempo.
 *
 * The engine never hears of beats — it draws speeds. The studio holds a
 * tempo for the composition and, per effect, "one cycle every so many
 * beats", and writes the speeds from them here. Changing the tempo rewrites
 * every effect that keeps time, which is what makes them move together.
 */

/** Beats per cycle given to every moving effect when the tempo starts. */
export const DEFAULT_BEATS = 4;

/** Whether anything in the ambience runs — what a tempo could set. */
export const moves = ({ colour, motion }: Ambience): boolean =>
	colour.turnsPerSecond > 0 ||
	motion.type === 'wave' ||
	motion.type === 'pulse' ||
	motion.type === 'starlight';

/** Seconds one cycle lasts, at `bpm`, every `beats` beats. */
export const cycleSeconds = (bpm: number, beats: number): number =>
	(beats * 60) / bpm;

/**
 * The ambience with every running cycle set to `seconds`: a drifting
 * palette's turn, a wave's crossing, a pulse's breath, a star's twinkle.
 * What does not run is left alone — a still palette does not start to drift
 * because the music did.
 */
export function inTime(ambience: Ambience, seconds: number): Ambience {
	const rate = 1 / Math.max(seconds, 0.001);
	const { colour, motion } = ambience;
	return {
		...ambience,
		colour:
			colour.turnsPerSecond > 0 ? { ...colour, turnsPerSecond: rate } : colour,
		motion:
			motion.type === 'wave'
				? { ...motion, lapsPerSecond: rate }
				: motion.type === 'pulse'
					? { ...motion, period: seconds * 1000 }
					: motion.type === 'starlight'
						? { ...motion, twinkle: Math.max(50, seconds * 1000) }
						: motion,
	};
}
