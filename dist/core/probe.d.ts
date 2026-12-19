import { VideoInfo } from './types';
/** Read duration and dimensions from a video file using ffprobe. */
export declare function probeVideo(ffprobePath: string, file: string): Promise<VideoInfo>;
