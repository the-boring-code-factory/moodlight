---
name: launch-website
description: Launch the public product website (apps/website, VitePress) and, if needed, the developer docs (apps/docsite) locally, or rebuild them exactly as Cloudflare Pages serves them. Use when asked to run, preview, open or check the website, the download page, or the docs.
---

# Launch the website

Two VitePress sites. In production they are one: the docs are served under
`/docs/` of the website on Cloudflare Pages (`.github/workflows/website.yml`,
https://moodlight-enb.pages.dev).

## Develop

```sh
pnpm exec nx serve website     # http://localhost:4300 — the product site
pnpm exec nx serve docsite     # http://localhost:5173 — the developer docs
```

Hot reload on every `.md` / `.vue` change. Locally the two run separately, so
links from the website to `/docs/` do not resolve in dev — check those with the
production preview below.

## Preview what Cloudflare serves

```sh
SITE_BASE=/ DOCS_BASE=/docs/ pnpm exec nx run-many -t build -p website docsite --skip-nx-cache --parallel=1
rm -rf dist/apps/website/docs && cp -r dist/apps/docsite dist/apps/website/docs
pnpm dlx serve dist/apps/website -l 4301
```

The same steps as the workflow. Building both at once occasionally fails
with "failed to resolve import vue/server-renderer", in CI and in the
pre-commit hook alike; `docsite:build` therefore depends on `website:build`
(`apps/docsite/project.json`), so Nx never runs the two together. Keep
`--parallel=1` anyway when building by hand.

## The What's new page needs the network

`whats-new.md` is filled at build time by `releases.data.mts`, which reads the
GitHub releases API. Locally, offline or rate limited, the build still
succeeds and the page says the versions could not be read — a warning is
printed. In CI (`CI` set) the same failure stops the build, so an empty page
is never published. Export `GITHUB_TOKEN` to stay clear of the anonymous limit
of 60 requests an hour.

## Related

- `pnpm exec nx run website:capture` retakes the site's screenshots from the app.
- Publishing starts by itself on a push to `main` touching `apps/website` or
  `apps/docsite`, on a published release, or by hand (GitHub → Actions →
  Website → Run workflow), and then waits for the maintainer's approval in the
  `website` environment. Never approve a deployment, nor run the workflow,
  without the user asking — the site is public.

## Stop

| What               | Port | How                |
| ------------------ | ---- | ------------------ |
| Website (dev)      | 4300 | `Ctrl+C` / task id |
| Docs (dev)         | 5173 | `Ctrl+C` / task id |
| Production preview | 4301 | `Ctrl+C` / task id |

- Started by you in a terminal: `Ctrl+C` there.
- Started by an agent: the agent stops it by its task id (`TaskStop`).
- A port still taken after that is a server left over from an earlier session
  or a closed terminal. Find it with `ss -ltnp | grep :<port>`, and **ask the
  user before killing a process you did not start** — it may be theirs.
