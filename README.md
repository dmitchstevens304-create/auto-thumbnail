# Auto Thumbnail Creator

**Turn any video into a YouTube-ready thumbnail, automatically.**

This GitHub Action scans your video, finds the sharpest and best-lit frame, and
lays your headline over it at 1280×720 — the size YouTube asks for. No design
tool, no manual scrubbing for a good frame.

![Example thumbnail](docs/images/hero.jpg)

---

## Why it exists

Grabbing "frame at 10 seconds" usually lands you on a blink, a blur, or a black
transition. This action samples frames across the whole video and scores each one
for sharpness, contrast, brightness and colour, then uses the winner. Black frames,
fades and blown-out whites are rejected outright.

It can also produce several different thumbnails from one video, so you have real
options to A/B test instead of one lucky guess.

---

## Quick start

```yaml
name: Make thumbnails

on:
  push:
    paths:
      - 'videos/**'

jobs:
  thumbnails:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5

      - name: Generate thumbnail
        uses: dmitchstevens304-create/auto-thumbnail@v1
        with:
          video: videos/my-latest-upload.mp4
          title: How I Edit 10x Faster
          subtitle: free tools only

      - uses: actions/upload-artifact@v5
        with:
          name: thumbnails
          path: thumbnails/
```

That's it. The thumbnail lands in `thumbnails/` as a JPEG.

> ffmpeg is **not** preinstalled on GitHub-hosted runners. On Linux runners this
> action installs it for you the first time it runs (about 30 seconds), so the
> example above works as written. On Windows and macOS runners, install it
> yourself first — see [Requirements](#requirements).

---

## Running it from your phone

There is nothing to install on a phone — the Action runs on GitHub's servers.
To trigger it from an iPhone, install the free **GitHub** app, then:

1. Open the repo, tap **Actions**.
2. Tap **Thumbnail from phone**.
3. Tap **Run workflow**.
4. Type your headline, pick a font and how many options you want, tap **Run**.
5. When the run finishes, open it and download the **thumbnails** artifact.

That workflow ships in `.github/workflows/thumbnail-from-phone.yml` and uses
dropdowns for the font, placement and variant count, so there is no YAML to
type on a small screen.

For the video itself, either keep clips in `videos/` in the repo, or paste a
**direct download link** into the `video_url` box and the workflow fetches it.

---

## Fonts

Six display faces are bundled, all open-licensed, so your thumbnails render the
same on every runner. Pick one with the `font` input.

![Bundled fonts](docs/images/fonts.jpg)

| `font` | Face | Best for |
| --- | --- | --- |
| `anton` *(default)* | Anton | Heavy condensed. The classic YouTube look. |
| `bebas` | Bebas Neue | Tall condensed caps. Fits long headlines in a small space. |
| `oswald` | Oswald Bold | Condensed but easier to read at small sizes. |
| `archivo` | Archivo Black | Wide and very heavy. High impact, few words. |
| `poppins` | Poppins Bold | Geometric and friendly. Lifestyle and tutorials. |
| `montserrat` | Montserrat ExtraBold | Wide geometric. Clean and corporate. |

### Using your own font

Commit a `.ttf` or `.otf` to your repo and point at it:

```yaml
with:
  video: videos/clip.mp4
  title: On Brand
  font: brand/fonts/MyBrand-Black.ttf
  subtitle-font: brand/fonts/MyBrand-Regular.ttf
```

Headline and subtitle can use different fonts. Text is measured from the font
file itself, so your own font auto-sizes exactly like the bundled ones.

---

## Text placement

![Placement options](docs/images/placements.jpg)

`placement` accepts `bottom` (default), `top`, `center`, `left` and `right`.

`scrim` controls the shading drawn behind the text so it stays readable over a
busy frame:

| `scrim` | Effect |
| --- | --- |
| `gradient` *(default)* | Smooth fade from the edge the text sits against. |
| `box` | A panel behind the text block only. |
| `darken` | Dims the whole frame evenly. |
| `none` | No shading. |

---

## Inputs

### The basics

| Input | Default | Description |
| --- | --- | --- |
| `video` | *required* | Path to a video, or a glob such as `videos/**/*.mp4`. |
| `output-dir` | `thumbnails` | Where thumbnails are written. |
| `title` | — | Headline. Leave blank for a clean frame grab with no text. |
| `subtitle` | — | Smaller supporting line. |
| `uppercase` | `false` | Upper-case the headline. |
| `basename` | video filename | Output filename, without extension. Single video only. |

### Type

| Input | Default | Description |
| --- | --- | --- |
| `font` | `anton` | Bundled name or a path to your own font file. |
| `subtitle-font` | same as `font` | Font for the subtitle. |
| `font-size` | auto | Force a headline size in px instead of auto-fitting. |
| `title-color` | `#FFFFFF` | Headline colour. |
| `subtitle-color` | `#F2C200` | Subtitle colour. |
| `stroke-color` | `#000000` | Outline colour around the text. |
| `stroke-width` | `6` | Outline thickness in px. `0` turns it off. |

### Layout

| Input | Default | Description |
| --- | --- | --- |
| `placement` | `bottom` | `bottom`, `top`, `center`, `left` or `right`. |
| `scrim` | `gradient` | `gradient`, `box`, `darken` or `none`. |
| `scrim-opacity` | `0.72` | Shading strength, `0` to `1`. |
| `logo` | — | Logo or watermark image to composite on. |
| `logo-position` | `top-right` | Which corner the logo sits in. |
| `logo-scale` | `0.16` | Logo width as a fraction of thumbnail width. |

### Output

| Input | Default | Description |
| --- | --- | --- |
| `width` | `1280` | Output width in px. |
| `height` | `720` | Output height in px. |
| `format` | `jpg` | `jpg` or `png`. |
| `quality` | `2` | JPEG quality, `2` (best) to `31`. Ignored for PNG. |
| `variants` | `1` | How many different thumbnails to make per video. |

### Frame selection

| Input | Default | Description |
| --- | --- | --- |
| `sample-count` | `14` | Candidate frames to sample and score. |
| `skip-start` | `0.08` | Fraction ignored at the start, skipping intros. |
| `skip-end` | `0.08` | Fraction ignored at the end, skipping end cards. |
| `min-gap` | `3` | Minimum seconds between frames chosen for different variants. |
| `no-score` | `false` | Grab at fixed intervals instead of scoring. Faster, worse picks. |

### Environment

| Input | Default | Description |
| --- | --- | --- |
| `install-ffmpeg` | `auto` | Install ffmpeg automatically when the runner lacks it (Linux only). `auto` or `never`. |
| `ffmpeg-path` | `ffmpeg` | Path to the ffmpeg binary. |
| `ffprobe-path` | `ffprobe` | Path to the ffprobe binary. |
| `fail-on-error` | `true` | Fail the step if any video could not be processed. |

---

## Outputs

| Output | Description |
| --- | --- |
| `thumbnails` | Newline-separated paths of every thumbnail generated. |
| `thumbnail` | Path of the first thumbnail. |
| `count` | How many were generated. |
| `json` | JSON array of each video, its thumbnails and the timestamps chosen. |

```yaml
      - id: thumbs
        uses: dmitchstevens304-create/auto-thumbnail@v1
        with:
          video: videos/clip.mp4
          title: Watch This

      - run: echo "Made ${{ steps.thumbs.outputs.count }} at ${{ steps.thumbs.outputs.thumbnail }}"
```

---

## Recipes

### Three options to A/B test

```yaml
with:
  video: videos/clip.mp4
  title: You Are Doing This Wrong
  variants: 3
  min-gap: 10
```

Produces `clip-1.jpg`, `clip-2.jpg` and `clip-3.jpg` from three different
moments at least 10 seconds apart.

### Every video in a folder

```yaml
with:
  video: 'videos/**/*.mp4'
  output-dir: thumbnails
```

Each thumbnail is named after its source video.

### Branded, with a logo

```yaml
with:
  video: videos/clip.mp4
  title: Episode 12
  font: archivo
  title-color: '#FFE400'
  stroke-color: '#101010'
  stroke-width: 8
  logo: brand/logo.png
  logo-position: top-right
  placement: bottom
```

### Commit the thumbnails back to the repo

```yaml
      - uses: dmitchstevens304-create/auto-thumbnail@v1
        with:
          video: 'videos/**/*.mp4'

      - name: Commit
        run: |
          git config user.name  'github-actions[bot]'
          git config user.email 'github-actions[bot]@users.noreply.github.com'
          git add thumbnails/
          git diff --staged --quiet || git commit -m 'Add generated thumbnails'
          git push
```

The job needs `permissions: contents: write` for this.

### A clean frame grab, no text

Leave `title` and `subtitle` out and set `scrim: none`.

---

## Use it outside Actions

The same engine is a plain Node library and a CLI, so you can call it from a
web app or a server.

### Library

```ts
import { createThumbnails } from 'auto-thumbnail';

const result = await createThumbnails({
  video: '/uploads/clip.mp4',
  outDir: '/tmp/thumbs',
  title: 'How I Edit 10x Faster',
  subtitle: 'free tools only',
  font: 'anton',
  variants: 3,
});

console.log(result.files);   // paths, best first
console.log(result.picked);  // timestamps chosen
console.log(result.candidates); // every frame scored, for your own ranking
```

### CLI

```bash
npx auto-thumbnail --video clip.mp4 --title "Watch This" --variants 3 --out ./thumbs
auto-thumbnail --help
```

Both need `ffmpeg` and `ffprobe` on the host.

---

## How the frame gets chosen

For each sampled frame, scaled down to 160×90:

- **Sharpness** — variance of the Laplacian. Blurred frames and flat title cards score near zero.
- **Contrast** — standard deviation of luma. Catches washed-out and fading frames.
- **Brightness** — mean luma, scored against a mid-tone ideal. Black frames and blowouts are rejected.
- **Colourfulness** — the Hasler–Süsstrunk metric, favouring frames with some life in them.

Scores are normalised across all candidates from that video and combined, so the
comparison is always relative to the footage you actually have. Frames with
almost no tonal variation are forced to the bottom whatever else they score.

Raising `sample-count` searches harder at the cost of a little time.

---

## Requirements

This action needs `ffmpeg` and `ffprobe`. They are **not** preinstalled on
GitHub-hosted runners, which catches most people out.

**On Linux runners** you do not need to do anything — if ffmpeg is missing the
action installs it with `apt` before it starts work. Set `install-ffmpeg: never`
to turn that off.

**On Windows and macOS runners**, or if you would rather install it yourself,
add a step before this one:

```yaml
      # Linux
      - run: sudo apt-get update && sudo apt-get install -y ffmpeg
      # macOS
      - run: brew install ffmpeg
      # Windows
      - run: choco install ffmpeg -y
```

**On a self-hosted runner** with ffmpeg somewhere unusual, point `ffmpeg-path`
and `ffprobe-path` at your own build.

No native Node modules, so there is nothing to compile.

---

## Development

```bash
npm install
npm run build      # compile TypeScript to lib/
npm test           # unit and integration tests
npm run package    # build and bundle to dist/
```

`dist/index.js` is committed because GitHub Actions runs it directly. Rebuild it
with `npm run package` and commit the result whenever you change anything in `src/`.

---

## Licence

MIT — see [LICENSE](LICENSE).

Bundled fonts are licensed under the SIL Open Font Licence 1.1. Each font's
licence sits beside it in [`assets/fonts/`](assets/fonts/).
