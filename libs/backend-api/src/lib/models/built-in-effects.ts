import { array, literal, object, parse } from 'valibot';
import shipped from '../effects/built-in.json';
import { Composition } from './composition';

const Shipped = object({
	format: literal('moodlight-effects'),
	effects: array(Composition),
});

/**
 * The effects shipped with the application — the website's four. One file
 * for both sides: `studio.rs` adds them to the library at the first start
 * (and a removed one never comes back); the browser's mock starts with them.
 * Parsed like any file of effects: a broken one fails the tests.
 */
export const builtInEffects = (): Composition[] =>
	structuredClone(parse(Shipped, shipped).effects);
