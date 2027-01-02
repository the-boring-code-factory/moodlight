# walkthrough

A page presenting itself, one part at a time: the part outlined under a
veil, a card beside it saying what it is for. Product-agnostic, like
`libs/ui`; each page writes its own steps. Built on the Angular CDK
(overlay, focus trap, live announcer) — no tour library.

```ts
import { WalkthroughAnchor, Walkthroughs, type Walkthrough } from '@moodlight/walkthrough';

export const studioWalkthrough: Walkthrough = {
  id: 'studio',
  version: 1, // raise it when the page changes enough to be presented again
  label: 'The effect studio',
  steps: [
    { anchor: 'tools', title: 'Tools', body: '…', placement: 'end' },
    { anchor: 'library', title: 'The library', body: '…', before: () => drawer.open() },
  ],
};
```

```html
<nav synWalkthroughAnchor="tools">…</nav>
```

```ts
constructor() {
	// Offered to the help button while the page is on screen, and started
	// on a first visit. Withdrawn — and ended, if showing — with the page.
	offerWalkthrough(studioWalkthrough);
}
```

```ts
inject(Walkthroughs).startOffered(); // a help button: the latest offered
inject(Walkthroughs).start(studioWalkthrough); // or one in particular
```

- **Anchors, not selectors**: a step names a part by the anchor an element
  carries. A step whose anchor is not on the page, or hidden, is passed
  over; `before` can open what holds it.
- **Accessible**: the card is a modal dialog; the focus moves to each
  step's heading and stays in the card; each step is announced; Escape
  ends, the arrow keys go on and back; ending gives the focus back.
- **Remembered** by `WALKTHROUGH_MEMORY` (`localStorage` by default) at the
  walkthrough's version, once it is ended. One that found nothing of itself
  on the page is not counted as seen.
- **Never by itself under automation**: `offerWalkthrough` does not start
  one when `navigator.webdriver` is set — Playwright, story plays, the
  website's captures. The application's unit tests set it too
  (`test-setup.ts`). The help button still works there.
- **Keys stay in the card**: none reaches the page beneath — not its
  shortcuts, nor a CDK dialog's Escape.
- **Colours**: `src/walkthrough.theme.scss`, one mixin the application
  includes once.

```sh
pnpm exec nx test walkthrough
pnpm exec nx lint walkthrough
```
