import { LiveAnnouncer } from '@angular/cdk/a11y';
import {
	type ConnectedPosition,
	Overlay,
	type OverlayRef,
} from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { DOCUMENT } from '@angular/common';
import {
	type ComponentRef,
	computed,
	Injectable,
	inject,
	type Signal,
	signal,
} from '@angular/core';
import { WALKTHROUGH_MEMORY } from './walkthrough-memory';
import type {
	Walkthrough,
	WalkthroughPlacement,
	WalkthroughStep,
} from './walkthrough-model';
import { WalkthroughCard } from './walkthrough-card/walkthrough-card';
import {
	type Spot,
	WalkthroughSpotlight,
} from './walkthrough-spotlight/walkthrough-spotlight';

/** The step showing, for whoever wants to know. */
export type Showing = {
	walkthrough: Walkthrough;
	index: number;
	step: WalkthroughStep;
};

const GAP = 14;

const SIDES: Record<WalkthroughPlacement, ConnectedPosition> = {
	below: {
		originX: 'center',
		originY: 'bottom',
		overlayX: 'center',
		overlayY: 'top',
		offsetY: GAP,
	},
	above: {
		originX: 'center',
		originY: 'top',
		overlayX: 'center',
		overlayY: 'bottom',
		offsetY: -GAP,
	},
	end: {
		originX: 'end',
		originY: 'center',
		overlayX: 'start',
		overlayY: 'center',
		offsetX: GAP,
	},
	start: {
		originX: 'start',
		originY: 'center',
		overlayX: 'end',
		overlayY: 'center',
		offsetX: -GAP,
	},
};

/** The side asked for first, then the others — and, for a part too big for any, over it. */
const positionsFor = (
	placement: WalkthroughPlacement = 'below',
): ConnectedPosition[] => [
	SIDES[placement],
	...(Object.keys(SIDES) as WalkthroughPlacement[])
		.filter((side) => side !== placement)
		.map((side) => SIDES[side]),
	{
		originX: 'center',
		originY: 'center',
		overlayX: 'center',
		overlayY: 'center',
	},
];

const frame = () =>
	new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

const sameSpot = (a: Spot | null, b: Spot | null) =>
	a === b ||
	(!!a &&
		!!b &&
		a.x === b.x &&
		a.y === b.y &&
		a.width === b.width &&
		a.height === b.height);

/**
 * Runs walkthroughs: one at a time, over the whole page, in the CDK's
 * overlay — a veil cut out round the part presented (`WalkthroughSpotlight`)
 * and a card beside it (`WalkthroughCard`).
 *
 * The parts are found by their anchors (`synWalkthroughAnchor`), which
 * register here; a step whose anchor is not on the page is passed over.
 * Ending — done, skipped or Escape — remembers the walkthrough as seen and
 * gives the focus back to where it was.
 */
@Injectable({ providedIn: 'root' })
export class Walkthroughs {
	readonly #overlay = inject(Overlay);
	readonly #memory = inject(WALKTHROUGH_MEMORY);
	readonly #announcer = inject(LiveAnnouncer);
	readonly #document = inject(DOCUMENT);

	readonly #anchors = new Map<string, HTMLElement[]>();
	readonly #showing = signal<Showing | null>(null);

	/** The step showing, or `null`. */
	readonly showing: Signal<Showing | null> = this.#showing.asReadonly();

	/** What the pages on screen offer, the latest — a dialog over a page — last. */
	readonly #offers = signal<readonly Walkthrough[]>([]);

	/** The walkthrough a help button starts: the latest offered, or `null`. */
	readonly offered = computed(() => this.#offers().at(-1) ?? null);

	#veil: OverlayRef | null = null;
	#spotlight: ComponentRef<WalkthroughSpotlight> | null = null;
	#pane: OverlayRef | null = null;
	#card: ComponentRef<WalkthroughCard> | null = null;
	#target: HTMLElement | null = null;
	#spot: Spot | null = null;
	#tracking = 0;
	/** Bumped by every move, so a step still readying is dropped when another starts. */
	#move = 0;
	#returnTo: HTMLElement | null = null;

	// ── anchors ───────────────────────────────────────────────────────────

	/** An element of the page a step can present. The latest of a name wins. */
	register(anchor: string, element: HTMLElement): void {
		this.#anchors.set(anchor, [...(this.#anchors.get(anchor) ?? []), element]);
	}

	unregister(anchor: string, element: HTMLElement): void {
		const left = (this.#anchors.get(anchor) ?? []).filter(
			(each) => each !== element,
		);
		if (left.length) this.#anchors.set(anchor, left);
		else this.#anchors.delete(anchor);
	}

	#find(anchor: string): HTMLElement | null {
		const shown = (this.#anchors.get(anchor) ?? []).filter(
			// Not hidden — a closed panel's part is passed over. Where there
			// is no layout (jsdom), connected is enough.
			(each) => each.isConnected && (each.checkVisibility?.() ?? true),
		);
		return shown[shown.length - 1] ?? null;
	}

	// ── offers ────────────────────────────────────────────────────────────

	/**
	 * A page, or a dialog, says it can be presented — what a help button
	 * starts. Prefer `offerWalkthrough()`, which withdraws it with the page.
	 */
	offer(walkthrough: Walkthrough): void {
		this.#offers.update((offers) => [...offers, walkthrough]);
	}

	/** The page is gone: its walkthrough with it, ended unseen if showing. */
	withdraw(walkthrough: Walkthrough): void {
		const offers = [...this.#offers()];
		const at = offers.lastIndexOf(walkthrough);
		if (at >= 0) offers.splice(at, 1);
		this.#offers.set(offers);
		if (this.#showing()?.walkthrough === walkthrough) this.#close();
	}

	/** Starts what is offered — the help button. */
	startOffered(): void {
		const walkthrough = this.offered();
		if (walkthrough) void this.start(walkthrough);
	}

	// ── running ───────────────────────────────────────────────────────────

	/** Whether it was seen at its version or a later one. */
	isSeen(walkthrough: Walkthrough): boolean {
		const seen = this.#memory.seen(walkthrough.id);
		return seen !== null && seen >= walkthrough.version;
	}

	/** Starts it when it was not seen at its version — a page's first visit. */
	startIfUnseen(walkthrough: Walkthrough): boolean {
		if (this.isSeen(walkthrough)) return false;
		void this.start(walkthrough);
		return true;
	}

	/** Starts it, at its first step or the one given; one already running ends first. */
	async start(walkthrough: Walkthrough, from = 0): Promise<void> {
		if (this.#showing()) this.#close();
		const active = this.#document.activeElement;
		this.#returnTo = active instanceof HTMLElement ? active : null;
		await this.#go(walkthrough, from, 1);
	}

	/** The next step, or the end after the last. */
	next(): void {
		const showing = this.#showing();
		if (!showing) return;
		void this.#go(showing.walkthrough, showing.index + 1, 1);
	}

	previous(): void {
		const showing = this.#showing();
		if (!showing || showing.index === 0) return;
		void this.#go(showing.walkthrough, showing.index - 1, -1);
	}

	/** Ends it — done, skipped or Escape — remembered as seen. */
	end(): void {
		const showing = this.#showing();
		if (!showing) return;
		this.#memory.remember(showing.walkthrough.id, showing.walkthrough.version);
		this.#close();
		const back = this.#returnTo;
		this.#returnTo = null;
		if (back?.isConnected) back.focus();
	}

	/**
	 * Shows the first step from `index`, going `direction`, whose part is on
	 * the page. None left going on: the walkthrough is over. None going back:
	 * it stays where it was.
	 */
	async #go(
		walkthrough: Walkthrough,
		index: number,
		direction: 1 | -1,
	): Promise<void> {
		const move = ++this.#move;
		for (
			let at = index;
			at >= 0 && at < walkthrough.steps.length;
			at += direction
		) {
			const step = walkthrough.steps[at];
			if (!step) continue;
			await step.before?.();
			// Whatever `before` opened is drawn by the next frame.
			await frame();
			if (move !== this.#move) return;
			const target = this.#find(step.anchor);
			if (!target) continue;
			this.#show(walkthrough, at, step, target);
			return;
		}
		// Past the last: over. Nothing shown at all — the page not drawn yet —
		// is not seen: it will be offered again.
		if (direction === 1 && this.#showing()) this.end();
	}

	#show(
		walkthrough: Walkthrough,
		index: number,
		step: WalkthroughStep,
		target: HTMLElement,
	): void {
		this.#open();
		target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
		this.#target = target;
		this.#spot = null;
		this.#pane?.updatePositionStrategy(
			this.#overlay
				.position()
				.flexibleConnectedTo(target)
				.withPositions(positionsFor(step.placement))
				.withFlexibleDimensions(false)
				.withPush(true)
				.withViewportMargin(16),
		);
		this.#card?.setInput('label', walkthrough.label);
		this.#card?.setInput('heading', step.title);
		this.#card?.setInput('body', step.body);
		this.#card?.setInput('index', index);
		this.#card?.setInput('count', walkthrough.steps.length);
		// Attached to the overlay, outside any view: drawn now, whatever the
		// application's change detection.
		this.#card?.changeDetectorRef.detectChanges();
		this.#showing.set({ walkthrough, index, step });
		this.#follow();
		void this.#announcer.announce(
			`${walkthrough.label}, step ${index + 1} of ${walkthrough.steps.length}: ${step.title}`,
			'polite',
		);
	}

	/** The veil, then the card above it: created once per walkthrough. */
	#open(): void {
		if (this.#veil) return;
		this.#veil = this.#overlay.create({
			positionStrategy: this.#overlay.position().global(),
			panelClass: 'syn-walkthrough-veil-pane',
		});
		this.#spotlight = this.#veil.attach(
			new ComponentPortal(WalkthroughSpotlight),
		);
		this.#pane = this.#overlay.create({
			positionStrategy: this.#overlay.position().global(),
			scrollStrategy: this.#overlay.scrollStrategies.reposition(),
			panelClass: 'syn-walkthrough-card-pane',
		});
		const card = this.#pane.attach(new ComponentPortal(WalkthroughCard));
		card.setInput('heading', '');
		card.setInput('body', '');
		card.setInput('index', 0);
		card.setInput('count', 1);
		card.instance.next.subscribe(() => this.next());
		card.instance.previous.subscribe(() => this.previous());
		card.instance.end.subscribe(() => this.end());
		this.#card = card;
	}

	/** Keeps the cut-out and the card on the part, as the page moves under them. */
	#follow(): void {
		cancelAnimationFrame(this.#tracking);
		const track = () => {
			const target = this.#target;
			if (!target || !this.#showing()) return;
			const rect = target.getBoundingClientRect();
			const spot = {
				x: rect.x,
				y: rect.y,
				width: rect.width,
				height: rect.height,
			};
			if (!sameSpot(spot, this.#spot)) {
				this.#spot = spot;
				this.#spotlight?.setInput('spot', spot);
				this.#spotlight?.changeDetectorRef.detectChanges();
				this.#pane?.updatePosition();
			}
			this.#tracking = requestAnimationFrame(track);
		};
		track();
	}

	#close(): void {
		this.#move++;
		cancelAnimationFrame(this.#tracking);
		this.#veil?.dispose();
		this.#pane?.dispose();
		this.#veil = this.#pane = null;
		this.#spotlight = null;
		this.#card = null;
		this.#target = null;
		this.#spot = null;
		this.#showing.set(null);
	}
}
