import { ThumbnailOptions, ThumbnailResult } from './types';
export * from './types';
export { BUNDLED_FONTS, DEFAULT_FONT, resolveFont } from './fonts';
export { measureFrame, scoreFrames, brightnessFitness } from './score';
export { readFontMetrics, measureText } from './ttf';
export { fitText, wrapText } from './text';
export { safeColor } from './compose';
/**
 * Generate one or more thumbnails from a video.
 *
 * Samples frames across the video, scores each for sharpness, contrast,
 * brightness and colour, then renders the best one (or the best few) at the
 * requested size with the headline drawn over it.
 */
export declare function createThumbnails(options: ThumbnailOptions): Promise<ThumbnailResult>;
