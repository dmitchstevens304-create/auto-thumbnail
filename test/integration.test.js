const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { createThumbnails } = require('../lib/core/index.js');

function haveFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

// Skipping when ffmpeg is absent is fine locally, but on CI a silent skip
// would let a broken renderer look green. Fail loudly there instead.
const ffmpegPresent = haveFfmpeg();
if (!ffmpegPresent && process.env.CI) {
  throw new Error(
    'ffmpeg/ffprobe are missing on CI. The integration tests must actually run here - ' +
      'install ffmpeg in the workflow before running the tests.'
  );
}
const skip = ffmpegPresent ? false : 'ffmpeg/ffprobe not available';
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'at-test-'));
const video = path.join(work, 'clip.mp4');

/**
 * Build a clip with deliberately poor sections (black, blurred, blown out)
 * either side of a sharp one, so frame selection has something to get right.
 */
function buildFixture() {
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'lavfi', '-t', '3', '-i', 'color=c=black:s=640x360:r=12',
    '-f', 'lavfi', '-t', '4', '-i', 'testsrc2=s=640x360:r=12',
    '-f', 'lavfi', '-t', '5', '-i', 'mandelbrot=s=640x360:r=12',
    '-f', 'lavfi', '-t', '3', '-i', 'color=c=white:s=640x360:r=12',
    '-filter_complex',
    '[1:v]boxblur=16:2[blur];[0:v][blur][2:v][3:v]concat=n=4:v=1:a=0[o]',
    '-map', '[o]', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-g', '12',
    video,
  ]);
}

test('generates a thumbnail and avoids the bad sections', { skip }, async () => {
  buildFixture();
  const out = path.join(work, 'out');
  const res = await createThumbnails({
    video, outDir: out, title: 'Integration Test', subtitle: 'it renders',
    variants: 2, font: 'anton',
  });

  assert.strictEqual(res.files.length, 2);
  for (const f of res.files) {
    assert.ok(fs.existsSync(f), `${f} was not written`);
    assert.ok(fs.statSync(f).size > 5000, `${f} looks empty`);
  }
  // The sharp section runs from 7s to 12s; picks should land in or near it,
  // never in the black opening or the white tail.
  for (const t of res.picked) {
    assert.ok(t > 3 && t < 12, `picked ${t}s, which is in a deliberately bad section`);
  }
});

test('output is exactly the requested size', { skip }, async () => {
  const out = path.join(work, 'sized');
  const res = await createThumbnails({ video, outDir: out, title: 'Sized', width: 800, height: 450, format: 'png' });
  const probe = execFileSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height', '-of', 'csv=p=0', res.files[0],
  ]).toString().trim();
  assert.strictEqual(probe, '800,450');
});

test('a title full of filtergraph metacharacters renders without breaking', { skip }, async () => {
  const out = path.join(work, 'specials');
  const res = await createThumbnails({
    video, outDir: out,
    title: "100% Free: it's \"here\" \\ [x] {y} ; : , '",
    basename: 'specials',
  });
  assert.ok(fs.existsSync(res.files[0]));
  assert.ok(fs.statSync(res.files[0]).size > 5000);
});

test('rejects a missing video with a clear message', async () => {
  await assert.rejects(
    () => createThumbnails({ video: path.join(work, 'nope.mp4'), outDir: work }),
    /Video file not found/
  );
});

test('rejects an invalid colour rather than passing it to ffmpeg', { skip }, async () => {
  await assert.rejects(
    () => createThumbnails({ video, outDir: work, title: 'x', titleColor: 'red:drawbox=w=99' }),
    /not a valid colour/
  );
});

test.after(() => fs.rmSync(work, { recursive: true, force: true }));
