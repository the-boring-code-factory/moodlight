# Academy — making a lesson video

A lesson video is recorded in **OBS**, in one take: the narrator talks over
clips that `apps/academy-studio` renders, with the webcam inlaid in a corner the
clips leave empty. Requirement ACA-14 in [`docs/requirements.md`](../requirements.md).

## Why clips, and not one video

A video that plays by itself sets the pace and the narrator runs after it. So a
lesson is cut into **beats**, and a beat into **steps**: each step is one clip
that plays a short animation (one to two seconds), then **holds its last frame
for ten minutes**. The narrator speaks at their own pace and presses _next_; the
next clip starts on the very frame the previous one ended on, so the cut does
not show.

## Where the lessons are

The beats and scripts of the real lessons are course content: they live in the
private `academy-content` repository, under `studio/` (see
[`content.md`](content.md)), with the list of lessons ready to record. This
repository holds the renderer and one demo lesson, `demo`.

## Files

```
apps/academy-studio/
  render.mjs                     beats → clips (Playwright + ffmpeg)
  studio.css                     the look: academy palette, 1920×1080, webcam corner
<content>/studio/<lesson>/<lang>/   academy-content/, or apps/academy/demo-content/
  beats.html                     the visuals, one <section class="beat"> per beat
  script.md                      what to say, one block per clip, same names
```

Output, not committed: `dist/academy-studio/<lesson>/<lang>/`

- `clips/NN-S-<beat>.mp4`: the clips, in playlist order
- `stills/`: each clip's last frame, to review a render without playing it
- `pages/`: each beat's HTML, to open in a browser while writing one

## Rendering

```sh
pnpm exec nx run academy-studio:render --lesson=primitives --lang=fr
# while writing: one beat, two-second holds, the webcam corner outlined
node apps/academy-studio/render.mjs primitives fr --only choisir --hold=2 --guides
```

A lesson renders in about four minutes. Time is
not real: every animation is paused and seeked frame by frame, so a render does
not depend on how fast the machine is. It needs `ffmpeg` on the `PATH`, and the
JetBrains Mono font installed: it is not bundled.

## Writing a beat

```html
<section class="beat" id="choisir" data-steps="3">
  <h2 data-step="1">Overflow expected? We choose.</h2>
  <div class="row" data-step="2" data-at="0.2">…</div>
  <pre data-lang="rust" data-reveal="2:3" data-mark="1:2" data-error="3:3">…</pre>
</section>
```

| Attribute               | On            | Means                                                    |
| ----------------------- | ------------- | -------------------------------------------------------- |
| `data-steps="n"`        | the beat      | how many clips it makes (default 1)                      |
| `data-step="k"`         | any element   | hidden before step k, animates in at step k, stays after |
| `data-at="0.3"`         | any element   | delays its animation, in seconds, to stagger a group     |
| `data-fx="pop"`/`grow`  | any element   | another entrance: scale in, or grow from the left (bars) |
| `data-lang="rust"`/`ts` | `<pre>`       | highlighted by shiki, framed, labelled                   |
| `data-file="path"`      | `<pre>`       | the source file, shown next to the label                 |
| `data-reveal="2-3:2"`   | `<pre>`       | lines 2 and 3 appear at step 2                           |
| `data-mark="1:2"`       | `<pre>`       | line 1 is highlighted from step 2                        |
| `data-error="1:2"`      | `<pre>`       | line 1 is underlined as an error from step 2             |
| `class="clear"`         | a lower block | keeps its right edge out of the webcam corner            |
| `class="small"`         | `<pre>`       | 30 px code instead of 36, for long lines                 |
| `class="notag"`         | `<pre>`       | no language label: inline code in a one-language beat    |
| `data-bare`             | the beat      | no progress label: title and outro cards                 |
| `%ASSETS%`              | any `src`     | the academy's `public/` folder (`%ASSETS%/mark.svg`)     |

### Code that changes in place

```html
<div class="morph" data-lang="ts" data-step="1" data-class="clear">
  <pre data-version="1">…the first version…</pre>
  <pre data-version="2" data-mark="2">…the next one…</pre>
</div>
```

At step 2, the words both versions share slide to their new place, the ones
that go fade out, the new ones fade in, then the lines in `data-mark` light up.
Use it to grow code from a naive version, as in lesson 4's `valider` and
`solution-ts`. Words are matched by text (a longest common subsequence), so a
word that moves past another fades rather than slides.

`<meta name="title" content="…">` at the top of `beats.html` names the lesson in
the progress label, top right: "Les types primitifs · 12 / 17". Title and outro
cards do not count.

Code inside `<pre>` escapes `<` as `&lt;`. Animations are CSS only (see the head
of `studio.css`): a transition or a timer would not be seen by the renderer.

⚠️ **Check the webcam corner.** Anything below y = 762 must end left of
x = 1392. Render with `--guides` and look at the stills; `class="clear"` fixes
most cases.

⚠️ **Every output on screen is real.** Compiler errors, panics and results were
produced by running the code (rustc 2021 edition, Node), not written from
memory. Keep it that way when adding a beat.

## Picture quality

- **Colours are exact.** Screenshots are sRGB; the encoder converts them with
  the BT.709 matrix and tags the file so. Untagged, players assume BT.709 anyway
  and every colour drifts. Measured: `#331b2e` comes back as `#341b2e`.
- **4:4:4, CRF 14.** Coloured text on a dark ground is what chroma subsampling
  blurs first. The clips are an intermediate: OBS subsamples once, when it
  records, rather than twice.
- **No B-frames, one hold frame every four seconds.** With B-frames at such a
  low rate, VLC fails with "Timestamp conversion failed" — and OBS plays the
  clips through VLC.
- **No ligatures in code.** JetBrains Mono turns `->` into an arrow; a beginner
  would copy the arrow.

## Recording in OBS

One-time setup, on a 1920×1080 canvas at 30 fps:

1. **Clips**: add a _VLC Video Source_, with every clip of the lesson in its
   playlist, in name order, and _Loop playlist_ off. On Arch, the source exists
   only once `vlc` is installed.
2. **Webcam**: a _Video Capture Device_ source, above the clips, set by _Edit
   Transform_ to position 1392, 762 and a 480 × 270 bounding box.
3. **Microphone**: an _Audio Input Capture_ source.
4. **Hotkeys** (_Settings → Hotkeys_, under the VLC source): _Playlist Next_
   and _Playlist Previous_. Page Down / Page Up let a presentation clicker do
   it. On Wayland, OBS hotkeys work only while OBS has the focus.

Keep OBS's defaults in _Settings → Advanced → Video_: colour format NV12,
colour space Rec. 709, range Limited — the clips are tagged to match. In
_Settings → Output_, recording quality _Indistinguishable_ (simple mode) is
enough for text.

Then record, follow `script.md`, and press _next_ at the end of each block. A
fumbled beat: _previous_, and say it again; cut the bad take afterwards.

## After the recording

```sh
# MP4 for Mux, voice levelled to −16 LUFS
ffmpeg -i recording.mkv -c:v copy -af loudnorm=I=-16:TP=-1.5:LRA=11 \
  -c:a aac -b:a 160k -movflags +faststart lesson.mp4
```

ACA-13 applies to the recording too: no Razer name, logo or product on screen,
which includes the desk behind the webcam.
