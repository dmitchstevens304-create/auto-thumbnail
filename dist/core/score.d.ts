import { FrameCandidate } from './types';
/**
 * Frame quality scoring.
 *
 * A good thumbnail frame is in focus, has a decent tonal range, isn't a black
 * frame or a fade, and has some colour in it. We measure each of those on a
 * small greyscale/RGB sample of the frame and combine them. The individual
 * measures are on wildly different scales, so they're normalised across all
 * the candidates from one video before being weighted together: we only care
 * which frame is best relative to the others, not about absolute values.
 */
export interface RawMetrics {
    sharpness: number;
    brightness: number;
    contrast: number;
    colorfulness: number;
}
/**
 * Measure one frame supplied as packed RGB24 pixels.
 */
export declare function measureFrame(rgb: Buffer, width: number, height: number): RawMetrics;
/**
 * How well a frame's overall brightness suits a thumbnail.
 * Peaks around mid-bright and falls away towards crushed blacks and blowouts.
 */
export declare function brightnessFitness(mean: number): number;
/**
 * Turn raw per-frame measurements into comparable scores.
 * Frames that are essentially blank are forced to the bottom regardless of
 * how they rank on the other measures.
 */
export declare function scoreFrames(times: number[], metrics: RawMetrics[]): FrameCandidate[];
/**
 * Choose `count` frames, best first, keeping them at least `minGap` seconds
 * apart so a set of variants doesn't show the same moment repeatedly.
 *
 * Quality outranks spacing. On a short clip the gap can be wide enough that
 * the only frame far enough from the winner is a black one — putting that in
 * front of a viewer is worse than two thumbnails from nearby moments, so the
 * gap is relaxed before a poor frame is considered.
 */
export declare function pickSpaced(candidates: FrameCandidate[], count: number, minGap: number): FrameCandidate[];
