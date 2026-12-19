# Using this engine inside Channel4Creators

The Action and the app share the same code. `createThumbnails()` is a plain Node
function — nothing about it is GitHub-specific, and it has no native
dependencies, so it drops straight into the Channel4Creators server.

## 1. Install ffmpeg on the VPS

The engine shells out to `ffmpeg` and `ffprobe`. On Ubuntu:

```bash
sudo apt update
sudo apt install -y ffmpeg
```

Confirm it worked:

```bash
ffmpeg -version
```

## 2. Add the engine to the project

From the Channel4Creators project folder:

```bash
npm install github:dmitchstevens304-create/auto-thumbnail
```

Or, if you would rather vendor it, copy `src/core/` and `assets/fonts/` in and
import from there.

## 3. Generate thumbnails after a render

When a user finishes a video, offer them a set of thumbnails to pick from
rather than one.

```ts
import { createThumbnails } from 'auto-thumbnail';
import path from 'path';

export async function makeThumbnailOptions(opts: {
  videoPath: string;
  projectId: string;
  title: string;
  subtitle?: string;
  font?: string;
}) {
  const outDir = path.join('/var/www/c4c/media/thumbnails', opts.projectId);

  const result = await createThumbnails({
    video: opts.videoPath,
    outDir,
    basename: 'thumb',
    title: opts.title,
    subtitle: opts.subtitle,
    font: opts.font ?? 'anton',
    variants: 4,        // give the creator real choice
    minGap: 5,
    sampleCount: 24,    // search harder; this runs once per project
    width: 1280,
    height: 720,
    format: 'jpg',
    quality: 2,
  });

  return result.files.map((file, i) => ({
    url: `/media/thumbnails/${opts.projectId}/${path.basename(file)}`,
    timestamp: result.picked[i],
  }));
}
```

`result.candidates` holds every frame that was scored, with its timestamp and
score. If you want a "more options" button, keep that array and re-render at
other timestamps without re-scoring.

## 4. Let users restyle without re-scoring

Scoring is the slow part. Once you know the timestamp a user liked, re-rendering
with different text or colours is a single fast ffmpeg call:

```ts
import { createThumbnails } from 'auto-thumbnail';

// Re-render only the frame they already chose.
await createThumbnails({
  video: videoPath,
  outDir,
  basename: 'thumb-restyled',
  title: newTitle,
  font: newFont,
  titleColor: newColor,
  placement: newPlacement,
  variants: 1,
  // Pin the search window tightly around the chosen moment.
  skipStart: chosenTime / durationSeconds,
  skipEnd: 1 - (chosenTime + 0.1) / durationSeconds,
  sampleCount: 1,
});
```

## 5. Font choices in the UI

Build the font picker from the bundled list rather than hard-coding it, so it
stays in step with the engine:

```ts
import { BUNDLED_FONTS } from 'auto-thumbnail';

// [{ key: 'anton', label: 'Anton', note: 'Heavy condensed...' }, ...]
const fontOptions = BUNDLED_FONTS.map(f => ({
  value: f.key,
  label: f.label,
  hint: f.note,
}));
```

To offer Channel4Creators-branded fonts on top, put the `.ttf` files somewhere
on the server and pass the path as `font` — the engine measures any font file
you give it, so auto-sizing works the same.

## 6. Things worth knowing

- **Run it off the request thread.** A 10-minute video with `sampleCount: 24`
  takes a few seconds. Queue it and notify when done.
- **Validate the title length in the UI.** Very long headlines shrink to fit and
  stop reading well as thumbnails. Around 45 characters is a sensible cap.
- **Colours are validated.** Anything that is not a hex value or a known colour
  name is rejected, so a user-supplied colour field cannot reach ffmpeg
  unchecked.
- **Titles are passed through a file, not the command line.** Quotes, percent
  signs, emoji and newlines in a user's headline are drawn literally and cannot
  break the render.
- **Disk cleanup.** Each call writes `variants` files into `outDir`. Clear old
  project folders on a schedule.

## 7. Tie-in with the tool's own marketing

The same repo doubles as a free Marketplace listing. Creators who find
**Auto Thumbnail Creator** on the Marketplace see the README, and the README is a
reasonable place to mention that Channel4Creators does this with a UI on top —
no workflow file needed.
