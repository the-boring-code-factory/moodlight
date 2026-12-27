// Where the academy's content comes from.
//
// The courses are sold, so their text is not in this repository: it lives in a
// private one, cloned beside the code as `academy-content/`. Without it — a
// fresh clone, CI, a contributor — the site and the studio run on the demo in
// `apps/academy/demo-content/`, which has the same layout:
//
//   catalogue.json
//   courses/<course>/<lang>/<lesson>.md
//   studio/<lesson>/<lang>/{beats.html,script.md}
//
// ACADEMY_CONTENT=<dir> overrides the choice.
//
//   node apps/academy/content.mjs link   points apps/academy/.content at it
//   node apps/academy/content.mjs hash   prints a hash of it, for Nx's cache
//
// The site reads `.content` (a symlink) rather than either folder, so the build
// configuration and the tests name one path whichever content is there.

import { createHash } from 'node:crypto';
import {
	existsSync,
	lstatSync,
	readdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');

export const PRIVATE = join(root, 'academy-content');
export const DEMO = join(here, 'demo-content');
export const LINK = join(here, '.content');

/** The content folder in use: the override, the private one, or the demo. */
export function contentRoot() {
	if (process.env.ACADEMY_CONTENT) {
		return resolve(process.env.ACADEMY_CONTENT);
	}
	return existsSync(join(PRIVATE, 'catalogue.json')) ? PRIVATE : DEMO;
}

/** Every file under `dir`, sorted, skipping its `.git`. */
function files(dir) {
	return readdirSync(dir, { withFileTypes: true, recursive: true })
		.filter(
			(e) => e.isFile() && !relative(dir, e.parentPath).startsWith('.git'),
		)
		.map((e) => join(e.parentPath, e.name))
		.sort();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const dir = contentRoot();
	switch (process.argv[2]) {
		case 'link': {
			// lstat, not exists: a link to a folder that went away is still there.
			if (lstatSync(LINK, { throwIfNoEntry: false })) {
				rmSync(LINK, { force: true });
			}
			symlinkSync(relative(here, dir), LINK, 'dir');
			console.log(
				`academy content: ${dir === DEMO ? 'demo' : relative(root, dir)}`,
			);
			break;
		}
		case 'hash': {
			const hash = createHash('sha256').update(dir);
			for (const file of files(dir)) {
				hash.update(relative(dir, file)).update(readFileSync(file));
			}
			console.log(hash.digest('hex'));
			break;
		}
		default:
			console.error('usage: content.mjs link | hash');
			process.exit(1);
	}
}
