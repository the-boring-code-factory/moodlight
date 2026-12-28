import {
	ChangeDetectionStrategy,
	Component,
	computed,
	inject,
	input,
	resource,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from '@synapse-copycat/ui';
import { marked } from 'marked';
import { Commerce } from '../../core/commerce/commerce';
import { LessonOutline } from '../../core/components/lesson-outline/lesson-outline';
import { ContentApi } from '../../core/content/content-api';
import { I18n } from '../../core/i18n/i18n';
import { CatalogueStore } from '../../core/stores/catalogue-store';
import { lessonsOf } from '../../models/catalogue';

/** One lesson: its video, its text, and the way to the next one. */
@Component({
	selector: 'lesson-page',
	templateUrl: './lesson-page.html',
	styleUrl: './lesson-page.scss',
	imports: [RouterLink, Button, LessonOutline],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LessonPage {
	readonly #store = inject(CatalogueStore);
	readonly #content = inject(ContentApi);
	readonly #commerce = inject(Commerce);
	protected readonly i18n = inject(I18n);

	readonly course = input.required<string>();
	readonly lesson = input.required<string>();

	protected readonly courseEntry = computed(() =>
		this.#store.find(this.course()),
	);
	readonly #lessons = computed(() => {
		const course = this.courseEntry();
		return course ? lessonsOf(course) : [];
	});
	readonly #index = computed(() =>
		this.#lessons().findIndex((l) => l.slug === this.lesson()),
	);
	protected readonly lessonEntry = computed(
		() => this.#lessons()[this.#index()],
	);
	protected readonly previous = computed(
		() => this.#lessons()[this.#index() - 1],
	);
	protected readonly next = computed(() => this.#lessons()[this.#index() + 1]);

	/** Free, or bought — and written. */
	protected readonly readable = computed(() => {
		const lesson = this.lessonEntry();
		return (
			!!lesson &&
			lesson.ready &&
			(lesson.free || this.#commerce.owned().has(this.course()))
		);
	});

	/**
	 * Fetched only when readable: a locked lesson is never requested.
	 *
	 * The HTML is left to Angular's sanitizer at the `[innerHTML]` binding —
	 * never `bypassSecurityTrustHtml`. See the template for when DOMPurify is due.
	 */
	protected readonly html = resource({
		params: () =>
			this.readable()
				? {
						course: this.course(),
						lang: this.i18n.lang(),
						lesson: this.lesson(),
					}
				: undefined,
		loader: async ({ params }) =>
			marked.parse(
				await this.#content.lesson(params.course, params.lang, params.lesson),
			),
	});
}
