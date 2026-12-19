import { FontMetrics, measureText } from './ttf';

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
export function wrapText(
  text: string,
  metrics: FontMetrics,
  fontSize: number,
  maxWidth: number
): string[] {
  const lines: string[] = [];

  for (const paragraph of text.split('\n')) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }

    let current = '';
    for (const word of words) {
      const probe = current ? `${current} ${word}` : word;
      if (measureText(metrics, probe, fontSize) <= maxWidth || !current) {
        current = probe;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  return lines.length ? lines : [''];
}

/**
 * Find the largest font size at which the text fits the given box.
 *
 * Walks down from the maximum size; at each size the text is re-wrapped,
 * because a smaller size can mean fewer lines, not just shorter ones. Returns
 * the minimum size with wrapping applied if nothing fits, so the caller always
 * gets something drawable.
 */
export function fitText(text: string, metrics: FontMetrics, opts: FitOptions): TextLayout {
  const spacingRatio = opts.lineSpacingRatio ?? 0.12;
  const step = Math.max(1, Math.round((opts.maxFontSize - opts.minFontSize) / 60));

  for (let size = opts.maxFontSize; size >= opts.minFontSize; size -= step) {
    const lines = wrapText(text, metrics, size, opts.maxWidth);
    if (lines.length > opts.maxLines) continue;

    const widest = Math.max(...lines.map((l) => measureText(metrics, l, size)));
    if (widest > opts.maxWidth) continue;

    const lineSpacing = Math.round(size * spacingRatio);
    const height = lines.length * size + (lines.length - 1) * lineSpacing;
    if (height > opts.maxHeight) continue;

    return { lines, fontSize: size, width: widest, height, lineSpacing };
  }

  // Nothing fit cleanly: use the smallest size and let it wrap as far as it needs.
  const size = opts.minFontSize;
  const lines = wrapText(text, metrics, size, opts.maxWidth);
  const lineSpacing = Math.round(size * spacingRatio);
  return {
    lines,
    fontSize: size,
    width: Math.max(...lines.map((l) => measureText(metrics, l, size))),
    height: lines.length * size + (lines.length - 1) * lineSpacing,
    lineSpacing,
  };
}
