import * as fs from 'fs';
import * as path from 'path';
import * as core from '@actions/core';
import * as glob from '@actions/glob';
import { createThumbnails } from './core';
import { Placement, Scrim, ThumbnailResult } from './core/types';
import { ensureFfmpeg, InstallMode } from './setup-ffmpeg';

/** Read an input, returning undefined when it was left blank. */
function str(name: string): string | undefined {
  const v = core.getInput(name);
  return v === '' ? undefined : v;
}

function num(name: string): number | undefined {
  const v = core.getInput(name);
  if (v === '') return undefined;
  const n = Number(v);
  if (!Number.isFinite(n)) {
    throw new Error(`Input "${name}" must be a number, got "${v}".`);
  }
  return n;
}

function bool(name: string): boolean | undefined {
  const v = core.getInput(name);
  if (v === '') return undefined;
  return v.toLowerCase() === 'true';
}

function oneOf<T extends string>(name: string, allowed: readonly T[]): T | undefined {
  const v = core.getInput(name);
  if (v === '') return undefined;
  if (!allowed.includes(v as T)) {
    throw new Error(`Input "${name}" must be one of: ${allowed.join(', ')}. Got "${v}".`);
  }
  return v as T;
}

const PLACEMENTS = ['bottom', 'top', 'center', 'left', 'right'] as const;
const SCRIMS = ['none', 'gradient', 'box', 'darken'] as const;
const POSITIONS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;

/** Expand the `video` input into a concrete list of files. */
async function resolveVideos(pattern: string): Promise<string[]> {
  // A plain path that exists is used as-is, so filenames containing glob
  // characters still work.
  if (fs.existsSync(pattern) && fs.statSync(pattern).isFile()) {
    return [path.resolve(pattern)];
  }

  const globber = await glob.create(pattern, { followSymbolicLinks: false });
  const found = await globber.glob();
  const files = found.filter((f) => {
    try {
      return fs.statSync(f).isFile();
    } catch {
      return false;
    }
  });

  if (files.length === 0) {
    throw new Error(
      `No video files matched "${pattern}". Check the path is relative to the repository root ` +
        'and that the file has been checked out or downloaded before this step runs.'
    );
  }
  return files.sort();
}

async function main(): Promise<void> {
  const pattern = core.getInput('video', { required: true });
  const outDir = path.resolve(core.getInput('output-dir') || 'thumbnails');
  const failOnError = (bool('fail-on-error') ?? true);

  // ffmpeg is not preinstalled on GitHub-hosted runners, so make sure it is
  // usable before doing any work.
  await ensureFfmpeg(
    core.getInput('ffmpeg-path') || 'ffmpeg',
    core.getInput('ffprobe-path') || 'ffprobe',
    (oneOf<InstallMode>('install-ffmpeg', ['auto', 'never'] as const) ?? 'auto')
  );

  const videos = await resolveVideos(pattern);
  core.info(`Found ${videos.length} video file${videos.length === 1 ? '' : 's'}.`);

  const allFiles: string[] = [];
  const report: Array<{ video: string; thumbnails: string[]; times: number[] }> = [];
  const failures: string[] = [];

  for (const video of videos) {
    core.startGroup(`Thumbnailing ${path.relative(process.cwd(), video)}`);
    try {
      const result: ThumbnailResult = await createThumbnails({
        video,
        outDir,
        basename: videos.length === 1 ? str('basename') : undefined,
        title: str('title'),
        subtitle: str('subtitle'),
        width: num('width'),
        height: num('height'),
        format: oneOf('format', ['jpg', 'png'] as const),
        quality: num('quality'),
        variants: num('variants'),
        font: str('font'),
        subtitleFont: str('subtitle-font'),
        titleColor: str('title-color'),
        subtitleColor: str('subtitle-color'),
        strokeColor: str('stroke-color'),
        strokeWidth: num('stroke-width'),
        fontSize: num('font-size'),
        uppercase: bool('uppercase'),
        placement: oneOf<Placement>('placement', PLACEMENTS),
        scrim: oneOf<Scrim>('scrim', SCRIMS),
        scrimOpacity: num('scrim-opacity'),
        logo: str('logo'),
        logoPosition: oneOf('logo-position', POSITIONS),
        logoScale: num('logo-scale'),
        sampleCount: num('sample-count'),
        skipStart: num('skip-start'),
        skipEnd: num('skip-end'),
        minGap: num('min-gap'),
        noScore: bool('no-score'),
        ffmpegPath: str('ffmpeg-path'),
        ffprobePath: str('ffprobe-path'),
        logger: (m) => core.info(m),
      });

      allFiles.push(...result.files);
      report.push({ video, thumbnails: result.files, times: result.picked });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      failures.push(`${video}: ${message}`);
      core.error(`Failed on ${video}: ${message}`);
    } finally {
      core.endGroup();
    }
  }

  core.setOutput('thumbnails', allFiles.join('\n'));
  core.setOutput('thumbnail', allFiles[0] ?? '');
  core.setOutput('count', String(allFiles.length));
  core.setOutput('json', JSON.stringify(report));

  // The job summary is a nicety. If the runner has not provided a summary
  // file, or it cannot be written, that must not fail a run whose thumbnails
  // were generated successfully.
  try {
    await core.summary
      .addHeading('Auto Thumbnail', 3)
      .addRaw(
        `Generated **${allFiles.length}** thumbnail${allFiles.length === 1 ? '' : 's'} ` +
          `from **${videos.length}** video${videos.length === 1 ? '' : 's'}.`
      )
      .addList(allFiles.map((f) => path.relative(process.cwd(), f)))
      .write();
  } catch {
    core.debug('Could not write the job summary; continuing.');
  }

  if (failures.length) {
    const summary = `${failures.length} video(s) failed:\n${failures.join('\n')}`;
    if (failOnError) core.setFailed(summary);
    else core.warning(summary);
  }
}

main().catch((err) => {
  core.setFailed(err instanceof Error ? err.message : String(err));
});
