import { parse } from 'valibot';
import shipped from '../effects/built-in.json';
import type { Composition } from './composition';
import { EffectsFile } from './effects-file';

/**
 * The effects shipped with the application — the website's four. One file
 * for both sides: `studio.rs` adds them to the library at the first start
 * (and a removed one never comes back); the browser's mock starts with them.
 * A file of effects like any export, parsed as one: a broken one fails the
 * tests.
 */
export const builtInEffects = (): Composition[] =>
	structuredClone(parse(EffectsFile, shipped).effects);
