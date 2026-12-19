import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { runOrThrow } from './ffmpeg';
import { fitText, TextLayout } from './text';
import { FontMetrics } from './ttf';
import { Placement, Scrim } from './types';

/**
 * Named colours ffmpeg understands. Anything outside this list has to be a
 * hex value. Colours are interpolated into the filtergraph, so they are
 * validated rather than trusted: a workflow input must not be able to inject
 * extra filter options.
 */
const COLOR_NAMES = new Set([
  'white', 'black', 'red', 'green', 'blue', 'yellow', 'cyan', 'magenta',
  'orange', 'pink', 'purple', 'gray', 'grey', 'navy', 'teal', 'gold',
  'silver', 'maroon', 'olive', 'lime', 'aqua', 'fuchsia', 'crimson',
]);

/**
 * Validate a colour and return it in a form safe to place in a filtergraph.
 * Accepts "#RRGGBB", "#RRGGBBAA", bare hex, a known name, and a trailing
 * "@0.5" opacity suffix.
 */
export function safeColor(input: string, what: string): string {
  const raw = input.trim();
  const [base, alpha] = raw.split('@');

  let colour: string;
  const hex = base.startsWith('#') ? base.slice(1) : base;
  if (/^[0-9a-fA-F]{6}$/.test(hex) || /^[0-9a-fA-F]{8}$/.test(hex)) {
    colour = `0x${hex}`;
  } else if (COLOR_NAMES.has(base.toLowerCase())) {
    colour = base.toLowerCase();
  } else {
    throw new Error(
      `${what} "${input}" is not a valid colour. Use a hex value like "#FFCC00" or one of: ` +
        `${[...COLOR_NAMES].slice(0, 8).join(', ')}...`
    );
  }

  if (alpha !== undefined) {
    const a = Number(alpha);
    if (!Number.isFinite(a) || a < 0 || a > 1) {
      throw new Error(`${what} has an invalid opacity "@${alpha}". Use a number between 0 and 1.`);
    }
    return `${colour}@${a}`;
  }
  return colour;
}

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

interface DrawnLine {
  text: string;
  fontFile: string;
  fontSize: number;
  color: string;
  /** Top edge in px. */
  y: number;
  /** Horizontal anchor. */
  align: 'left' | 'center' | 'right';
}

/**
 * drawtext positions a line using the font's ascent, which sits a little
 * above the cap height of the display faces used for thumbnails. Nudging the
 * line down by this fraction of the font size makes the visual block line up
 * with the geometry we calculated.
 */
const BASELINE_NUDGE = 0.1;

/** Work out where the text block sits for a given placement. */
function textBox(placement: Placement, W: number, H: number) {
  const pad = Math.round(W * 0.045);
  switch (placement) {
    case 'top':
      return { x: pad, y: pad, w: W - pad * 2, h: Math.round(H * 0.42), align: 'center' as const };
    case 'center':
      return { x: pad, y: Math.round(H * 0.28), w: W - pad * 2, h: Math.round(H * 0.44), align: 'center' as const };
    case 'left':
      return { x: pad, y: Math.round(H * 0.22), w: Math.round(W * 0.52), h: Math.round(H * 0.56), align: 'left' as const };
    case 'right':
      return { x: Math.round(W * 0.44), y: Math.round(H * 0.22), w: Math.round(W * 0.52) - pad, h: Math.round(H * 0.56), align: 'right' as const };
    case 'bottom':
    default:
      return { x: pad, y: Math.round(H * 0.5), w: W - pad * 2, h: Math.round(H * 0.42), align: 'center' as const };
  }
}

/**
 * Build the scrim that keeps text readable over a busy frame.
 *
 * The gradient is generated with `geq` as a true per-pixel alpha ramp. An
 * earlier version stacked translucent boxes, which produced visible banding
 * across flat areas of the picture.
 *
 * Returns filtergraph segments plus the label carrying the result.
 */
function scrimGraph(
  scrim: Scrim,
  opacity: number,
  placement: Placement,
  W: number,
  H: number,
  block: { x: number; y: number; w: number; h: number } | null,
  inLabel: string
): { segments: string[]; outLabel: string } {
  if (scrim === 'none' || opacity <= 0) return { segments: [], outLabel: inLabel };

  if (scrim === 'darken') {
    return {
      segments: [`[${inLabel}]drawbox=x=0:y=0:w=${W}:h=${H}:color=black@${round2(opacity * 0.55)}:t=fill[scrim]`],
      outLabel: 'scrim',
    };
  }

  if (scrim === 'box') {
    if (!block) return { segments: [], outLabel: inLabel };
    const pad = Math.round(W * 0.025);
    const x = Math.max(0, block.x - pad);
    const y = Math.max(0, block.y - pad);
    const w = Math.min(W - x, block.w + pad * 2);
    const h = Math.min(H - y, block.h + pad * 2);
    return {
      segments: [`[${inLabel}]drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=black@${round2(opacity)}:t=fill[scrim]`],
      outLabel: 'scrim',
    };
  }

  // gradient: ramp alpha away from whichever edge the text sits against.
  const op = round2(opacity);
  const curve = 1.6;
  let expr: string;

  switch (placement) {
    case 'top': {
      const end = Math.round(H * 0.62);
      expr = `255*${op}*pow(clip((${end}-Y)/${end},0,1),${curve})`;
      break;
    }
    case 'left': {
      const end = Math.round(W * 0.72);
      expr = `255*${op}*pow(clip((${end}-X)/${end},0,1),${curve})`;
      break;
    }
    case 'right': {
      const start = Math.round(W * 0.28);
      expr = `255*${op}*pow(clip((X-${start})/${W - start},0,1),${curve})`;
      break;
    }
    case 'center':
      // A directional ramp looks wrong behind centred text; dim evenly instead.
      return {
        segments: [`[${inLabel}]drawbox=x=0:y=0:w=${W}:h=${H}:color=black@${round2(opacity * 0.5)}:t=fill[scrim]`],
        outLabel: 'scrim',
      };
    case 'bottom':
    default: {
      const start = Math.round(H * 0.38);
      expr = `255*${op}*pow(clip((Y-${start})/${H - start},0,1),${curve})`;
      break;
    }
  }

  return {
    segments: [
      // Single quotes keep the commas inside the expression from being read
      // as filter option separators.
      `color=c=black:s=${W}x${H},format=rgba,geq=r=0:g=0:b=0:a='${expr}'[grad]`,
      `[${inLabel}][grad]overlay=0:0[scrim]`,
    ],
    outLabel: 'scrim',
  };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/** Compose one thumbnail and write it to disk. */
export async function compose(opts: ComposeOptions): Promise<void> {
  const { width: W, height: H } = opts;

  // Everything referenced from inside the filtergraph is written into a
  // temporary directory with plain ASCII names, so no path needs escaping and
  // no user-supplied text can alter the graph.
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-thumb-'));

  try {
    const box = textBox(opts.placement, W, H);
    const lines: DrawnLine[] = [];
    let block: { x: number; y: number; w: number; h: number } | null = null;

    if (opts.title || opts.subtitle) {
      const hasSub = Boolean(opts.subtitle && opts.subtitle.trim());
      const titleBoxH = hasSub ? Math.round(box.h * 0.68) : box.h;

      let titleLayout: TextLayout | null = null;
      if (opts.title && opts.title.trim()) {
        titleLayout = fitText(opts.title, opts.titleMetrics, {
          maxWidth: box.w,
          maxHeight: titleBoxH,
          maxFontSize: opts.fontSize ?? Math.round(H * 0.2),
          minFontSize: Math.round(H * 0.045),
          maxLines: 3,
        });
      }

      let subLayout: TextLayout | null = null;
      if (hasSub) {
        const subMax = titleLayout
          ? Math.max(Math.round(titleLayout.fontSize * 0.52), Math.round(H * 0.04))
          : Math.round(H * 0.08);
        subLayout = fitText(opts.subtitle!, opts.subtitleMetrics, {
          maxWidth: box.w,
          maxHeight: Math.round(box.h * 0.3),
          maxFontSize: subMax,
          minFontSize: Math.round(H * 0.03),
          maxLines: 2,
        });
      }

      const gap = titleLayout && subLayout ? Math.round(titleLayout.fontSize * 0.28) : 0;
      const totalH =
        (titleLayout?.height ?? 0) + (subLayout?.height ?? 0) + gap;

      // Anchor the block within its box according to placement.
      let top: number;
      if (opts.placement === 'top') top = box.y;
      else if (opts.placement === 'bottom') top = box.y + box.h - totalH;
      else top = box.y + Math.round((box.h - totalH) / 2);
      top = Math.max(0, Math.min(H - totalH, top));

      const widest = Math.max(titleLayout?.width ?? 0, subLayout?.width ?? 0);
      block = { x: box.x, y: top, w: Math.min(box.w, Math.max(widest, 1)), h: totalH };
      if (box.align === 'center') block.x = Math.round((W - block.w) / 2);
      else if (box.align === 'right') block.x = box.x + box.w - block.w;

      let cursor = top;
      if (titleLayout) {
        for (const line of titleLayout.lines) {
          lines.push({
            text: line,
            fontFile: opts.titleFontFile,
            fontSize: titleLayout.fontSize,
            color: opts.titleColor,
            y: Math.round(cursor + titleLayout.fontSize * BASELINE_NUDGE),
            align: box.align,
          });
          cursor += titleLayout.fontSize + titleLayout.lineSpacing;
        }
        cursor += gap - titleLayout.lineSpacing;
      }
      if (subLayout) {
        for (const line of subLayout.lines) {
          lines.push({
            text: line,
            fontFile: opts.subtitleFontFile,
            fontSize: subLayout.fontSize,
            color: opts.subtitleColor,
            y: Math.round(cursor + subLayout.fontSize * BASELINE_NUDGE),
            align: box.align,
          });
          cursor += subLayout.fontSize + subLayout.lineSpacing;
        }
      }
    }

    // --- build the filtergraph -------------------------------------------
    // Fonts are copied into the work directory under plain names so the
    // filtergraph never contains a path we did not generate.
    const stagedFonts = new Map<string, string>();
    const stageFont = (src: string): string => {
      const existing = stagedFonts.get(src);
      if (existing) return existing;
      const dest = path.join(work, `font${stagedFonts.size}${path.extname(src).toLowerCase()}`);
      fs.copyFileSync(src, dest);
      stagedFonts.set(src, dest);
      return dest;
    };

    const segments: string[] = [];
    const inputs: string[] = ['-ss', opts.time.toFixed(3), '-i', opts.video];

    // Cover the target frame, then crop the overflow away.
    segments.push(
      `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1[bg]`
    );
    let last = 'bg';

    const scrim = scrimGraph(opts.scrim, opts.scrimOpacity, opts.placement, W, H, block, last);
    segments.push(...scrim.segments);
    last = scrim.outLabel;

    if (opts.logo) {
      inputs.push('-i', opts.logo);
      const logoW = Math.round(W * opts.logoScale);
      const pad = Math.round(W * 0.03);
      const xExpr = opts.logoPosition.endsWith('left') ? `${pad}` : `W-w-${pad}`;
      const yExpr = opts.logoPosition.startsWith('top') ? `${pad}` : `H-h-${pad}`;
      segments.push(`[1:v]scale=${logoW}:-1[lg]`);
      segments.push(`[${last}][lg]overlay=${xExpr}:${yExpr}[logo]`);
      last = 'logo';
    }

    // Text is passed via textfile with expansion disabled, so titles
    // containing %, {} or quotes are drawn literally.
    const drawtexts: string[] = [];
    lines.forEach((line, i) => {
      if (!line.text) return;
      const tf = path.join(work, `line${i}.txt`);
      fs.writeFileSync(tf, line.text, 'utf8');
      const ff = stageFont(line.fontFile);

      const xExpr =
        line.align === 'center'
          ? '(w-text_w)/2'
          : line.align === 'right'
            ? `${block ? block.x + block.w : W}-text_w`
            : `${block ? block.x : 0}`;

      const parts = [
        `fontfile=${ff}`,
        `textfile=${tf}`,
        'expansion=none',
        `fontsize=${line.fontSize}`,
        `fontcolor=${line.color}`,
        `x=${xExpr}`,
        `y=${line.y}`,
      ];
      if (opts.strokeWidth > 0) {
        parts.push(`borderw=${opts.strokeWidth}`, `bordercolor=${opts.strokeColor}`);
      }
      const shadow = Math.max(1, Math.round(line.fontSize * 0.03));
      parts.push('shadowcolor=black@0.45', `shadowx=${shadow}`, `shadowy=${shadow}`);

      drawtexts.push(`drawtext=${parts.join(':')}`);
    });

    if (drawtexts.length) {
      segments.push(`[${last}]${drawtexts.join(',')}[out]`);
      last = 'out';
    } else {
      segments.push(`[${last}]null[out]`);
      last = 'out';
    }

    const args = [
      '-v', 'error',
      '-y',
      ...inputs,
      '-filter_complex', segments.join(';'),
      '-map', `[${last}]`,
      '-frames:v', '1',
    ];
    if (opts.format === 'jpg') args.push('-q:v', String(opts.quality));
    args.push(opts.outFile);

    await runOrThrow(opts.ffmpegPath, args, `Rendering "${path.basename(opts.outFile)}"`);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}
