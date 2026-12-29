// Where the academy's content comes from.
//
// The courses are sold, so their text is not in this repository: it lives in a
// private one, cloned beside the code as `academy-content/`. Without it — a
// fresh clone, CI, a contributor — the site and the studio run on the demo in
// `apps/academy/demo-content/`, which has the same layout:
//
//   catalogue.json
//   instructor.json                       who teaches: shipped, shown on the site
//   courses/<course>/<lang>/<lesson>.md
//   studio/<lesson>/<lang>/{beats.html,script.md}
//
// ACADEMY_CONTENT=<dir> overrides the choice.
//
//   node apps/academy/content.mjs link     points apps/academy/.content at it
//   node apps/academy/content.mjs public   copies what may ship to
//                                          apps/academy/.public-content
//   node apps/academy/content.mjs hash     prints a hash of it, for Nx's cache
//
// ⚠️ Every build ships `.public-content`, never `.content`: the catalogue, the
// instructor's profile and the free lessons only — `production`, `development` and `nx serve` alike.
// Every file of a build is public, and the paywall runs in the browser, so a
// paid lesson copied into `dist/` is a paid lesson given away. Paid lessons
// reach a reader through the server of ACA-7, never through the build.
//
// The site reads `.content` (a symlink) rather than either folder, so the build
// configuration and the tests name one path whichever content is there.

import { createHash } from 'node:crypto';
import {
	copyFileSync,
	existsSync,
	lstatSync,
	mkdirSync,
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
export const PUBLIC = join(here, '.public-content');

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

/**
 * The lessons of `dir`'s catalogue, each with whether it is free:
 * `courses/<course>/<lang>/<lesson>.md` relative paths, one per language
 * folder the course has.
 */
export function lessons(dir) {
	const catalogue = JSON.parse(
		readFileSync(join(dir, 'catalogue.json'), 'utf8'),
	);
	const found = [];
	for (const course of catalogue.courses ?? []) {
		const courseDir = join(dir, 'courses', course.slug);
		const langs = existsSync(courseDir)
			? readdirSync(courseDir, { withFileTypes: true })
					.filter((e) => e.isDirectory())
					.map((e) => e.name)
			: [];
		for (const module of course.modules ?? []) {
			for (const lesson of module.lessons ?? []) {
				for (const lang of langs) {
					found.push({
						path: join('courses', course.slug, lang, `${lesson.slug}.md`),
						free: lesson.free === true,
					});
				}
			}
		}
	}
	return found;
}

/**
 * Copy what a build may ship — the catalogue and the free lessons — from
 * `dir` to `PUBLIC`, then prove it: any Markdown there that is not a free
 * lesson of the catalogue (a paid one, or one the catalogue does not name)
 * fails it.
 */
function publish(dir) {
	rmSync(PUBLIC, { recursive: true, force: true });
	mkdirSync(PUBLIC, { recursive: true });
	copyFileSync(join(dir, 'catalogue.json'), join(PUBLIC, 'catalogue.json'));
	// The instructor's profile is shown on the site, so it ships with it.
	copyFileSync(join(dir, 'instructor.json'), join(PUBLIC, 'instructor.json'));

	const written = lessons(dir).filter((l) => existsSync(join(dir, l.path)));
	const free = written.filter((l) => l.free);
	for (const lesson of free) {
		mkdirSync(dirname(join(PUBLIC, lesson.path)), { recursive: true });
		copyFileSync(join(dir, lesson.path), join(PUBLIC, lesson.path));
	}

	const allowed = new Set(free.map((l) => l.path));
	const stray = files(PUBLIC)
		.map((file) => relative(PUBLIC, file))
		.filter((file) => file.endsWith('.md') && !allowed.has(file));
	if (stray.length > 0) {
		console.error(
			`academy: refusing to ship lessons that are not free: ${stray.join(', ')}`,
		);
		process.exit(1);
	}
	console.log(
		`academy public content: catalogue, instructor + ${free.length} free lesson file(s); ${written.length - free.length} paid kept out`,
	);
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
		case 'public': {
			publish(dir);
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
			console.error('usage: content.mjs link | public | hash');
			process.exit(1);
	}
}
