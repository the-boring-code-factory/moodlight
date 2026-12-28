// Refuses a build of the academy that could be deployed while it would give the
// paid lessons away.
//
// Today the build copies every `courses/**/*.md` of the content in use into
// `dist/apps/academy/content`, and the paywall is `MockCommerce`, in the
// browser. Deployed as is, every paid lesson would be a public file. Until a
// server checks the purchase (ACA-7), a deployable build must therefore carry
// the demo content only, and a real `Commerce`.
//
// It runs as the `deploy` configuration of the `content` target, which
// `academy:build:deploy` depends on: Nx gives a dependency the configuration of
// the task that asked for it when the dependency has one by that name. The
// `production` and `development` builds — the pre-commit hook, CI, a local
// preview on the private content — never reach it.
//
//   node apps/academy/deploy-guard.mjs   exits 1 and says why, or 0

import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEMO, LINK } from './content.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const src = join(here, 'src');
const problems = [];

// 1. The content: `.content` must lead to the demo, whatever chose it.
let content;
try {
	content = realpathSync(LINK);
} catch {
	// No link, or a link to a folder that went away: not the demo either.
}
if (content !== realpathSync(DEMO)) {
	problems.push(
		`apps/academy/.content resolves to ${content ? relative(root, content) : 'nothing'}, not apps/academy/demo-content.\n` +
			'  Its lessons would be copied into dist/ as public files. Build where\n' +
			'  academy-content/ is not cloned, or with\n' +
			'  ACADEMY_CONTENT=apps/academy/demo-content.',
	);
}

// 2. The commerce: no application source may still use `MockCommerce` —
// every purchase succeeds there. Its own file and the specs are the exception.
const users = readdirSync(src, { recursive: true, withFileTypes: true })
	.filter((e) => e.isFile() && /(?<!\.spec)\.ts$/.test(e.name))
	.map((e) => join(e.parentPath, e.name))
	.filter((file) => !file.endsWith(join('core', 'commerce', 'commerce.ts')))
	.filter((file) => /\bMockCommerce\b/.test(readFileSync(file, 'utf8')));
if (users.length > 0) {
	problems.push(
		`MockCommerce is still provided (${users.map((f) => relative(root, f)).join(', ')}).\n` +
			'  Every purchase would succeed, for free. A real Commerce, backed by the\n' +
			'  server of ACA-7, must replace it first.',
	);
}

if (problems.length > 0) {
	console.error(
		'academy: this build could be deployed, and it would give the paid lessons away.\n',
	);
	for (const problem of problems) {
		console.error(`✗ ${problem}\n`);
	}
	console.error(
		'For a local preview, build the `production` configuration instead:\n' +
			'  pnpm exec nx build academy\n' +
			'See docs/academy/architecture.md, "Deploying".',
	);
	process.exit(1);
}
console.log('academy: deployable — demo content, no MockCommerce.');
