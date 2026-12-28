# Academy — architecture

The paid-courses site: `apps/academy`. Requirements ACA-1 to ACA-14 in
[`docs/requirements.md`](../requirements.md); the courses themselves in
[`catalogue.md`](catalogue.md).

## Decisions

Taken with the maintainer on 2026-12-25.

| Decision          | Choice                                   | Why                                                                                                                                                                                                                   |
| ----------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Business model    | One course at a time, plus bundles later | The model of Total TypeScript and Decoded Frontend. A course sells for years; a subscription asks for new content every month.                                                                                        |
| Payments          | **Paddle**, as merchant of record        | The seller is in Alberta. EU VAT is owed from the first sale to an EU consumer (no threshold for a non-EU seller), and US sales tax varies by state. A merchant of record is the legal seller and collects all of it. |
| Not Lemon Squeezy | —                                        | Stripe closes it on 2027-03-31; it takes no new stores.                                                                                                                                                               |
| Not Patreon       | Possible later as a support channel only | 10 % platform fee plus processing, no course structure (progress, exercises), the audience stays on Patreon.                                                                                                          |
| Languages         | French and English from the start        | Runtime switching (`core/i18n/i18n.ts`), not Angular's build-time i18n: one build, and switching keeps the page.                                                                                                      |
| Format            | Video + full text + exercise, per lesson | The text stands alone; a lesson can ship before its video.                                                                                                                                                            |
| Location          | A new Nx app in this monorepo            | It reuses `libs/ui` (buttons, `ThemeService`) and the brand of `apps/website`.                                                                                                                                        |

⚠️ Not legal advice. Before the first sale: confirm the GST small-supplier
status with an accountant, and write the privacy policy (Alberta PIPA) and the
newsletter consent (CASL).

## How it works today (browser/mock)

```
catalogue.json ──valibot──▶ CatalogueStore ──▶ catalogue / course / lesson pages
<course>/<lang>/<lesson>.md ──fetch──▶ lesson page (marked → HTML)
MockCommerce (localStorage, validated) ──owned()──▶ which lessons open
```

- The content (`apps/academy/.content`, the private repository or the demo —
  see [`content.md`](content.md)) is copied to `/content` by the build. The catalogue is parsed
  with valibot at load time, and `catalogue.spec.ts` checks it before it ships:
  schema, unique slugs, a price on everything for sale, and the Markdown of
  every `ready` lesson in **both** languages.
- `Commerce` is abstract. `MockCommerce` makes every purchase succeed and keeps
  it in this browser; the course page says so ("Demo mode").
- A locked lesson is never fetched by the page — but its file is still public.
  That is acceptable for the mock and **not** for production (ACA-7): see
  [Deploying](#deploying), which blocks it.

## What production needs

1. **A small server** (serverless functions — Cloudflare Workers or Vercel):
   - `POST /api/paddle/webhook` — verifies Paddle's signature, records
     `email → course` on `transaction.completed`, removes it on refund;
   - sign-in by e-mail link (ACA-9);
   - `GET /api/lessons/:course/:lang/:lesson` — returns the Markdown only to a
     buyer (or for a free lesson);
   - `GET /api/videos/:lesson/token` — a signed Mux playback token for a buyer.
2. **Paid Markdown is no longer copied to `/content`**, but to storage the
   server alone reads. Free lessons can stay public.
3. **`PaddleCommerce`** replaces `MockCommerce`: Paddle.js opens the overlay
   checkout with the course's `paddlePriceId`, and `owned()` comes from the
   server.
4. **Mux** for video: signed playback ids, subtitles in both languages.

The mock stays: it is how the site is built and tested without an account
anywhere.

## Deploying

**No deployment before ACA-7.** Until a server checks the purchase, the build
copies every lesson of the content in use into `dist/apps/academy/content`, and
the paywall is `MockCommerce`, in the browser: a deployed build would serve the
paid lessons as public files, and let anyone "buy" a course for free.

No workflow deploys the academy yet. The day one does, it builds the `deploy`
configuration, and that configuration refuses to build while this is true:

```sh
pnpm exec nx run academy:build:deploy
```

- `academy:build:deploy` is `production` plus a guard. It depends on the
  `content` target, and Nx runs a dependency in the configuration of the task
  that asked for it when the dependency has one by that name: here
  `content:deploy`, which links the content and then runs
  `apps/academy/deploy-guard.mjs`.
- The guard fails when `apps/academy/.content` does not resolve to
  `apps/academy/demo-content`, or when an application source other than
  `core/commerce/commerce.ts` (and the specs) still names `MockCommerce`. It
  says which, and the build stops before Angular runs.
- **It fails today, on purpose**: `app.config.ts` provides `MockCommerce`. It
  passes once `PaddleCommerce` and the server of ACA-7 are in, on the demo
  content — paid Markdown then goes to the server's storage, not to `dist/`.
- `production` (the default) and `development` do not run it. That is what
  keeps the pre-commit hook and `nx run-many -t build` green with
  `academy-content/` cloned, and it is the escape hatch for a local preview of
  the real content: `pnpm exec nx build academy`. Such a build is never
  deployed — the deploy workflow names `build:deploy`, nothing else.

The lesson page binds the lesson's HTML through `[innerHTML]` and lets
Angular's sanitizer strip scripts and handlers, which is enough while the
lessons are the author's own Markdown. It is never wrapped in
`bypassSecurityTrustHtml`. Lessons coming from a server or from other authors
go through DOMPurify first.

## Rights

The code is public and MIT-licensed; the lessons are not. They live in the
private `academy-content` repository ([`content.md`](content.md)), whose
`LICENSE.md` reserves all rights on them. **Never commit a paid lesson here**:
once pushed it is readable by anyone, and stays in the history after deletion.

## Run it

```sh
pnpm exec nx serve academy   # http://localhost:4500
pnpm exec nx run-many -t lint test build typecheck -p academy
```
