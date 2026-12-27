import {
	ChangeDetectionStrategy,
	Component,
	computed,
	inject,
	input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Commerce } from '../../commerce/commerce';
import { I18n } from '../../i18n/i18n';
import type { Course, LessonRef } from '../../../models/catalogue';

/**
 * A course's modules and lessons, each marked free, locked or being written.
 * Content only — the host page draws the frame and the heading.
 */
@Component({
	selector: 'lesson-outline',
	templateUrl: './lesson-outline.html',
	styleUrl: './lesson-outline.scss',
	imports: [RouterLink],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LessonOutline {
	protected readonly i18n = inject(I18n);
	readonly #commerce = inject(Commerce);

	readonly course = input.required<Course>();
	/** The lesson being read, highlighted. */
	readonly current = input<string>();

	protected readonly owned = computed(() =>
		this.#commerce.owned().has(this.course().slug),
	);

	protected open(lesson: LessonRef): boolean {
		return lesson.ready && (lesson.free || this.owned());
	}
}
