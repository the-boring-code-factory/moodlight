import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import { CatalogueStore } from '../../core/stores/catalogue-store';

@Component({
	selector: 'about-page',
	templateUrl: './about-page.html',
	styleUrl: './about-page.scss',
	imports: [RouterLink],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AboutPage {
	protected readonly i18n = inject(I18n);
	protected readonly me = inject(CatalogueStore).instructor;
}
