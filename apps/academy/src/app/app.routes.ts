import { inject } from '@angular/core';
import {
	type ActivatedRouteSnapshot,
	type CanActivateFn,
	type ResolveFn,
	Router,
	type Routes,
} from '@angular/router';
import { safeParse } from 'valibot';
import { I18n, preferredLang } from './core/i18n/i18n';
import { CatalogueStore } from './core/stores/catalogue-store';
import { Lang } from './models/catalogue';

/** `/xx/…` with an unknown language goes to the same page in a known one. */
const langGuard: CanActivateFn = (route: ActivatedRouteSnapshot) => {
	const parsed = safeParse(Lang, route.paramMap.get('lang'));
	if (parsed.success) {
		inject(I18n).use(parsed.output);
		return true;
	}
	return inject(Router).createUrlTree(['/', preferredLang()]);
};

const catalogueResolver: ResolveFn<boolean> = async () => {
	await inject(CatalogueStore).load();
	return true;
};

export const appRoutes: Routes = [
	{ path: '', pathMatch: 'full', redirectTo: () => `/${preferredLang()}` },
	{
		path: ':lang',
		canActivate: [langGuard],
		resolve: { catalogue: catalogueResolver },
		children: [
			{
				path: '',
				loadComponent: () =>
					import('./domains/catalogue-page/catalogue-page').then(
						(m) => m.CataloguePage,
					),
			},
			{
				path: 'about',
				loadComponent: () =>
					import('./domains/about-page/about-page').then((m) => m.AboutPage),
			},
			{
				path: 'courses/:course',
				loadComponent: () =>
					import('./domains/course-page/course-page').then((m) => m.CoursePage),
			},
			{
				path: 'courses/:course/:lesson',
				loadComponent: () =>
					import('./domains/lesson-page/lesson-page').then((m) => m.LessonPage),
			},
		],
	},
	// A page that does not exist leads to the catalogue, in the visitor's language.
	{ path: '**', redirectTo: () => `/${preferredLang()}` },
];
