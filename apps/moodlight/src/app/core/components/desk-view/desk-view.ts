import {
	afterNextRender,
	ChangeDetectionStrategy,
	Component,
	computed,
	DestroyRef,
	type ElementRef,
	inject,
	input,
	model,
	output,
	signal,
	viewChild,
} from '@angular/core';
import {
	at,
	type Composition,
	composeLayers,
	type Selection,
	shapeOf,
} from '@moodlight/backend-api';
import { Button, ButtonGroup, type ButtonGroupOption } from '@moodlight/ui';
import { AVERAGED, type DeskLed } from '../../models/desk-drawing';
import { bounds, type Placed } from '../../models/desk-layout';
import {
	cellsOf,
	type DeskCell,
	inEllipse,
	inPolygon,
	inRectangle,
	isPicked,
	type Mode,
	masksOf,
	type Point,
	pick,
	toLocal,
	within,
} from '../../models/desk-select';
import { DeskStore } from '../../stores/desk-store';
import { EditHistory } from '../../stores/edit-history';

/**
 * What a press or a drag does: move the device under it, pan the view, or
 * pick LEDs — one at a time, in a rectangle, an ellipse, or a lasso.
 */
export type DeskTool =
	'move' | 'hand' | 'select' | 'rectangle' | 'ellipse' | 'lasso';

/** A tool on the floating bar, with its letter and the section it sits in. */
export type DeskToolOption = ButtonGroupOption & {
	value: DeskTool;
	key: string;
	section: 'workspace' | 'devices' | 'zones';
};

/**
 * The floating bar's tools, with an image editor's letters: H pans the
 * view, V moves a device, S picks an LED or a device, M, E and L draw round
 * LEDs. Sorted by what they act on — the workspace, the devices, the
 * lighting zones — as the bar shows them.
 */
export const DESK_TOOLS: readonly DeskToolOption[] = [
	{
		value: 'hand',
		key: 'h',
		section: 'workspace',
		label: 'Hand (H)',
		icon: 'M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15',
	},
	{
		value: 'move',
		key: 'v',
		section: 'devices',
		label: 'Move (V)',
		icon: 'M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20',
	},
	{
		value: 'select',
		key: 's',
		section: 'zones',
		label: 'Select (S): an LED, or a whole device',
		icon: 'M5 3l14 8-6 2-2 6z',
	},
	{
		value: 'rectangle',
		key: 'm',
		section: 'zones',
		label: 'Rectangle (M)',
		icon: 'M4 4h3M10 4h4M17 4h3v3M20 10v4M20 17v3h-3M14 20h-4M7 20H4v-3M4 14v-4M4 7V4',
	},
	{
		value: 'ellipse',
		key: 'e',
		section: 'zones',
		label: 'Ellipse (E)',
		icon: 'M12 5c5 0 9 3 9 7s-4 7-9 7-9-3-9-7 4-7 9-7z',
	},
	{
		value: 'lasso',
		key: 'l',
		section: 'zones',
		label: 'Lasso (L)',
		icon: 'M7 22a5 5 0 0 1-2-4M3.3 14A7 7 0 0 1 3 12c0-5 4-8 9-8s9 3 9 8-4 8-9 8a10 10 0 0 1-3-.4M5 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
	},
];

/** The selection tools: those that pick rather than move. */
const PICKING: ReadonlySet<DeskTool> = new Set([
	'select',
	'rectangle',
	'ellipse',
	'lasso',
]);

/** A change to the selection, for one shape: what it now covers. */
export type CoverChange = { shape: string; columns: number; mask: boolean[] };

/** Shift adds to the selection, Alt takes away: an image editor's keys. */
const modeOf = (event: { shiftKey: boolean; altKey: boolean }): Mode =>
	event.altKey ? 'subtract' : event.shiftKey ? 'add' : 'replace';

/** The part of the desk on screen, in millimetres. */
type View = { x: number; y: number; width: number; height: number };

/** One step of the arrow keys, in millimetres; with Shift, one. */
const STEP = 10;
/** One press of R, in degrees. */
const TURN = 15;
const ZOOM_STEP = 1.25;
const ZOOM_LIMITS = { closest: 120, farthest: 8_000 };

const BLACK = '#000000';

/** The mean of a frame's colours: what a zone with no column shows. */
function average(frame: readonly (readonly string[])[]): string {
	let r = 0;
	let g = 0;
	let b = 0;
	let count = 0;
	for (const row of frame) {
		for (const hex of row) {
			const value = Number.parseInt(hex.slice(1), 16);
			r += (value >> 16) & 0xff;
			g += (value >> 8) & 0xff;
			b += value & 0xff;
			count++;
		}
	}
	if (count === 0) return BLACK;
	const channel = (sum: number) =>
		Math.round(sum / count)
			.toString(16)
			.padStart(2, '0');
	return `#${channel(r)}${channel(g)}${channel(b)}`;
}

/**
 * The studio's desk: every device, drawn where it stands, lit by the
 * composition being built.
 *
 * Each device is lit **as the engine lights it today**, device by device, on
 * its own matrix: the picture across the whole desk comes with STU-13.
 *
 * Devices are moved by dragging them, or from the keyboard — the arrows
 * move the one that has focus, R turns it. The view pans by dragging the
 * empty desk and zooms with the wheel or the buttons.
 */
@Component({
	selector: 'desk-view',
	templateUrl: './desk-view.html',
	styleUrl: './desk-view.scss',
	imports: [Button, ButtonGroup],
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		class: 'desk-view',
		'[class.desk-view--hand]': "tool() === 'hand'",
	},
})
export class DeskView {
	readonly #desk = inject(DeskStore);

	/** What lights the devices. Nothing: they are drawn dark. */
	readonly composition = input<Composition | null | undefined>(undefined);
	/** What a drag does. With the hand, it always pans. */
	readonly tool = model<DeskTool>('move');
	/** The selection being edited — the current layer's. Outlined on the desk. */
	readonly selection = input<Selection | undefined>(undefined);
	/** A pick changed the selection, shape by shape. */
	readonly cover = output<CoverChange[]>();
	/** A still frame at this many seconds, for stories and tests. */
	readonly frozenAt = input<number | undefined>(undefined);

	protected readonly svg = viewChild<ElementRef<SVGSVGElement>>('svg');
	protected readonly seconds = signal(0);

	/** A device being dragged, where it is now; saved when it is let go. */
	readonly #dragging = signal<{ id: string; x: number; y: number } | null>(
		null,
	);

	protected readonly placed = computed<Placed[]>(() => {
		const dragging = this.#dragging();
		return this.#desk.placed().map((each) =>
			dragging && each.device.id === dragging.id
				? {
						...each,
						placement: { ...each.placement, x: dragging.x, y: dragging.y },
					}
				: each,
		);
	});

	/** The mat first: it lies under the keyboard and the mouse. */
	protected readonly drawn = computed(() =>
		[...this.placed()].sort(
			(a, b) => Number(!!b.drawing.beneath) - Number(!!a.drawing.beneath),
		),
	);

	/** Chosen by the user; until then, the whole desk. */
	readonly #chosenView = signal<View | null>(null);
	protected readonly view = computed<View>(
		() => this.#chosenView() ?? bounds(this.#desk.placed()),
	);
	protected readonly viewBox = computed(() => {
		const { x, y, width, height } = this.view();
		return `${x} ${y} ${width} ${height}`;
	});

	/** Each device's LED colours for the current frame, by device id. */
	protected readonly colours = computed(() => {
		const composition = this.composition();
		const tick = at(this.seconds());
		const lit = new Map<string, string[]>();
		for (const { device, drawing } of this.placed()) {
			if (!composition) {
				lit.set(
					device.id,
					drawing.leds.map(() => BLACK),
				);
				continue;
			}
			const frame = composeLayers(
				composition,
				drawing.rows,
				drawing.columns,
				tick,
			);
			const mean = drawing.leds.some((led) => led.column === AVERAGED)
				? average(frame)
				: BLACK;
			lit.set(
				device.id,
				drawing.leds.map((led) =>
					led.column === AVERAGED
						? mean
						: (frame[led.row]?.[led.column] ?? BLACK),
				),
			);
		}
		return lit;
	});

	protected readonly status = signal('');

	protected readonly picking = computed(() => PICKING.has(this.tool()));

	readonly #cells = computed(() => cellsOf(this.#desk.placed()));

	/** What the selection covers, per shape: what the desk outlines. */
	protected readonly masks = computed(() =>
		masksOf(this.selection(), this.#cells()),
	);

	protected pickedLed(each: Placed, led: DeskLed): boolean {
		return isPicked(
			this.masks(),
			shapeOf(each.drawing.rows, each.drawing.columns),
			led,
		);
	}

	/** The shape being drawn by a selection tool, in desk millimetres. */
	protected readonly marquee = signal<{
		tool: DeskTool;
		from: Point;
		to: Point;
		path: Point[];
	} | null>(null);

	protected readonly lassoPath = computed(() =>
		(this.marquee()?.path ?? []).map(({ x, y }) => `${x},${y}`).join(' '),
	);

	#emit(taken: readonly DeskCell[], mode: Mode): void {
		const changes = pick(this.selection(), this.#cells(), taken, mode);
		if (changes.length) this.cover.emit(changes);
	}

	/**
	 * A press with the select tool: the LED under it, or the whole device
	 * when it lands on the body, or nothing on the empty desk.
	 */
	#pickAt(point: Point, mode: Mode): void {
		const cells = this.#cells();
		// The topmost first: the mat is drawn beneath the rest.
		for (const each of [...this.drawn()].reverse()) {
			const local = toLocal(each, point);
			const { drawing, device } = each;
			const led = drawing.leds.find(
				(one) =>
					one.column >= 0 &&
					local.x >= one.x &&
					local.x <= one.x + one.width &&
					local.y >= one.y &&
					local.y <= one.y + one.height &&
					// A ring lights only its edge: inside it is the mat, not it.
					(!one.ring ||
						Math.min(
							local.x - one.x,
							one.x + one.width - local.x,
							local.y - one.y,
							one.y + one.height - local.y,
						) < 14),
			);
			const onBody =
				local.x >= 0 &&
				local.x <= drawing.width &&
				local.y >= 0 &&
				local.y <= drawing.height;
			if (led) {
				this.#emit(
					cells.filter(
						(cell) =>
							cell.device === device.id &&
							cell.row === led.row &&
							cell.column === led.column,
					),
					mode,
				);
				return;
			}
			if (onBody && !drawing.beneath) {
				this.#emit(
					cells.filter((cell) => cell.device === device.id),
					mode,
				);
				return;
			}
		}
		this.#emit([], mode);
	}

	#startPick(event: PointerEvent): boolean {
		if (!this.picking()) return false;
		const at = this.#toDesk(event);
		if (!at) return true;
		if (this.tool() === 'select') {
			this.#pickAt(at, modeOf(event));
			return true;
		}
		this.marquee.set({ tool: this.tool(), from: at, to: at, path: [at] });
		this.svg()?.nativeElement.setPointerCapture?.(event.pointerId);
		return true;
	}

	#dragPick(event: PointerEvent): boolean {
		const marquee = this.marquee();
		if (!marquee) return false;
		const at = this.#toDesk(event);
		if (!at) return true;
		this.marquee.set({
			...marquee,
			to: at,
			path: marquee.tool === 'lasso' ? [...marquee.path, at] : marquee.path,
		});
		return true;
	}

	#endPick(event: PointerEvent): boolean {
		const marquee = this.marquee();
		if (!marquee) return false;
		this.marquee.set(null);
		const test =
			marquee.tool === 'rectangle'
				? inRectangle(marquee.from, marquee.to)
				: marquee.tool === 'ellipse'
					? inEllipse(marquee.from, marquee.to)
					: inPolygon(marquee.path);
		this.#emit(within(this.#cells(), test), modeOf(event));
		return true;
	}

	/** An icon button on the floating bar: what it is called, what it does. */
	protected readonly workspaceActions = [
		{
			label: 'Zoom in (+)',
			icon: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4M11 8v6M8 11h6',
			run: () => this.zoomIn(),
		},
		{
			label: 'Zoom out (−)',
			icon: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4M8 11h6',
			run: () => this.zoomOut(),
		},
		{
			label: 'Whole desk (0)',
			icon: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
			run: () => this.fit(),
		},
	] as const;

	protected readonly deviceActions = [
		{
			label: 'Reset the arrangement',
			icon: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
			run: () => void this.arrangeAgain(),
		},
	] as const;

	protected readonly toolsOf = (section: DeskToolOption['section']) =>
		DESK_TOOLS.filter((tool) => tool.section === section);

	// ── history ──────────────────────────────────────────────────────────

	readonly #history = inject(EditHistory);
	protected readonly undoLabel = this.#history.undoLabel;
	protected readonly redoLabel = this.#history.redoLabel;

	protected async undo(): Promise<void> {
		const label = await this.#history.undo();
		if (label) this.status.set(`Undone: ${label}.`);
	}

	protected async redo(): Promise<void> {
		const label = await this.#history.redo();
		if (label) this.status.set(`Redone: ${label}.`);
	}

	/** + and − zoom, 0 shows the whole desk — keys a CAD program answers. */
	protected onViewKey(event: KeyboardEvent): void {
		const keys: Record<string, () => void> = {
			'+': () => this.zoomIn(),
			'=': () => this.zoomIn(),
			'-': () => this.zoomOut(),
			'0': () => this.fit(),
		};
		const run = keys[event.key];
		if (run && !event.ctrlKey && !event.metaKey) {
			event.preventDefault();
			run();
		}
	}

	protected transformOf({ drawing, placement }: Placed): string {
		return `translate(${placement.x} ${placement.y}) rotate(${placement.rotation}) translate(${-drawing.width / 2} ${-drawing.height / 2})`;
	}

	protected colourOf(id: string, index: number): string {
		return this.colours().get(id)?.[index] ?? BLACK;
	}

	protected trackLed(index: number, led: DeskLed): string {
		return `${index}:${led.row}:${led.column}`;
	}

	// ── the view ─────────────────────────────────────────────────────────

	protected zoom(factor: number, around?: { x: number; y: number }): void {
		const view = this.view();
		const width = Math.min(
			ZOOM_LIMITS.farthest,
			Math.max(ZOOM_LIMITS.closest, view.width / factor),
		);
		const scale = width / view.width;
		const height = view.height * scale;
		const centre = around ?? {
			x: view.x + view.width / 2,
			y: view.y + view.height / 2,
		};
		this.#chosenView.set({
			x: centre.x - (centre.x - view.x) * scale,
			y: centre.y - (centre.y - view.y) * scale,
			width,
			height,
		});
	}

	protected zoomIn(): void {
		this.zoom(ZOOM_STEP);
	}

	protected zoomOut(): void {
		this.zoom(1 / ZOOM_STEP);
	}

	protected fit(): void {
		this.#chosenView.set(null);
	}

	protected onWheel(event: WheelEvent): void {
		event.preventDefault();
		this.zoom(
			event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP,
			this.#toDesk(event),
		);
	}

	/** Client pixels to desk millimetres. `undefined` where there is no layout. */
	#toDesk(event: {
		clientX: number;
		clientY: number;
	}): { x: number; y: number } | undefined {
		const svg = this.svg()?.nativeElement;
		const matrix = svg?.getScreenCTM?.();
		if (!svg || !matrix) return undefined;
		const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(
			matrix.inverse(),
		);
		return { x: point.x, y: point.y };
	}

	/** Where a pan started, in client pixels, and the view it started from. */
	#panning: { x: number; y: number; view: View } | null = null;

	protected onDeskDown(event: PointerEvent): void {
		if (event.button !== 0) return;
		if (this.#startPick(event)) return;
		this.#panning = { x: event.clientX, y: event.clientY, view: this.view() };
		(event.currentTarget as Element).setPointerCapture?.(event.pointerId);
	}

	protected onDeskMove(event: PointerEvent): void {
		if (this.#dragPick(event)) return;
		if (this.#grab) {
			this.#dragTo(event);
			return;
		}
		const panning = this.#panning;
		const svg = this.svg()?.nativeElement;
		if (!panning || !svg) return;
		// Measured against the view as it was, so the point under the pointer
		// stays under it: the view moving changes what a pixel is.
		const { view } = panning;
		const scale = view.width / Math.max(1, svg.getBoundingClientRect().width);
		this.#chosenView.set({
			...view,
			x: view.x - (event.clientX - panning.x) * scale,
			y: view.y - (event.clientY - panning.y) * scale,
		});
	}

	protected onDeskUp(event?: PointerEvent): void {
		if (event && this.#endPick(event)) return;
		this.#panning = null;
		void this.#drop();
	}

	// ── moving a device ──────────────────────────────────────────────────

	#grab: { id: string; offset: { x: number; y: number } } | null = null;

	protected onDeviceDown(
		event: PointerEvent,
		{ device, placement }: Placed,
	): void {
		// Only the move tool moves a device. With the hand it is part of the
		// view, and a selection tool picks it: the desk handles both.
		if (event.button !== 0 || this.tool() !== 'move') return;
		event.stopPropagation();
		const at = this.#toDesk(event);
		if (!at) return;
		this.#grab = {
			id: device.id,
			offset: { x: at.x - placement.x, y: at.y - placement.y },
		};
		this.#dragging.set({ id: device.id, x: placement.x, y: placement.y });
		this.svg()?.nativeElement.setPointerCapture?.(event.pointerId);
	}

	#dragTo(event: PointerEvent): void {
		const grab = this.#grab;
		const at = this.#toDesk(event);
		if (!grab || !at) return;
		this.#dragging.set({
			id: grab.id,
			x: at.x - grab.offset.x,
			y: at.y - grab.offset.y,
		});
	}

	async #drop(): Promise<void> {
		const dragging = this.#dragging();
		this.#grab = null;
		if (!dragging) return;
		await this.#desk.place(dragging.id, dragging.x, dragging.y);
		this.#dragging.set(null);
	}

	protected onDeviceKey(
		event: KeyboardEvent,
		{ device, placement }: Placed,
	): void {
		const step = event.shiftKey ? 1 : STEP;
		const moves: Record<string, [number, number]> = {
			ArrowLeft: [-step, 0],
			ArrowRight: [step, 0],
			ArrowUp: [0, -step],
			ArrowDown: [0, step],
		};
		const move = moves[event.key];
		if (move) {
			event.preventDefault();
			void this.#desk.place(
				device.id,
				placement.x + move[0],
				placement.y + move[1],
			);
			return;
		}
		if (event.key === 'r' || event.key === 'R') {
			event.preventDefault();
			const rotation = placement.rotation + (event.shiftKey ? -TURN : TURN);
			void this.#desk.place(device.id, placement.x, placement.y, rotation);
			this.status.set(
				`${device.name} turned to ${((rotation % 360) + 360) % 360}°.`,
			);
		}
	}

	protected async arrangeAgain(): Promise<void> {
		if (await this.#desk.arrangeAgain()) {
			this.#chosenView.set(null);
			this.status.set('Every device is back in its place by kind.');
		}
	}

	constructor() {
		const destroyRef = inject(DestroyRef);

		afterNextRender(() => {
			const frozen = this.frozenAt();
			if (frozen !== undefined) {
				this.seconds.set(frozen);
				return;
			}
			// An animation nobody asked for is what this setting is about; a
			// still frame still shows the colours.
			const reduced =
				typeof matchMedia === 'function' &&
				matchMedia('(prefers-reduced-motion: reduce)').matches;
			if (reduced) return;

			const started = performance.now();
			let frame = 0;
			const draw = (now: number) => {
				this.seconds.set((now - started) / 1000);
				frame = requestAnimationFrame(draw);
			};
			frame = requestAnimationFrame(draw);
			destroyRef.onDestroy(() => cancelAnimationFrame(frame));
		});
	}
}
