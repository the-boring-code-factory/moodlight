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
inject(Walkthroughs).startIfUnseen(studioWalkthrough); // a first visit
inject(Walkthroughs).start(studioWalkthrough); // a help button
```

- **Anchors, not selectors**: a step names a part by the anchor an element
  carries. A step whose anchor is not on the page, or hidden, is passed
  over; `before` can open what holds it.
- **Accessible**: the card is a modal dialog; the focus moves to each
  step's heading and stays in the card; each step is announced; Escape
  ends, the arrow keys go on and back; ending gives the focus back.
- **Remembered** by `WALKTHROUGH_MEMORY` (`localStorage` by default) at the
  walkthrough's version. Tests and story plays that drive a page provide
  `allSeen()`, so no walkthrough opens over them.
- **Colours**: `src/walkthrough.theme.scss`, one mixin the application
  includes once.

```sh
pnpm exec nx test walkthrough
pnpm exec nx lint walkthrough
```
