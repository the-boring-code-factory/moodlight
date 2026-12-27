# Academy — where the course content lives

The courses are sold, so their text is **not in this repository**. It lives in a
private one, [`the-boring-code-factory/academy-content`](https://github.com/the-boring-code-factory/academy-content),
cloned beside the code. Requirement ACA-16 in [`docs/requirements.md`](../requirements.md).

| What                                      | Where                                                     |
| ----------------------------------------- | --------------------------------------------------------- |
| The site's code, the studio's renderer    | here, public (MIT)                                        |
| The catalogue, the lessons, their scripts | `academy-content`, private (all rights reserved)          |
| A small demo of each, so everything runs  | here, `apps/academy/demo-content/`                        |
| The videos                                | in no repository: Mux for playback, plus a backup outside |

## Working with the real content

```sh
git clone git@github.com:the-boring-code-factory/academy-content.git academy-content
```

at the root of this repository. `/academy-content` is in `.gitignore`: it is a
repository of its own, committed and pushed on its own. Nothing else to set up.

## How the choice is made

`apps/academy/content.mjs` picks the content, in this order:

1. `ACADEMY_CONTENT=<dir>`, when set;
2. `academy-content/`, when it holds a `catalogue.json`;
3. `apps/academy/demo-content/` otherwise — a fresh clone, CI, a contributor.

Both have the same layout:

```
catalogue.json
courses/<course>/<lang>/<lesson>.md     the lessons, read by the site
studio/<lesson>/<lang>/beats.html       the visuals, read by the studio
studio/<lesson>/<lang>/script.md        what to say over them
```

The `content` target (`node apps/academy/content.mjs link`) points the symlink
`apps/academy/.content` at the folder chosen; `build`, `serve` and `test` depend
on it, so the site and `catalogue.spec.ts` name one path whichever content is
there. The build copies only `catalogue.json` and `courses/**/*.md` from it:
the studio's files and the content repository's own notes never reach the site.

⚠️ Nx does not see ignored files, so the cache could not notice a change in
`academy-content`. `build` and `test` take a runtime input,
`content.mjs hash`, that hashes the folder in use: editing a lesson, or
switching between the demo and the real content, reruns them.

## Formatting the content

Prettier ignores what `.gitignore` lists, so `pnpm format` does not reach
`academy-content`. Format it explicitly, from the root of this repository:

```sh
pnpm exec prettier --ignore-path .prettierignore --write academy-content
```

## Run the demo

```sh
ACADEMY_CONTENT=apps/academy/demo-content pnpm exec nx serve academy
ACADEMY_CONTENT=apps/academy/demo-content node apps/academy-studio/render.mjs demo en --hold=2
```
