import {
	array,
	boolean,
	type InferOutput,
	literal,
	minValue,
	number,
	object,
	optional,
	picklist,
	pipe,
	regex,
	string,
} from 'valibot';

/** The two languages of the site. Every visible text exists in both. */
export const Lang = picklist(['fr', 'en']);
export type Lang = InferOutput<typeof Lang>;
export const LANGS: readonly Lang[] = Lang.options;

/** A text given in each language — a missing translation fails validation. */
export const Localized = object({ fr: string(), en: string() });
export type Localized = InferOutput<typeof Localized>;

/** A slug is also a path segment and a file name. */
const Slug = pipe(string(), regex(/^[a-z0-9]+(-[a-z0-9]+)*$/));

/**
 * Where a lesson's video lives. Only Mux for now: its signed playback ids are
 * what lets a paid video be watched by buyers only.
 */
export const LessonVideo = object({
	provider: literal('mux'),
	playbackId: string(),
});

export const LessonRef = object({
	slug: Slug,
	title: Localized,
	/** Readable without buying the course — the free sample. */
	free: boolean(),
	/** Estimated reading + watching time. */
	minutes: pipe(number(), minValue(1)),
	/** Written: its Markdown exists in both languages. */
	ready: boolean(),
	video: optional(LessonVideo),
});
export type LessonRef = InferOutput<typeof LessonRef>;

export const CourseModule = object({
	slug: Slug,
	title: Localized,
	summary: Localized,
	lessons: array(LessonRef),
});
export type CourseModule = InferOutput<typeof CourseModule>;

export const Course = object({
	slug: Slug,
	title: Localized,
	tagline: Localized,
	description: Localized,
	level: picklist(['beginner', 'intermediate', 'advanced', 'all']),
	/**
	 * `available` can be bought, `preorder` can be bought before it is
	 * finished, `planned` is on the roadmap only.
	 */
	status: picklist(['available', 'preorder', 'planned']),
	/** Displayed price; the price charged is Paddle's, by `paddlePriceId`. */
	price: optional(
		object({ amount: pipe(number(), minValue(0)), currency: literal('USD') }),
	),
	paddlePriceId: optional(string()),
	modules: array(CourseModule),
});
export type Course = InferOutput<typeof Course>;

export const Catalogue = object({ courses: array(Course) });
export type Catalogue = InferOutput<typeof Catalogue>;

/** Every lesson of a course, in reading order. */
export function lessonsOf(course: Course): LessonRef[] {
	return course.modules.flatMap((m) => m.lessons);
}
