// The published releases, read from GitHub when the site is built (#158).
//
// At build time, never from the visitor's browser: a visit makes no request to
// GitHub, and `website.yml` rebuilds the site on `release: published`, so the
// page follows each release with nothing copied by hand.
//
// The API's answer is an external value, so it is parsed with valibot before
// use (AGENTS.md §6). `GITHUB_TOKEN`, when set, keeps the build clear of the
// anonymous rate limit (60 requests an hour per address).

import {
	array,
	boolean,
	type InferOutput,
	isoTimestamp,
	nullable,
	object,
	parse,
	pipe,
	string,
	url,
} from 'valibot';
import { createMarkdownRenderer, defineLoader } from 'vitepress';

const REPOSITORY = 'the-boring-code-factory/moodlight';

const GitHubRelease = object({
	tag_name: string(),
	name: nullable(string()),
	html_url: pipe(string(), url()),
	body: nullable(string()),
	draft: boolean(),
	prerelease: boolean(),
	published_at: nullable(pipe(string(), isoTimestamp())),
});
type GitHubRelease = InferOutput<typeof GitHubRelease>;

/** One version, as the page shows it. */
export interface Release {
	tag: string;
	/** `2026-12-29`. */
	date: string;
	/** The hand-written summary, rendered; `null` when the release has none. */
	summary: string | null;
	url: string;
}

declare const data: Release[];
export { data };

/**
 * The hand-written part of a release's notes: everything above what GitHub
 * generates. A first `## ` heading naming the version is dropped — the page
 * already says which version it is.
 */
export function splitSummary(body: string): string {
	const generated = body.search(
		/<!-- Release notes generated|^## What's Changed|^\*\*Full Changelog\*\*/m,
	);
	const text = (generated === -1 ? body : body.slice(0, generated)).trim();
	return text.replace(/^##\s+.*\n?/, '').trim();
}

async function fetchReleases(): Promise<GitHubRelease[]> {
	const token = process.env['GITHUB_TOKEN'];
	const response = await fetch(
		`https://api.github.com/repos/${REPOSITORY}/releases?per_page=100`,
		{
			headers: {
				Accept: 'application/vnd.github+json',
				'X-GitHub-Api-Version': '2022-11-28',
				...(token ? { Authorization: `Bearer ${token}` } : {}),
			},
		},
	);
	if (!response.ok) {
		throw new Error(
			`GitHub answered ${response.status} ${response.statusText}`,
		);
	}
	return parse(array(GitHubRelease), await response.json());
}

export default defineLoader({
	async load(): Promise<Release[]> {
		let releases: GitHubRelease[];
		try {
			releases = await fetchReleases();
		} catch (error) {
			// ⚠️ In CI a page with no release would be published as if there
			// were none: fail the build instead. Locally, offline or rate
			// limited, the rest of the site is still worth building.
			if (process.env['CI']) throw error;
			console.warn(
				`[releases] could not read the releases, the page will be empty: ${error}`,
			);
			return [];
		}

		const markdown = await createMarkdownRenderer(process.cwd());
		// The summary is shown with `v-html`: plain Markdown only, no raw HTML
		// from a release body reaches the page.
		markdown.set({ html: false });
		return releases
			.filter(
				(release) =>
					!release.draft && !release.prerelease && release.published_at,
			)
			.sort((a, b) =>
				(b.published_at ?? '').localeCompare(a.published_at ?? ''),
			)
			.map((release) => {
				const summary = splitSummary(release.body ?? '');
				return {
					tag: release.tag_name,
					date: (release.published_at ?? '').slice(0, 10),
					summary: summary ? markdown.render(summary) : null,
					url: release.html_url,
				};
			});
	},
});
