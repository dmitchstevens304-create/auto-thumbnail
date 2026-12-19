import { FontMetrics } from './ttf';
export interface TextLayout {
    lines: string[];
    fontSize: number;
    /** Width of the widest line, in px. */
    width: number;
    /** Total height of the block, in px. */
    height: number;
    lineSpacing: number;
}
export interface FitOptions {
    maxWidth: number;
    maxHeight: number;
    maxFontSize: number;
    minFontSize: number;
    maxLines: number;
    /** Gap between lines as a fraction of font size. */
    lineSpacingRatio?: number;
}
/**
 * Greedy word wrap at a given font size.
 * Honours explicit newlines in the source text as hard breaks. A single word
 * too long for the line is left to overflow rather than being chopped up,
 * since the caller reacts by trying a smaller size.
 */
export declare function wrapText(text: string, metrics: FontMetrics, fontSize: number, maxWidth: number): string[];
/**
 * Find the largest font size at which the text fits the given box.
 *
 * Walks down from the maximum size; at each size the text is re-wrapped,
 * because a smaller size can mean fewer lines, not just shorter ones. Returns
 * the minimum size with wrapping applied if nothing fits, so the caller always
 * gets something drawable.
 */
export declare function fitText(text: string, metrics: FontMetrics, opts: FitOptions): TextLayout;
