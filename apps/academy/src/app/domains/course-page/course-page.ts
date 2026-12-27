import {
	ChangeDetectionStrategy,
	Component,
	computed,
	inject,
	input,
	signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from '@synapse-copycat/ui';
import { Commerce } from '../../core/commerce/commerce';
import { InstructorCard } from '../../core/components/instructor-card/instructor-card';
import { LessonOutline } from '../../core/components/lesson-outline/lesson-outline';
import { I18n } from '../../core/i18n/i18n';
import { CatalogueStore } from '../../core/stores/catalogue-store';
import { lessonsOf } from '../../models/catalogue';

/** The sales page of one course, and its curriculum. */
@Component({
	selector: 'course-page',
	templateUrl: './course-page.html',
	styleUrl: './course-page.scss',
	imports: [RouterLink, Button, LessonOutline, InstructorCard],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CoursePage {
	readonly #store = inject(CatalogueStore);
	protected readonly commerce = inject(Commerce);
	protected readonly i18n = inject(I18n);

	/** From the route. */
	readonly course = input.required<string>();

	protected readonly entry = computed(() => this.#store.find(this.course()));
	protected readonly owned = computed(() =>
		this.commerce.owned().has(this.course()),
	);
	/** Where "Start" leads: the first lesson that is written. */
	protected readonly firstLesson = computed(() => {
		const course = this.entry();
		return course ? lessonsOf(course).find((l) => l.ready) : undefined;
	});
	protected readonly buying = signal(false);

	protected async buy(): Promise<void> {
		const course = this.entry();
		if (!course) {
			return;
		}
		this.buying.set(true);
		try {
			await this.commerce.checkout(course);
		} finally {
			this.buying.set(false);
		}
	}
}
