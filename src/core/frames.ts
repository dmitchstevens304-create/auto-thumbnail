import { run } from './ffmpeg';
import { measureFrame, RawMetrics, scoreFrames } from './score';
import { FrameCandidate, VideoInfo } from './types';

/** Width/height the sampled frames are scaled to before scoring. */
const SAMPLE_W = 160;
const SAMPLE_H = 90;

/**
 * Work out which timestamps to sample.
 * The head and tail of a video are usually intros, end cards or black, so by
 * default we ignore a slice of each and spread the samples over the middle.
 */
export function sampleTimes(
  info: VideoInfo,
  count: number,
  skipStart: number,
  skipEnd: number
): number[] {
  const start = info.duration * clamp01(skipStart);
  const end = info.duration * (1 - clamp01(skipEnd));

  // Very short clips don't have room to skip anything.
  const lo = end - start < 0.5 ? 0 : start;
  const hi = end - start < 0.5 ? info.duration : end;
  const span = Math.max(0, hi - lo);

  if (count <= 1 || span <= 0) return [lo + span / 2];

  const times: number[] = [];
  for (let i = 0; i < count; i++) {
    // Offset by half a step so we never land exactly on the first or last frame.
    times.push(lo + (span * (i + 0.5)) / count);
  }
  return times;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.min(1, Math.max(0, v));
}

/** Pull a single frame as raw RGB pixels, scaled down for scoring. */
async function grabSample(
  ffmpegPath: string,
  video: string,
  time: number
): Promise<Buffer | null> {
  const res = await run(ffmpegPath, [
    '-v', 'error',
    '-ss', time.toFixed(3),
    '-i', video,
    '-frames:v', '1',
    '-vf', `scale=${SAMPLE_W}:${SAMPLE_H}`,
    '-pix_fmt', 'rgb24',
    '-f', 'rawvideo',
    '-',
  ]);

  if (res.code !== 0 || res.stdout.length < SAMPLE_W * SAMPLE_H * 3) return null;
  return res.stdout;
}

/** Run async jobs with a cap on how many are in flight at once. */
async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;

  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await fn(items[i], i);
    }
  });

  await Promise.all(workers);
  return results;
}

/**
 * Sample frames across the video and score each one.
 * Timestamps that fail to decode are dropped rather than aborting the run.
 */
export async function findCandidates(
  ffmpegPath: string,
  video: string,
  info: VideoInfo,
  opts: { sampleCount: number; skipStart: number; skipEnd: number; concurrency?: number }
): Promise<FrameCandidate[]> {
  const times = sampleTimes(info, opts.sampleCount, opts.skipStart, opts.skipEnd);

  const samples = await mapLimit(times, opts.concurrency ?? 3, (t) =>
    grabSample(ffmpegPath, video, t)
  );

  const okTimes: number[] = [];
  const metrics: RawMetrics[] = [];
  samples.forEach((buf, i) => {
    if (!buf) return;
    okTimes.push(times[i]);
    metrics.push(measureFrame(buf, SAMPLE_W, SAMPLE_H));
  });

  if (okTimes.length === 0) {
    throw new Error(
      `Could not decode any frames from "${video}". The file may be corrupt or in an unsupported format.`
    );
  }

  return scoreFrames(okTimes, metrics);
}
