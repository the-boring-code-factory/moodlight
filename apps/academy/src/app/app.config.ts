import {
	type ApplicationConfig,
	inject,
	provideAppInitializer,
	provideBrowserGlobalErrorListeners,
	provideZonelessChangeDetection,
} from '@angular/core';
import {
	provideRouter,
	withComponentInputBinding,
	withInMemoryScrolling,
	withRouterConfig,
} from '@angular/router';
import { ThemeService } from '@synapse-copycat/ui';
import { appRoutes } from './app.routes';
import { Commerce, MockCommerce } from './core/commerce/commerce';

export const appConfig: ApplicationConfig = {
	providers: [
		provideBrowserGlobalErrorListeners(),
		provideZonelessChangeDetection(),
		provideRouter(
			appRoutes,
			withComponentInputBinding(),
			// A lesson reads `:lang` and `:course` from its parents.
			withRouterConfig({ paramsInheritanceStrategy: 'always' }),
			withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
		),
		// Mock first: every purchase succeeds, kept in this browser. The Paddle
		// implementation replaces it once the server side exists.
		{ provide: Commerce, useClass: MockCommerce },
		// The product's own rule: one source colour, a palette derived from its
		// hue and chroma. Here the sunset of the logo, the website's accent.
		provideAppInitializer(() => inject(ThemeService).setSource('#ffa45c')),
	],
};
