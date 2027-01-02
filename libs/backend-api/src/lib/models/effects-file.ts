import {
	array,
	description,
	type InferOutput,
	integer,
	literal,
	minValue,
	number,
	object,
	optional,
	picklist,
	pipe,
	record,
	string,
	title,
} from 'valibot';
import { Composition } from './composition';

/**
 * A file of effects (STU-36, STU-38): what the studio exports and imports.
 *
 * Version 1 is the first format with a schema. Beside the effects it
 * describes the devices their selections name, so another machine knows
 * what `<serial>` was and can offer a device of its own in its place; the
 * selections carry their gestures (`composition.ts`), which are replayed
 * there. A file exported before it has no `devices` and is refused.
 *
 * These schemas are the format's one description: the JSON Schema beside
 * them (`moodlight-effects.v1.schema.json`) is generated from them, and
 * `effects-file.spec.ts` fails when the two differ.
 */

export const EFFECTS_FORMAT = 'moodlight-effects';
export const EFFECTS_VERSION = 1;

/** Where the JSON Schema is published, on the product website. */
export const EFFECTS_SCHEMA_URL =
	'https://moodlight-enb.pages.dev/schemas/moodlight-effects.v1.schema.json';

/** A device a file's selections name, as much as another machine needs. */
export const FileDevice = pipe(
	object({
		kind: picklist([
			'mouse',
			'keyboard',
			'mousemat',
			'headset',
			'accessory',
			'unknown',
			'streaming',
			'strip',
			'bulb',
			'laptop',
		]),
		/** What it was called where it was exported: "Razer Huntsman Elite". */
		name: string(),
		/** The size of its matrix: how its selections' cells are counted. */
		rows: pipe(number(), integer(), minValue(1)),
		columns: pipe(number(), integer(), minValue(1)),
	}),
	description('A device the selections name, keyed by its id in `devices`.'),
);
export type FileDevice = InferOutput<typeof FileDevice>;

export const EffectsFile = pipe(
	object({
		$schema: optional(string()),
		format: literal(EFFECTS_FORMAT),
		version: literal(EFFECTS_VERSION),
		/**
		 * Keyed like a selection's `devices` and `gestures`: the participant
		 * (a Razer serial, `twinkly-…`). A device the selections name and that
		 * is missing here was not on the desk when they were exported.
		 */
		devices: record(string(), FileDevice),
		effects: array(Composition),
	}),
	title('Moodlight effects'),
	description(
		'Lighting effects exported from the Moodlight studio, with the devices their selections name.',
	),
);
export type EffectsFile = InferOutput<typeof EffectsFile>;
