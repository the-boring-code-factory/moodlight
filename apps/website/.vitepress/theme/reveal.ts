// The home page's sections appear as they scroll into view.
//
// Progressive: nothing is hidden until this has run and decided to animate,
// so a visitor without JavaScript, or one whose system asks for less motion,
// sees every section at once. Each section is revealed once, then left alone.

import { nextTick, onBeforeUnmount, onMounted, type Ref, watch } from 'vue';

/** How far a section must be into the window before it appears. */
const THRESHOLD = 0.15;
/** Between the items of one section: text, then picture. */
const STAGGER_MS = 140;

type Side = 'left' | 'right' | 'up';

/**
 * Which way each item of a band comes in. A split's two columns come from
 * their own side — in the order they are *shown*, which `split--flip`
 * reverses; anything else rises.
 */
function mark(band: HTMLElement): void {
	const split = band.querySelector<HTMLElement>(':scope > .split');
	const items = split ? [...split.children] : [...band.children];
	const shownOrder = split
		? [...items].sort(
				(a, b) =>
					a.getBoundingClientRect().left - b.getBoundingClientRect().left,
			)
		: items;

	items.forEach((item, index) => {
		const element = item as HTMLElement;
		let side: Side = 'up';
		if (split && shownOrder.length === 2) {
			side = shownOrder[0] === element ? 'left' : 'right';
		}
		element.dataset['reveal'] = side;
		element.style.setProperty(
			'--reveal-delay',
			`${shownOrder.indexOf(element) * STAGGER_MS}ms`,
		);
	});
}

export function useReveal(active: Ref<boolean>, path: Ref<string>): void {
	let observer: IntersectionObserver | null = null;

	const stop = () => {
		observer?.disconnect();
		observer = null;
		document.documentElement.classList.remove('can-reveal');
	};

	const start = async () => {
		stop();
		if (!active.value) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		if (!('IntersectionObserver' in window)) return;

		await nextTick();
		const bands = [...document.querySelectorAll<HTMLElement>('#content .band')];
		if (bands.length === 0) return;

		bands.forEach(mark);
		observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (!entry.isIntersecting) continue;
					entry.target.classList.add('revealed');
					observer?.unobserve(entry.target);
				}
			},
			{ threshold: THRESHOLD },
		);
		for (const band of bands) observer.observe(band);
		// Last, so the items are marked and observed before they are hidden:
		// a band already on screen is revealed on the observer's first call.
		document.documentElement.classList.add('can-reveal');
	};

	onMounted(start);
	watch([active, path], start);
	onBeforeUnmount(stop);
}
