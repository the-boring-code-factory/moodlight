import {
	array,
	finite,
	type InferOutput,
	maxLength,
	maxValue,
	minLength,
	minValue,
	number,
	object,
	pipe,
	string,
} from 'valibot';

/** Ten metres either way: a value beyond is a bug, not a desk. */
const Millimetres = pipe(
	number(),
	finite(),
	minValue(-10_000),
	maxValue(10_000),
);

/**
 * Where one device stands on the studio's desk, as `desk::Placement`
 * serialises it: its centre in millimetres, turned `rotation` degrees
 * clockwise. A device with no placement has not been moved yet, and the
 * interface places it by kind.
 */
export const Placement = object({
	participant: pipe(string(), minLength(1), maxLength(128)),
	x: Millimetres,
	y: Millimetres,
	rotation: pipe(number(), finite()),
});
export type Placement = InferOutput<typeof Placement>;

export const Placements = pipe(array(Placement), maxLength(256));
