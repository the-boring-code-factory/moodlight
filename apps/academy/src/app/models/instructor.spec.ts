import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { safeParse, summarize } from 'valibot';
import { Instructor } from './instructor';

// Checked before it ships, like the catalogue: `.content` is the private
// content when it is cloned, the demo otherwise (`apps/academy/content.mjs`).
const CONTENT = join(__dirname, '../../../.content');

describe("the instructor's profile", () => {
	it('matches its schema', () => {
		const raw: unknown = JSON.parse(
			readFileSync(join(CONTENT, 'instructor.json'), 'utf8'),
		);
		const result = safeParse(Instructor, raw);
		expect(result.success ? '' : summarize(result.issues)).toBe('');
	});
});
