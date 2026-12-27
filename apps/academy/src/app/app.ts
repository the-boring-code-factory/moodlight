import {
	ChangeDetectionStrategy,
	Component,
	computed,
	inject,
} from '@angular/core';
import {
	NavigationEnd,
	Router,
	RouterLink,
	RouterOutlet,
} from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { I18n } from './core/i18n/i18n';
import { LANGS, type Lang } from './models/catalogue';

@Component({
	selector: 'app-root',
	templateUrl: './app.html',
	styleUrl: './app.scss',
	imports: [RouterOutlet, RouterLink],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
	readonly #router = inject(Router);
	protected readonly i18n = inject(I18n);
	protected readonly langs = LANGS;

	readonly #url = toSignal(
		this.#router.events.pipe(
			filter((e) => e instanceof NavigationEnd),
			map(() => this.#router.url),
		),
		{ initialValue: this.#router.url },
	);

	/** The same page in another language: only the first segment changes. */
	protected readonly switchTo = computed(() => {
		const rest = this.#url().split('/').slice(2).join('/');
		return (lang: Lang) => `/${lang}${rest ? `/${rest}` : ''}`;
	});
}
