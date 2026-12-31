import { maskOf, type Selection, shapeOf } from '@moodlight/backend-api';
import { AVERAGED, type DeskLed } from './desk-drawing';
import type { Placed } from './desk-layout';

/** A point on the desk, in millimetres. */
export type Point = { x: number; y: number };

/** One drawn LED, where it stands on the desk, and the cell it lights. */
export type DeskCell = {
	device: string;
	/** The shape its selection is kept under (`"6x22"`), and its size. */
	shape: string;
	rows: number;
	columns: number;
	row: number;
	column: number;
	/**
	 * The points that decide whether a selection takes it: its centre — or,
	 * for a ring, the middle of each edge, since its centre is under whatever
	 * lies on the mat.
	 */
	points: readonly Point[];
};

/** How a new selection meets the one already there. */
export type Mode = 'replace' | 'add' | 'subtract';

/** A device-local point, turned and moved onto the desk. */
export function toDesk({ drawing, placement }: Placed, local: Point): Point {
	const turn = (placement.rotation * Math.PI) / 180;
	const x = local.x - drawing.width / 2;
	const y = local.y - drawing.height / 2;
	return {
		x: placement.x + x * Math.cos(turn) - y * Math.sin(turn),
		y: placement.y + x * Math.sin(turn) + y * Math.cos(turn),
	};
}

/** A desk point, back into a device's own millimetres. */
export function toLocal({ drawing, placement }: Placed, point: Point): Point {
	const turn = (-placement.rotation * Math.PI) / 180;
	const x = point.x - placement.x;
	const y = point.y - placement.y;
	return {
		x: x * Math.cos(turn) - y * Math.sin(turn) + drawing.width / 2,
		y: x * Math.sin(turn) + y * Math.cos(turn) + drawing.height / 2,
	};
}

const centreOf = (led: DeskLed): Point => ({
	x: led.x + led.width / 2,
	y: led.y + led.height / 2,
});

const edgesOf = (led: DeskLed): Point[] => [
	{ x: led.x + led.width / 2, y: led.y },
	{ x: led.x + led.width, y: led.y + led.height / 2 },
	{ x: led.x + led.width / 2, y: led.y + led.height },
	{ x: led.x, y: led.y + led.height / 2 },
];

/**
 * Every LED a selection can take, on the desk. A zone the engine only ever
 * averages (an Alienware's hood) has no cell of its own, so it cannot be
 * picked.
 */
export function cellsOf(placed: readonly Placed[]): DeskCell[] {
	return placed.flatMap((each) => {
		const { device, drawing } = each;
		return drawing.leds
			.filter((led) => led.column !== AVERAGED)
			.map((led) => ({
				device: device.id,
				shape: shapeOf(drawing.rows, drawing.columns),
				rows: drawing.rows,
				columns: drawing.columns,
				row: led.row,
				column: led.column,
				points: (led.ring ? edgesOf(led) : [centreOf(led)]).map((point) =>
					toDesk(each, point),
				),
			}));
	});
}

/** Whether a point lies in a rectangle given by two opposite corners. */
export const inRectangle =
	(from: Point, to: Point) =>
	({ x, y }: Point): boolean =>
		x >= Math.min(from.x, to.x) &&
		x <= Math.max(from.x, to.x) &&
		y >= Math.min(from.y, to.y) &&
		y <= Math.max(from.y, to.y);

/** Whether a point lies in the ellipse inscribed in that rectangle. */
export const inEllipse = (from: Point, to: Point) => {
	const cx = (from.x + to.x) / 2;
	const cy = (from.y + to.y) / 2;
	const rx = Math.abs(to.x - from.x) / 2;
	const ry = Math.abs(to.y - from.y) / 2;
	return ({ x, y }: Point): boolean =>
		rx > 0 && ry > 0 && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
};

/** Whether a point lies in a polygon — the lasso's path, closed. Even-odd. */
export const inPolygon =
	(path: readonly Point[]) =>
	({ x, y }: Point): boolean => {
		let inside = false;
		for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
			const a = path[i];
			const b = path[j];
			if (!a || !b) continue;
			if (
				a.y > y !== b.y > y &&
				x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
			) {
				inside = !inside;
			}
		}
		return inside;
	};

/** The cells a shape takes: any of whose points falls inside it. */
export function within(
	cells: readonly DeskCell[],
	test: (point: Point) => boolean,
): DeskCell[] {
	return cells.filter((cell) => cell.points.some(test));
}

/** What a selection covers now, per shape on the desk, cell by cell. */
export function masksOf(
	selection: Selection | undefined,
	cells: readonly DeskCell[],
): Map<string, { columns: number; mask: boolean[] }> {
	const masks = new Map<string, { columns: number; mask: boolean[] }>();
	for (const { shape, rows, columns } of cells) {
		if (masks.has(shape)) continue;
		const mask =
			(selection && maskOf(selection, rows, columns)) ??
			Array<boolean>(rows * columns).fill(false);
		masks.set(shape, { columns, mask });
	}
	return masks;
}

/**
 * The selection after a pick: the cells taken replace it, join it, or are
 * taken out of it. Answers only the shapes that change.
 *
 * ⚠️ Kept per **shape** (STU-3): taking a key on one keyboard takes it on
 * every keyboard of that shape, and replacing clears every shape on the desk
 * the pick did not reach.
 */
export function pick(
	selection: Selection | undefined,
	cells: readonly DeskCell[],
	taken: readonly DeskCell[],
	mode: Mode,
): { shape: string; columns: number; mask: boolean[] }[] {
	const before = masksOf(selection, cells);
	const after = new Map(
		[...before].map(([shape, { columns, mask }]) => [
			shape,
			{ columns, mask: mode === 'replace' ? mask.map(() => false) : [...mask] },
		]),
	);
	for (const cell of taken) {
		const entry = after.get(cell.shape);
		if (!entry) continue;
		entry.mask[cell.row * cell.columns + cell.column] = mode !== 'subtract';
	}
	return [...after]
		.filter(([shape, { mask }]) => {
			const old = before.get(shape)?.mask ?? [];
			return mask.some((on, index) => on !== old[index]);
		})
		.map(([shape, { columns, mask }]) => ({ shape, columns, mask }));
}

/** Whether one drawn LED is in the selection, for the desk to outline it. */
export function isPicked(
	masks: ReadonlyMap<string, { columns: number; mask: readonly boolean[] }>,
	shape: string,
	led: DeskLed,
): boolean {
	if (led.column === AVERAGED) return false;
	const entry = masks.get(shape);
	return !!entry?.mask[led.row * entry.columns + led.column];
}
