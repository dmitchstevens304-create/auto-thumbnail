/** Where the headline block sits on the thumbnail. */
export type Placement = 'bottom' | 'top' | 'center' | 'left' | 'right';
/** Treatment drawn behind the text so it stays readable over any frame. */
export type Scrim = 'none' | 'gradient' | 'box' | 'darken';
export interface ThumbnailOptions {
    /** Path to the source video file. */
    video: string;
    /** Directory the generated thumbnails are written to. */
    outDir: string;
    /** Base filename (without extension). Defaults to the video's own name. */
    basename?: string;
    /** Headline text. Omit for a clean frame grab with no overlay. */
    title?: string;
    /** Smaller supporting line drawn under the headline. */
    subtitle?: string;
    /** Output size. Defaults to 1280x720, YouTube's recommended thumbnail size. */
    width?: number;
    height?: number;
    /** Output format. */
    format?: 'jpg' | 'png';
    /** JPEG quality, 2 (best) to 31 (worst). Ignored for PNG. */
    quality?: number;
    /** How many different thumbnails to produce from the video. */
    variants?: number;
    /** Bundled font name (anton, bebas, oswald, archivo, poppins, montserrat) or a path to a .ttf/.otf file. */
    font?: string;
    /** Font used for the subtitle. Defaults to the same font as the title. */
    subtitleFont?: string;
    /** Headline colour, e.g. "#FFFFFF" or "yellow". */
    titleColor?: string;
    /** Subtitle colour. */
    subtitleColor?: string;
    /** Outline colour drawn around glyphs. Set strokeWidth to 0 to disable. */
    strokeColor?: string;
    strokeWidth?: number;
    /** Force a headline size in px. Omitted means fit automatically. */
    fontSize?: number;
    /** Upper-case the headline. Many thumbnail faces are designed for caps. */
    uppercase?: boolean;
    placement?: Placement;
    scrim?: Scrim;
    /** Opacity of the scrim, 0 to 1. */
    scrimOpacity?: number;
    /** Optional logo/watermark image composited onto the thumbnail. */
    logo?: string;
    /** Logo corner. */
    logoPosition?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
    /** Logo width as a fraction of thumbnail width, 0 to 1. */
    logoScale?: number;
    /** How many frames to sample and score when hunting for the best one. */
    sampleCount?: number;
    /** Fraction of the video skipped at the start, avoiding intros and black frames. */
    skipStart?: number;
    /** Fraction skipped at the end, avoiding end cards. */
    skipEnd?: number;
    /** Minimum seconds between the frames chosen for different variants. */
    minGap?: number;
    /** Pick frames at fixed intervals instead of scoring them. Faster, less good. */
    noScore?: boolean;
    /** Path to the ffmpeg binary. */
    ffmpegPath?: string;
    /** Path to the ffprobe binary. */
    ffprobePath?: string;
    /** Receives progress messages. */
    logger?: (message: string) => void;
}
export interface VideoInfo {
    duration: number;
    width: number;
    height: number;
}
/** A sampled frame and how it scored. */
export interface FrameCandidate {
    /** Timestamp in the source video, in seconds. */
    time: number;
    /** Combined score, higher is better. */
    score: number;
    /** Edge energy. Low means blurry or a flat title card. */
    sharpness: number;
    /** Mean luma, 0-255. */
    brightness: number;
    /** Spread of luma. Low means a flat, washed-out frame. */
    contrast: number;
    /** Colour variety, using the Hasler-Susstrunk metric. */
    colorfulness: number;
}
export interface ThumbnailResult {
    /** Absolute paths of the generated thumbnails, best first. */
    files: string[];
    /** Every frame that was sampled and scored. */
    candidates: FrameCandidate[];
    /** The timestamps actually used, aligned with `files`. */
    picked: number[];
    video: VideoInfo;
}
