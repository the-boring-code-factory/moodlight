import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { storybookAngularVitest } from '@storybook/angular-vite/vitest';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// Every story's play, run in a real Chromium by Vitest's browser mode
// (`nx run moodlight:test-storybook`). Kept apart from `vite.config.mts`, whose
// unit tests run in jsdom: the two suites share nothing but the sources.
//
// No Storybook server is needed — the plugin compiles the stories itself,
// through the framework's own Vite configuration (`.storybook/main.ts`).
export default defineConfig({
	root: import.meta.dirname,
	cacheDir: '../../node_modules/.vite/apps/moodlight-storybook',
	plugins: [
		// Standalone runs have no builder context: hand over what the
		// `storybook` target would have.
		storybookAngularVitest({
			tsConfig: 'apps/moodlight/.storybook/tsconfig.json',
			styles: ['apps/moodlight/src/styles.scss'],
		}),
		storybookTest({ configDir: `${import.meta.dirname}/.storybook` }),
	],
	test: {
		name: 'storybook',
		watch: false,
		browser: {
			enabled: true,
			headless: true,
			provider: playwright(),
			instances: [{ browser: 'chromium' }],
		},
	},
});
