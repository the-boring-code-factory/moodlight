#!/usr/bin/env node
// pnpm release:version <x.y.z>
//
// Writes the application's version everywhere it lives, so that the tag the
// release workflow checks (tauri.conf.json), the crate (Cargo.toml) and the
// lock files agree:
//
//   apps/moodlight/src-tauri/tauri.conf.json   "version"
//   apps/moodlight/src-tauri/Cargo.toml        [package] version
//   Cargo.lock                               package "app" — through Cargo
//   apps/moodlight/src-tauri/Cargo.lock        package "app" — only if present
//
// Then `cargo metadata --locked` proves the workspace and its lock file agree.
// Any failure puts every file back as it was.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tauriDir = join(root, 'apps/moodlight/src-tauri');

// semver.org's grammar: MAJOR.MINOR.PATCH, an optional pre-release and build.
const SEMVER =
	/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

const fail = (message) => {
	console.error(`release:version: ${message}`);
	process.exit(1);
};

const version = process.argv[2];
if (!version || process.argv.length > 3) {
	fail('usage: pnpm release:version <x.y.z>');
}
if (version.startsWith('v')) {
	fail(
		`"${version}": give the version without the "v" — the tag gets it, not the files`,
	);
}
if (!SEMVER.test(version)) {
	fail(`"${version}" is not a semantic version (x.y.z, e.g. 0.1.2)`);
}

const files = {
	conf: join(tauriDir, 'tauri.conf.json'),
	manifest: join(tauriDir, 'Cargo.toml'),
	lock: join(root, 'Cargo.lock'),
	// No longer read by Cargo since src-tauri joined the root workspace; kept
	// in step while it exists, so that the two lock files never disagree.
	legacyLock: join(tauriDir, 'Cargo.lock'),
};
const show = (file) => relative(root, file);

// Every file as it was, to put back if anything below fails.
const originals = new Map(
	Object.values(files)
		.filter((file) => existsSync(file))
		.map((file) => [file, readFileSync(file, 'utf8')]),
);
const restore = () => {
	for (const [file, text] of originals) writeFileSync(file, text);
};
const abort = (message) => {
	restore();
	fail(`${message} — every file was put back`);
};

/** Replaces the version — group 2 of the single match of `pattern` — in `file`. */
const rewrite = (file, pattern, what) => {
	const text = readFileSync(file, 'utf8');
	const matches = [...text.matchAll(new RegExp(pattern.source, 'gm'))];
	if (matches.length !== 1) {
		abort(`${show(file)}: expected one ${what}, found ${matches.length}`);
	}
	const [match, before, previous, after] = matches[0];
	if (previous === version) {
		abort(`${show(file)} already says ${version}`);
	}
	writeFileSync(file, text.replace(match, `${before}${version}${after}`));
	return previous;
};

const lockVersion = (file) =>
	readFileSync(file, 'utf8').match(/^name = "app"\nversion = "([^"]+)"$/m)?.[1];

const changes = [];

// A tab-indented, top-level key: render.sh reads it with a tab-anchored sed,
// and Biome formats the file with tabs. Only the value changes.
changes.push([
	files.conf,
	rewrite(
		files.conf,
		/^(\t"version": ")([^"]+)(",)$/,
		'"version" at the top level',
	),
]);

// The first `version =` of the [package] table, i.e. before any other table.
{
	const text = readFileSync(files.manifest, 'utf8');
	const table = text.match(/^\[package\]\n(?:(?!\[)[^\n]*\n)*/m);
	if (!table) abort(`${show(files.manifest)}: no [package] table`);
	const line = table[0].match(/^(version = ")([^"]+)"$/m);
	if (!line) abort(`${show(files.manifest)}: no version in [package]`);
	if (line[2] === version)
		abort(`${show(files.manifest)} already says ${version}`);
	const updated = table[0].replace(line[0], `${line[1]}${version}"`);
	writeFileSync(files.manifest, text.replace(table[0], updated));
	changes.push([files.manifest, line[2]]);
}

// Cargo writes its own lock file: --workspace touches only the workspace's
// members, --offline keeps every other crate where it is.
{
	const previous = lockVersion(files.lock);
	try {
		execFileSync('cargo', ['update', '--workspace', '--offline'], {
			cwd: root,
			stdio: 'inherit',
		});
	} catch {
		abort('cargo update --workspace --offline failed');
	}
	if (lockVersion(files.lock) !== version) {
		abort(
			`${show(files.lock)}: package "app" is not at ${version} after cargo update`,
		);
	}
	changes.push([files.lock, previous]);
}

// Cargo ignores this one (src-tauri is a workspace member), so it cannot
// rewrite it: the "app" entry is edited in place.
if (originals.has(files.legacyLock)) {
	changes.push([
		files.legacyLock,
		rewrite(
			files.legacyLock,
			/^(name = "app"\nversion = ")([^"]+)(")$/,
			'package "app"',
		),
	]);
}

// The proof: Cargo agrees with its lock file without changing it, and sees
// the crate at the new version.
try {
	const metadata = JSON.parse(
		execFileSync(
			'cargo',
			['metadata', '--locked', '--offline', '--format-version', '1'],
			{
				cwd: root,
				encoding: 'utf8',
				maxBuffer: 64 * 1024 * 1024,
			},
		),
	);
	const app = metadata.packages.find(
		(p) => p.name === 'app' && metadata.workspace_members.includes(p.id),
	);
	if (app?.version !== version)
		abort(`cargo metadata sees app ${app?.version}, not ${version}`);
} catch (error) {
	abort(`cargo metadata --locked failed: ${error.message}`);
}

for (const [file, previous] of changes) {
	console.log(`  ${show(file)}: ${previous} → ${version}`);
}
console.log(`
Next:
  git switch -c release-${version}
  git commit -am "chore(release): ${version}"
  open the PR (label it "release"), squash-merge it, then on main:
  git tag v${version} && git push origin v${version}`);
