import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from '@synapse-copycat/ui';
import { InstructorCard } from '../../core/components/instructor-card/instructor-card';
import { I18n } from '../../core/i18n/i18n';
import { CatalogueStore } from '../../core/stores/catalogue-store';
import { type Course, lessonsOf } from '../../models/catalogue';

@Component({
	selector: 'catalogue-page',
	templateUrl: './catalogue-page.html',
	styleUrl: './catalogue-page.scss',
	imports: [RouterLink, Button, InstructorCard],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CataloguePage {
	readonly #store = inject(CatalogueStore);
	protected readonly i18n = inject(I18n);
	protected readonly sellable = this.#store.sellable;
	protected readonly planned = this.#store.planned;

	protected lessonCount(course: Course): number {
		return lessonsOf(course).length;
	}
}
