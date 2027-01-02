/**
 * A walkthrough: a page presenting itself, one part at a time — the part
 * outlined, a card beside it saying what it is for.
 *
 * Product-agnostic, like `libs/ui`: the steps are written by each page, and
 * name what they present by an **anchor** — a name an element of the page
 * carries (`synWalkthroughAnchor`) — never by a selector.
 */

/** Where the card stands against the part it presents, when there is room. */
export type WalkthroughPlacement = 'above' | 'below' | 'start' | 'end';

export interface WalkthroughStep {
	/** The anchor of the part presented. A step whose anchor is not on the page is skipped. */
	anchor: string;
	title: string;
	body: string;
	/** Where the card goes first; it moves to another side when that one has no room. */
	placement?: WalkthroughPlacement;
	/**
	 * Readies the page before the step shows — opens a drawer, chooses a tab
	 * — so the part presented is there to be outlined.
	 */
	before?: () => void | Promise<void>;
}

export interface Walkthrough {
	/** What the memory keeps it under: `studio`, `dashboard`. */
	id: string;
	/**
	 * Raised when the page changes enough to be presented again: a
	 * walkthrough seen at an older version starts once more on its own.
	 */
	version: number;
	/** The dialog's name for a screen reader: "The effect studio". */
	label: string;
	steps: readonly WalkthroughStep[];
}
