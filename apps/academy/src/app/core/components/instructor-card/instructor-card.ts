import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18n } from '../../i18n/i18n';
import { CatalogueStore } from '../../stores/catalogue-store';

/** Who teaches, in a few lines, with a link to the whole story. */
@Component({
	selector: 'instructor-card',
	templateUrl: './instructor-card.html',
	styleUrl: './instructor-card.scss',
	imports: [RouterLink],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InstructorCard {
	protected readonly i18n = inject(I18n);
	protected readonly me = inject(CatalogueStore).instructor;
}
