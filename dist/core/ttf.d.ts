/**
 * Minimal TrueType/OpenType metrics reader.
 *
 * Why this exists: to auto-size headline text we need to know how wide a
 * string will be at a given point size. Shelling out to a font library would
 * mean a native dependency, which we deliberately avoid so the Action bundles
 * into a single JS file. Parsing the handful of tables we need is ~150 lines
 * and works for any font the user supplies, not just the bundled ones.
 *
 * Tables read: head (unitsPerEm), hhea (numberOfHMetrics), hmtx (advance
 * widths), cmap (character -> glyph id, formats 4 and 12).
 */
export interface FontMetrics {
    unitsPerEm: number;
    /** Advance width in font units for a given code point. */
    advanceOf(codePoint: number): number;
}
/**
 * Read the metrics needed for text measurement from a font file.
 * Throws if the file is not a parseable sfnt font.
 */
export declare function readFontMetrics(buf: Buffer): FontMetrics;
/** Width of `text` in pixels when rendered at `fontSize` px. */
export declare function measureText(metrics: FontMetrics, text: string, fontSize: number): number;
