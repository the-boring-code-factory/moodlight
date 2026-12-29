import {
	array,
	type InferOutput,
	maxLength,
	nonEmpty,
	object,
	optional,
	pipe,
	string,
	url,
} from 'valibot';
import { Localized } from './catalogue';

/**
 * Who teaches, read from `instructor.json` beside the catalogue.
 *
 * ⚠️ The profile is content, not code: the real one lives in the private
 * `academy-content` repository with the lessons, and the demo carries a
 * placeholder (`docs/academy/content.md`). Nothing personal belongs in this
 * public repository — not even here as an example.
 */
export const CareerStep = object({
	years: string(),
	company: string(),
	role: Localized,
	work: Localized,
});
export type CareerStep = InferOutput<typeof CareerStep>;

export const Instructor = object({
	name: pipe(string(), nonEmpty()),
	/** The monogram drawn in place of a photo. */
	initials: pipe(string(), nonEmpty(), maxLength(3)),
	headline: Localized,
	/** The few lines of the card. */
	short: Localized,
	/** The paragraphs of the "About" page. */
	story: array(Localized),
	career: array(CareerStep),
	education: optional(Localized),
	languages: optional(Localized),
	linkedin: optional(pipe(string(), url())),
});
export type Instructor = InferOutput<typeof Instructor>;
