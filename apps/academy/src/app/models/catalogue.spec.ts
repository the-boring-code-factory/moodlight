import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { safeParse, summarize } from 'valibot';
import { Catalogue, LANGS, lessonsOf } from './catalogue';

// The content shipped with the site is checked like any external value — here,
// before it ships, so a typo in the catalogue fails the build and not a visitor.
// `.content` is the private content when it is cloned, the demo otherwise
// (`apps/academy/content.mjs`): both are checked by the same rules.
const CONTENT = join(__dirname, '../../../.content');
const raw: unknown = JSON.parse(
	readFileSync(join(CONTENT, 'catalogue.json'), 'utf8'),
);

describe('the catalogue', () => {
	const result = safeParse(Catalogue, raw);

	it('matches its schema', () => {
		expect(result.success ? '' : summarize(result.issues)).toBe('');
	});

	const courses = result.success ? result.output.courses : [];

	it('names each course once', () => {
		const slugs = courses.map((c) => c.slug);
		expect(new Set(slugs).size).toBe(slugs.length);
	});

	it('gives a price to every course that can be bought', () => {
		for (const course of courses.filter((c) => c.status !== 'planned')) {
			expect(course.price, course.slug).toBeDefined();
		}
	});

	it('names each lesson of a course once', () => {
		for (const course of courses) {
			const slugs = lessonsOf(course).map((l) => l.slug);
			expect(new Set(slugs).size, course.slug).toBe(slugs.length);
		}
	});

	it('has the text of every ready lesson, in every language', () => {
		const missing = courses.flatMap((course) =>
			lessonsOf(course)
				.filter((lesson) => lesson.ready)
				.flatMap((lesson) =>
					LANGS.map((lang) =>
						join('courses', course.slug, lang, `${lesson.slug}.md`),
					),
				)
				.filter((path) => !existsSync(join(CONTENT, path))),
		);
		expect(missing).toEqual([]);
	});
});
