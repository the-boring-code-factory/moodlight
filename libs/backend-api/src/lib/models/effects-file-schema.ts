import { toJsonSchema } from '@valibot/to-json-schema';
import { Ambience } from './ambience';
import {
	Composition,
	Cover,
	Effect,
	Gesture,
	Layer,
	Selection,
} from './composition';
import { EFFECTS_SCHEMA_URL, EffectsFile, FileDevice } from './effects-file';

/**
 * The JSON Schema of a file of effects, generated from the valibot schemas
 * (STU-38) — never written by hand. Each part gets a definition of its own,
 * so the schema reads like the format. Used by the spec that keeps the
 * committed `moodlight-effects.v1.schema.json` in step, and only there:
 * the converter stays out of the application.
 */
export function effectsJsonSchema(): Record<string, unknown> {
	const { $schema, ...rest } = toJsonSchema(EffectsFile, {
		definitions: {
			Ambience,
			Composition,
			Cover,
			Effect,
			FileDevice,
			Gesture,
			Layer,
			Selection,
		},
	});
	return { $schema, $id: EFFECTS_SCHEMA_URL, ...rest };
}
