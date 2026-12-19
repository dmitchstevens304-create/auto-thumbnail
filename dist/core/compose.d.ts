import { FontMetrics } from './ttf';
import { Placement, Scrim } from './types';
/**
 * Validate a colour and return it in a form safe to place in a filtergraph.
 * Accepts "#RRGGBB", "#RRGGBBAA", bare hex, a known name, and a trailing
 * "@0.5" opacity suffix.
 */
export declare function safeColor(input: string, what: string): string;
export interface ComposeOptions {
    ffmpegPath: string;
    video: string;
    time: number;
    outFile: string;
    width: number;
    height: number;
    format: 'jpg' | 'png';
    quality: number;
    title?: string;
    subtitle?: string;
    titleFontFile: string;
    titleMetrics: FontMetrics;
    subtitleFontFile: string;
    subtitleMetrics: FontMetrics;
    titleColor: string;
    subtitleColor: string;
    strokeColor: string;
    strokeWidth: number;
    fontSize?: number;
    placement: Placement;
    scrim: Scrim;
    scrimOpacity: number;
    logo?: string;
    logoPosition: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
    logoScale: number;
}
/** Compose one thumbnail and write it to disk. */
export declare function compose(opts: ComposeOptions): Promise<void>;
