import { Injectable } from '@angular/core';
import { safeParse, summarize } from 'valibot';
import { Catalogue, type Lang } from '../../models/catalogue';
import { Instructor } from '../../models/instructor';

/**
 * The only gateway to the course content.
 *
 * Today it reads the files shipped with the site (`.content` — the private
 * content or the demo, see `apps/academy/content.mjs` — served as `/content`). ⚠️ That is the browser/mock path only: a paid lesson served as a
 * public file is readable by anyone who guesses its URL. In production the
 * paid Markdown and the video tokens must come from a server that checks the
 * buyer first — see `docs/academy/architecture.md`.
 */
@Injectable({ providedIn: 'root' })
export class ContentApi {
	async catalogue(): Promise<Catalogue> {
		const response = await fetch('/content/catalogue.json');
		if (!response.ok) {
			throw new Error(`catalogue: HTTP ${response.status}`);
		}
		const result = safeParse(Catalogue, await response.json());
		if (!result.success) {
			throw new Error(`catalogue: invalid\n${summarize(result.issues)}`);
		}
		return result.output;
	}

	/** Who teaches: shipped beside the catalogue, from the same content. */
	async instructor(): Promise<Instructor> {
		const response = await fetch('/content/instructor.json');
		if (!response.ok) {
			throw new Error(`instructor: HTTP ${response.status}`);
		}
		const result = safeParse(Instructor, await response.json());
		if (!result.success) {
			throw new Error(`instructor: invalid\n${summarize(result.issues)}`);
		}
		return result.output;
	}

	/** The lesson's Markdown, in the given language. */
	async lesson(course: string, lang: Lang, lesson: string): Promise<string> {
		const response = await fetch(
			`/content/courses/${course}/${lang}/${lesson}.md`,
		);
		if (!response.ok) {
			throw new Error(
				`lesson ${course}/${lang}/${lesson}: HTTP ${response.status}`,
			);
		}
		return response.text();
	}
}
