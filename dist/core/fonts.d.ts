/**
 * Fonts shipped with the action. All are SIL Open Font Licence 1.1, so they
 * can be redistributed here; each licence sits next to its font in
 * assets/fonts. Users can also pass a path to any .ttf/.otf of their own.
 */
export interface BundledFont {
    /** Short name used in the `font` input. */
    key: string;
    /** Display name. */
    label: string;
    file: string;
    /** What it's good for, surfaced in docs. */
    note: string;
}
export declare const BUNDLED_FONTS: BundledFont[];
/** Font used when none is specified. */
export declare const DEFAULT_FONT = "anton";
/**
 * Locate the bundled assets directory.
 *
 * This has to work both from compiled `lib/core/` during local development and
 * from the single-file `dist/index.js` bundle the Action runs from, so we walk
 * upward looking for the fonts rather than assuming a fixed depth.
 */
export declare function assetsDir(): string;
/**
 * Resolve a `font` value to a readable font file path.
 * Accepts a bundled key (case-insensitive) or a filesystem path.
 */
export declare function resolveFont(font?: string): string;
