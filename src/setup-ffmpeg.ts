import * as os from 'os';
import * as core from '@actions/core';
import { run } from './core/ffmpeg';

/**
 * ffmpeg is NOT preinstalled on GitHub-hosted runners, so an action that
 * shells out to it has to deal with that itself rather than assume it is
 * there. On Linux we install it from apt, which takes roughly half a minute.
 * Elsewhere we stop with an error naming the exact step to add, because
 * installing via brew or choco is slow enough that doing it silently would be
 * a nasty surprise.
 */

export type InstallMode = 'auto' | 'never';

async function isPresent(ffmpegPath: string, ffprobePath: string): Promise<boolean> {
  try {
    const a = await run(ffmpegPath, ['-version']);
    const b = await run(ffprobePath, ['-version']);
    return a.code === 0 && b.code === 0;
  } catch {
    return false;
  }
}

const MANUAL_STEP = [
  'Add this step to your workflow before this one:',
  '',
  '  - name: Install ffmpeg',
  '    run: sudo apt-get update && sudo apt-get install -y ffmpeg',
  '',
  'On macOS runners use "brew install ffmpeg", and on Windows runners',
  '"choco install ffmpeg -y".',
].join('\n');

/**
 * Make sure ffmpeg and ffprobe can be run, installing them if that is both
 * possible and permitted. Throws with actionable instructions otherwise.
 */
export async function ensureFfmpeg(
  ffmpegPath: string,
  ffprobePath: string,
  mode: InstallMode
): Promise<void> {
  if (await isPresent(ffmpegPath, ffprobePath)) return;

  const custom = ffmpegPath !== 'ffmpeg' || ffprobePath !== 'ffprobe';
  if (custom) {
    throw new Error(
      `Could not run "${ffmpegPath}" and "${ffprobePath}". ` +
        'Check the ffmpeg-path and ffprobe-path inputs point at real binaries.'
    );
  }

  if (mode === 'never') {
    throw new Error(`ffmpeg is not installed on this runner.\n\n${MANUAL_STEP}`);
  }

  if (os.platform() !== 'linux') {
    throw new Error(
      `ffmpeg is not installed on this ${os.platform()} runner, and this action only ` +
        `installs it automatically on Linux.\n\n${MANUAL_STEP}`
    );
  }

  core.info('ffmpeg not found on this runner. Installing it with apt...');
  const update = await run('sudo', ['apt-get', 'update', '-qq']);
  if (update.code !== 0) {
    core.warning('apt-get update did not succeed; trying the install anyway.');
  }
  const install = await run('sudo', [
    'apt-get', 'install', '-y', '-qq', '--no-install-recommends', 'ffmpeg',
  ]);
  if (install.code !== 0) {
    throw new Error(
      'Installing ffmpeg automatically failed.\n' +
        `${install.stderr.trim().split('\n').slice(-4).join('\n')}\n\n${MANUAL_STEP}`
    );
  }

  if (!(await isPresent(ffmpegPath, ffprobePath))) {
    throw new Error(`ffmpeg still could not be run after installing it.\n\n${MANUAL_STEP}`);
  }
  core.info('ffmpeg installed.');
}
