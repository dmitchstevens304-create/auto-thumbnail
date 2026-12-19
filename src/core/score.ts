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
export function measureFrame(rgb: Buffer, width: number, height: number): RawMetrics {
  const n = width * height;
  if (rgb.length < n * 3) {
    throw new Error(`Frame buffer too small: expected ${n * 3} bytes, got ${rgb.length}`);
  }

  const luma = new Float32Array(n);
  let sum = 0;
  let rgSum = 0;
  let ybSum = 0;
  let rgSqSum = 0;
  let ybSqSum = 0;

  for (let i = 0; i < n; i++) {
    const r = rgb[i * 3];
    const g = rgb[i * 3 + 1];
    const b = rgb[i * 3 + 2];

    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    luma[i] = y;
    sum += y;

    // Hasler & Susstrunk opponent-colour channels.
    const rg = r - g;
    const yb = 0.5 * (r + g) - b;
    rgSum += rg;
    ybSum += yb;
    rgSqSum += rg * rg;
    ybSqSum += yb * yb;
  }

  const mean = sum / n;

  let varSum = 0;
  for (let i = 0; i < n; i++) {
    const d = luma[i] - mean;
    varSum += d * d;
  }
  const contrast = Math.sqrt(varSum / n);

  // Laplacian variance: the standard "is it in focus" measure. High edge
  // energy means detail; a blurred or flat frame scores near zero.
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const lap =
        4 * luma[i] - luma[i - 1] - luma[i + 1] - luma[i - width] - luma[i + width];
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount++;
    }
  }
  const lapMean = lapCount ? lapSum / lapCount : 0;
  const sharpness = lapCount ? Math.sqrt(Math.max(0, lapSqSum / lapCount - lapMean * lapMean)) : 0;

  const rgMean = rgSum / n;
  const ybMean = ybSum / n;
  const rgStd = Math.sqrt(Math.max(0, rgSqSum / n - rgMean * rgMean));
  const ybStd = Math.sqrt(Math.max(0, ybSqSum / n - ybMean * ybMean));
  const colorfulness =
    Math.sqrt(rgStd * rgStd + ybStd * ybStd) + 0.3 * Math.sqrt(rgMean * rgMean + ybMean * ybMean);

  return { sharpness, brightness: mean, contrast, colorfulness };
}

/**
 * How well a frame's overall brightness suits a thumbnail.
 * Peaks around mid-bright and falls away towards crushed blacks and blowouts.
 */
export function brightnessFitness(mean: number): number {
  if (mean < 18 || mean > 240) return 0; // black frame, fade, or blown out
  const ideal = 128;
  const spread = 58;
  return Math.exp(-((mean - ideal) ** 2) / (2 * spread * spread));
}

function normalise(values: number[]): number[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  if (range < 1e-9) return values.map(() => 0.5);
  return values.map((v) => (v - min) / range);
}

const WEIGHTS = {
  sharpness: 0.38,
  contrast: 0.22,
  brightness: 0.22,
  colorfulness: 0.18,
};

/**
 * Turn raw per-frame measurements into comparable scores.
 * Frames that are essentially blank are forced to the bottom regardless of
 * how they rank on the other measures.
 */
export function scoreFrames(times: number[], metrics: RawMetrics[]): FrameCandidate[] {
  if (times.length !== metrics.length) {
    throw new Error('times and metrics must be the same length');
  }

  const sharp = normalise(metrics.map((m) => m.sharpness));
  const contrast = normalise(metrics.map((m) => m.contrast));
  const colour = normalise(metrics.map((m) => m.colorfulness));
  const bright = metrics.map((m) => brightnessFitness(m.brightness));

  return metrics.map((m, i) => {
    let score =
      WEIGHTS.sharpness * sharp[i] +
      WEIGHTS.contrast * contrast[i] +
      WEIGHTS.brightness * bright[i] +
      WEIGHTS.colorfulness * colour[i];

    // A frame with almost no tonal variation is a fade, a slate or a solid
    // colour. Those are never good thumbnails, whatever else they score.
    if (m.contrast < 8) score *= 0.15;
    if (m.brightness < 18 || m.brightness > 240) score *= 0.05;

    return {
      time: times[i],
      score,
      sharpness: m.sharpness,
      brightness: m.brightness,
      contrast: m.contrast,
      colorfulness: m.colorfulness,
    };
  });
}

/**
 * Frames scoring below this fraction of the best are treated as a last
 * resort. In practice these are black frames, fades and blown-out whites.
 */
const QUALITY_FLOOR = 0.4;

/**
 * Choose `count` frames, best first, keeping them at least `minGap` seconds
 * apart so a set of variants doesn't show the same moment repeatedly.
 *
 * Quality outranks spacing. On a short clip the gap can be wide enough that
 * the only frame far enough from the winner is a black one — putting that in
 * front of a viewer is worse than two thumbnails from nearby moments, so the
 * gap is relaxed before a poor frame is considered.
 */
export function pickSpaced(candidates: FrameCandidate[], count: number, minGap: number): FrameCandidate[] {
  const ranked = [...candidates].sort((a, b) => b.score - a.score);
  if (ranked.length === 0) return [];

  const floor = ranked[0].score * QUALITY_FLOOR;
  const good = ranked.filter((c) => c.score >= floor);
  const poor = ranked.filter((c) => c.score < floor);

  const chosen: FrameCandidate[] = [];
  const fill = (pool: FrameCandidate[], gap: number): void => {
    for (const c of pool) {
      if (chosen.length >= count) return;
      if (chosen.includes(c)) continue;
      if (chosen.every((p) => Math.abs(p.time - c.time) >= gap)) chosen.push(c);
    }
  };

  // Widest spacing among decent frames first, then progressively relax.
  fill(good, minGap);
  if (chosen.length < count) fill(good, minGap / 2);
  if (chosen.length < count) fill(good, 0);
  // Only now consider frames we would rather not use at all.
  if (chosen.length < count) fill(poor, minGap);
  if (chosen.length < count) fill(poor, 0);

  return chosen;
}
