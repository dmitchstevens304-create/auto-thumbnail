import * as fs from 'fs';
import * as path from 'path';
import { compose, safeColor } from './compose';
import { findCandidates, sampleTimes } from './frames';
import { DEFAULT_FONT, resolveFont } from './fonts';
import { probeVideo } from './probe';
import { pickSpaced, scoreFrames } from './score';
import { FrameCandidate, ThumbnailOptions, ThumbnailResult } from './types';
import { readFontMetrics } from './ttf';

export * from './types';
export { BUNDLED_FONTS, DEFAULT_FONT, resolveFont } from './fonts';
export { measureFrame, scoreFrames, brightnessFitness } from './score';
export { readFontMetrics, measureText } from './ttf';
export { fitText, wrapText } from './text';
export { safeColor } from './compose';

const DEFAULTS = {
  width: 1280,
  height: 720,
  format: 'jpg' as const,
  quality: 2,
  variants: 1,
  titleColor: '#FFFFFF',
  subtitleColor: '#F2C200',
  strokeColor: '#000000',
  strokeWidth: 6,
  placement: 'bottom' as const,
  scrim: 'gradient' as const,
  scrimOpacity: 0.72,
  sampleCount: 14,
  skipStart: 0.08,
  skipEnd: 0.08,
  minGap: 3,
  logoPosition: 'top-right' as const,
  logoScale: 0.16,
  ffmpegPath: 'ffmpeg',
  ffprobePath: 'ffprobe',
};

function slugify(name: string): string {
  return (
    name
      .normalize('NFKD')
      .replace(/[^\w\s.-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[-.]+|[-.]+$/g, '')
      .slice(0, 80) || 'thumbnail'
  );
}

/**
 * Generate one or more thumbnails from a video.
 *
 * Samples frames across the video, scores each for sharpness, contrast,
 * brightness and colour, then renders the best one (or the best few) at the
 * requested size with the headline drawn over it.
 */
export async function createThumbnails(options: ThumbnailOptions): Promise<ThumbnailResult> {
  // stripUndefined keeps explicit `undefined` from clobbering a default.
  const o = { ...DEFAULTS, ...stripUndefined(options) } as typeof DEFAULTS & ThumbnailOptions;
  const log = options.logger ?? (() => {});

  if (!fs.existsSync(o.video)) {
    throw new Error(`Video file not found: ${o.video}`);
  }
  if (o.width < 16 || o.height < 16 || o.width > 8000 || o.height > 8000) {
    throw new Error(`Output size ${o.width}x${o.height} is out of range.`);
  }
  const variants = Math.max(1, Math.min(10, Math.round(o.variants)));

  fs.mkdirSync(o.outDir, { recursive: true });

  const info = await probeVideo(o.ffprobePath, o.video);
  log(`${path.basename(o.video)}: ${info.width}x${info.height}, ${info.duration.toFixed(1)}s`);

  // Score frames unless the caller asked for plain fixed-interval grabs.
  let candidates: FrameCandidate[];
  if (o.noScore) {
    const times = sampleTimes(info, variants, o.skipStart, o.skipEnd);
    candidates = scoreFrames(
      times,
      times.map(() => ({ sharpness: 0, brightness: 128, contrast: 50, colorfulness: 50 }))
    );
  } else {
    const sampleCount = Math.max(variants, Math.min(60, Math.round(o.sampleCount)));
    log(`Scoring ${sampleCount} candidate frames...`);
    candidates = await findCandidates(o.ffmpegPath, o.video, info, {
      sampleCount,
      skipStart: o.skipStart,
      skipEnd: o.skipEnd,
    });
  }

  const picked = pickSpaced(candidates, variants, o.minGap);

  // Fonts and colours are resolved once and reused for every variant.
  const titleFontFile = resolveFont(o.font ?? DEFAULT_FONT);
  const subtitleFontFile = resolveFont(o.subtitleFont ?? o.font ?? DEFAULT_FONT);
  const titleMetrics = readFontMetrics(fs.readFileSync(titleFontFile));
  const subtitleMetrics =
    subtitleFontFile === titleFontFile
      ? titleMetrics
      : readFontMetrics(fs.readFileSync(subtitleFontFile));

  const title = o.uppercase && o.title ? o.title.toUpperCase() : o.title;

  if (o.logo && !fs.existsSync(o.logo)) {
    throw new Error(`Logo file not found: ${o.logo}`);
  }

  const base = slugify(o.basename ?? path.basename(o.video, path.extname(o.video)));
  const files: string[] = [];

  for (let i = 0; i < picked.length; i++) {
    const suffix = picked.length > 1 ? `-${i + 1}` : '';
    const outFile = path.resolve(o.outDir, `${base}${suffix}.${o.format}`);

    await compose({
      ffmpegPath: o.ffmpegPath,
      video: o.video,
      time: picked[i].time,
      outFile,
      width: Math.round(o.width),
      height: Math.round(o.height),
      format: o.format,
      quality: Math.max(1, Math.min(31, Math.round(o.quality))),
      title,
      subtitle: o.subtitle,
      titleFontFile,
      titleMetrics,
      subtitleFontFile,
      subtitleMetrics,
      titleColor: safeColor(o.titleColor, 'title-color'),
      subtitleColor: safeColor(o.subtitleColor, 'subtitle-color'),
      strokeColor: safeColor(o.strokeColor, 'stroke-color'),
      strokeWidth: Math.max(0, Math.min(40, Math.round(o.strokeWidth))),
      fontSize: o.fontSize,
      placement: o.placement,
      scrim: o.scrim,
      scrimOpacity: Math.max(0, Math.min(1, o.scrimOpacity)),
      logo: o.logo,
      logoPosition: o.logoPosition,
      logoScale: Math.max(0.02, Math.min(0.6, o.logoScale)),
    });

    log(`Wrote ${outFile} (frame at ${picked[i].time.toFixed(1)}s)`);
    files.push(outFile);
  }

  return { files, candidates, picked: picked.map((p) => p.time), video: info };
}

/** Remove undefined values so they don't clobber defaults when spread. */
function stripUndefined<T extends object>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as Partial<T>;
}
