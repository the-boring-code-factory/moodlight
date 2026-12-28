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
  see [`content.md`](content.md)) is copied to `/content` by the build —
  only the catalogue and the free lessons, in every configuration
  ([Deploying](#deploying)). The catalogue is parsed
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

**No build contains a paid lesson** — `production`, `development` and
`nx serve academy` alike. Every file of a build is public and the paywall runs
in the browser, so a paid lesson copied into `dist/` would be a paid lesson
given away, to a visitor of a deployed site or to whoever gets a copy of a
local build. Every configuration ships the catalogue and the **free** lessons
only; paid lessons are read in `academy-content/` itself, or in the studio.

- The `content` target links `.content` (`content.mjs link`) and then copies
  what may ship to `apps/academy/.public-content` (`content.mjs public`): the
  catalogue and each lesson the catalogue marks `free`, in every language
  written. It then checks that folder and fails if it holds any Markdown that
  is not a free lesson of the catalogue.
- Every configuration takes its `/content` from `.public-content`, never
  from `.content`. A paid lesson opened in the site is simply not there: the
  page shows its load error.
- This holds whatever content is cloned, the private `academy-content/`
  included, so the pre-commit hook, `nx run-many -t build` and CI need no
  exception.

**Still no deployment before ACA-7.** Paid lessons reach a buyer through the
server of ACA-7 (Markdown in private storage, R2; videos through Mux with
signed playback tokens), and `PaddleCommerce` replaces `MockCommerce`, which
lets anyone "buy" a course for free. Until then, nothing deploys the academy.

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
