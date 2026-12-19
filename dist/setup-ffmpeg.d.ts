/**
 * ffmpeg is NOT preinstalled on GitHub-hosted runners, so an action that
 * shells out to it has to deal with that itself rather than assume it is
 * there. On Linux we install it from apt, which takes roughly half a minute.
 * Elsewhere we stop with an error naming the exact step to add, because
 * installing via brew or choco is slow enough that doing it silently would be
 * a nasty surprise.
 */
export type InstallMode = 'auto' | 'never';
/**
 * Make sure ffmpeg and ffprobe can be run, installing them if that is both
 * possible and permitted. Throws with actionable instructions otherwise.
 */
export declare function ensureFfmpeg(ffmpegPath: string, ffprobePath: string, mode: InstallMode): Promise<void>;
