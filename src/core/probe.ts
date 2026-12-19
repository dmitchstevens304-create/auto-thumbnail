import { runOrThrow } from './ffmpeg';
import { VideoInfo } from './types';

/** Read duration and dimensions from a video file using ffprobe. */
export async function probeVideo(ffprobePath: string, file: string): Promise<VideoInfo> {
  const res = await runOrThrow(
    ffprobePath,
    [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height,duration:format=duration',
      '-of', 'json',
      file,
    ],
    `Probing "${file}"`
  );

  let parsed: {
    streams?: Array<{ width?: number; height?: number; duration?: string }>;
    format?: { duration?: string };
  };
  try {
    parsed = JSON.parse(res.stdout.toString());
  } catch {
    throw new Error(`Could not read video information from "${file}".`);
  }

  const stream = parsed.streams?.[0];
  if (!stream || !stream.width || !stream.height) {
    throw new Error(`"${file}" does not appear to contain a video stream.`);
  }

  // Container duration is the more reliable of the two; stream duration is a fallback.
  const duration = Number(parsed.format?.duration ?? stream.duration ?? 0);
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error(`Could not determine the duration of "${file}".`);
  }

  return { duration, width: stream.width, height: stream.height };
}
