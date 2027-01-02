import { builtInEffects } from './built-in-effects';

describe('the effects shipped with the application', () => {
	it('are the website’s four, each with an id of its own', () => {
		const effects = builtInEffects();
		expect(effects.map(({ name }) => name)).toEqual([
			'Sunset',
			'Lagoon',
			'Candle',
			'Blossom',
		]);
		expect(new Set(effects.map(({ id }) => id)).size).toBe(4);
	});
});
