import { FrameCandidate, VideoInfo } from './types';
/**
 * Work out which timestamps to sample.
 * The head and tail of a video are usually intros, end cards or black, so by
 * default we ignore a slice of each and spread the samples over the middle.
 */
export declare function sampleTimes(info: VideoInfo, count: number, skipStart: number, skipEnd: number): number[];
/**
 * Sample frames across the video and score each one.
 * Timestamps that fail to decode are dropped rather than aborting the run.
 */
export declare function findCandidates(ffmpegPath: string, video: string, info: VideoInfo, opts: {
    sampleCount: number;
    skipStart: number;
    skipEnd: number;
    concurrency?: number;
}): Promise<FrameCandidate[]>;
