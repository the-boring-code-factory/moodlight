import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { safeParse } from 'valibot';
import { EffectsFile } from './effects-file';
import { effectsJsonSchema } from './effects-file-schema';

const here = (name: string) => resolve(__dirname, '../effects', name);

const SCHEMA = here('moodlight-effects.v1.schema.json');
const EXAMPLE = here('example.v1.json');

/** `WRITE_SCHEMA=1 pnpm exec nx test backend-api` rewrites the schema. */
const WRITE = process.env['WRITE_SCHEMA'] === '1';

describe('the file of effects', () => {
	it('has the committed JSON Schema, generated from its valibot schemas', () => {
		const generated = `${JSON.stringify(effectsJsonSchema(), null, '\t')}\n`;
		if (WRITE) writeFileSync(SCHEMA, generated);
		const committed = readFileSync(SCHEMA, 'utf8');
		expect(
			JSON.parse(committed),
			'the schema is out of date: WRITE_SCHEMA=1 pnpm exec nx test backend-api',
		).toEqual(JSON.parse(generated));
	});

	it('reads the shared example, which the Rust tests read too', () => {
		const example = JSON.parse(readFileSync(EXAMPLE, 'utf8'));
		const parsed = safeParse(EffectsFile, example);
		expect(parsed.issues).toBeUndefined();
		expect(parsed.output).toMatchObject({
			devices: { PM0000000000001: { kind: 'keyboard', rows: 6, columns: 22 } },
		});
	});

	it('refuses a file exported before version 1 had its devices', () => {
		const before = { format: 'moodlight-effects', version: 1, effects: [] };
		expect(safeParse(EffectsFile, before).success).toBe(false);
	});
});
