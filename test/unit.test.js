const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const core = require('../lib/core/index.js');
const { readFontMetrics, measureText, fitText, wrapText, safeColor, scoreFrames, measureFrame, brightnessFitness } = core;
const { pickSpaced } = require('../lib/core/score.js');
const { sampleTimes } = require('../lib/core/frames.js');
const { resolveFont, BUNDLED_FONTS } = require('../lib/core/fonts.js');

const anton = readFontMetrics(fs.readFileSync(resolveFont('anton')));

test('every bundled font resolves and parses', () => {
  for (const f of BUNDLED_FONTS) {
    const p = resolveFont(f.key);
    assert.ok(fs.existsSync(p), `${f.key} missing at ${p}`);
    const m = readFontMetrics(fs.readFileSync(p));
    assert.ok(m.unitsPerEm > 0);
    assert.ok(measureText(m, 'TEST', 100) > 0);
  }
});

test('text measurement scales linearly with font size', () => {
  const a = measureText(anton, 'HELLO', 50);
  const b = measureText(anton, 'HELLO', 100);
  assert.ok(Math.abs(b - a * 2) < 0.01, `${b} should be twice ${a}`);
});

test('wrapText respects the max width', () => {
  const lines = wrapText('one two three four five six seven eight', anton, 60, 300);
  assert.ok(lines.length > 1, 'should wrap onto several lines');
  for (const l of lines) {
    assert.ok(measureText(anton, l, 60) <= 300 || l.split(' ').length === 1, `line too wide: ${l}`);
  }
});

test('wrapText honours explicit newlines', () => {
  const lines = wrapText('first\nsecond', anton, 40, 9999);
  assert.deepStrictEqual(lines, ['first', 'second']);
});

test('fitText shrinks long text to fit the box', () => {
  const short = fitText('GO', anton, { maxWidth: 1000, maxHeight: 300, maxFontSize: 140, minFontSize: 30, maxLines: 3 });
  const long = fitText(
    'An extremely long headline that simply will not fit at a large size no matter what',
    anton,
    { maxWidth: 1000, maxHeight: 300, maxFontSize: 140, minFontSize: 30, maxLines: 3 }
  );
  assert.ok(short.fontSize > long.fontSize, 'short text should get a bigger size');
  assert.ok(long.height <= 300, 'fitted block must respect maxHeight');
  assert.ok(long.width <= 1000, 'fitted block must respect maxWidth');
});

test('fitText never exceeds maxLines when it can avoid it', () => {
  const r = fitText('alpha beta gamma delta epsilon zeta eta theta', anton, {
    maxWidth: 600, maxHeight: 400, maxFontSize: 120, minFontSize: 20, maxLines: 2,
  });
  assert.ok(r.lines.length <= 2, `got ${r.lines.length} lines`);
});

test('safeColor accepts valid colours and rejects injection attempts', () => {
  assert.strictEqual(safeColor('#FFCC00', 'x'), '0xFFCC00');
  assert.strictEqual(safeColor('FFCC00', 'x'), '0xFFCC00');
  assert.strictEqual(safeColor('white', 'x'), 'white');
  assert.strictEqual(safeColor('black@0.5', 'x'), 'black@0.5');
  for (const bad of ['red:drawbox=1', "white'", 'black@2', '#GGGGGG', 'rgb(1,2,3)', '']) {
    assert.throws(() => safeColor(bad, 'x'), `should reject ${JSON.stringify(bad)}`);
  }
});

test('black and blown-out frames score near zero', () => {
  const n = 160 * 90;
  const black = Buffer.alloc(n * 3, 0);
  const white = Buffer.alloc(n * 3, 255);
  const noisy = Buffer.alloc(n * 3);
  for (let i = 0; i < noisy.length; i++) noisy[i] = (i * 2654435761) % 256;

  const scored = scoreFrames([1, 2, 3], [black, white, noisy].map((b) => measureFrame(b, 160, 90)));
  const [b, w, nz] = scored;
  assert.ok(b.score < 0.05, `black scored ${b.score}`);
  assert.ok(w.score < 0.05, `white scored ${w.score}`);
  assert.ok(nz.score > b.score && nz.score > w.score, 'detailed frame should win');
});

test('brightnessFitness rejects extremes and favours mid tones', () => {
  assert.strictEqual(brightnessFitness(5), 0);
  assert.strictEqual(brightnessFitness(250), 0);
  assert.ok(brightnessFitness(128) > brightnessFitness(60));
  assert.ok(brightnessFitness(128) > brightnessFitness(200));
});

test('pickSpaced keeps chosen frames apart but still fills the quota', () => {
  const cands = [0, 1, 2, 30, 60].map((t, i) => ({ time: t, score: 1 - i * 0.1, sharpness: 0, brightness: 128, contrast: 50, colorfulness: 10 }));
  const picked = pickSpaced(cands, 3, 10);
  assert.strictEqual(picked.length, 3);
  const times = picked.map((p) => p.time).sort((a, b) => a - b);
  assert.deepStrictEqual(times, [0, 30, 60]);

  // Quota must still be met when spacing cannot be honoured.
  const tight = pickSpaced(cands.slice(0, 3), 3, 10);
  assert.strictEqual(tight.length, 3);
});

test('a black frame is never chosen just to satisfy the spacing rule', () => {
  // Mirrors a real short clip: black at the start, good content at the end.
  // minGap is wide enough that only the black frame is far from the winner.
  const cands = [
    { time: 0.5, score: 0.02, sharpness: 0, brightness: 2, contrast: 0, colorfulness: 0 },
    { time: 3.5, score: 0.81, sharpness: 20, brightness: 130, contrast: 50, colorfulness: 40 },
    { time: 4.0, score: 0.84, sharpness: 22, brightness: 128, contrast: 52, colorfulness: 42 },
  ];
  const picked = pickSpaced(cands, 3, 3);
  assert.strictEqual(picked.length, 3, 'should still return the requested count');
  // The two good frames must come before the black one.
  assert.deepStrictEqual(
    picked.slice(0, 2).map((p) => p.time).sort((a, b) => a - b),
    [3.5, 4.0],
    'the two good frames should be picked first'
  );

  // With only two asked for, the black frame must not appear at all.
  const two = pickSpaced(cands, 2, 3);
  assert.strictEqual(two.length, 2);
  assert.ok(!two.some((p) => p.time === 0.5), 'black frame must not be used when a good one exists');
});

test('sampleTimes stays inside the video and respects skips', () => {
  const info = { duration: 100, width: 1920, height: 1080 };
  const times = sampleTimes(info, 10, 0.1, 0.1);
  assert.strictEqual(times.length, 10);
  for (const t of times) {
    assert.ok(t >= 10 && t <= 90, `${t} outside the skip window`);
  }
});

test('sampleTimes copes with very short clips', () => {
  const times = sampleTimes({ duration: 0.4, width: 640, height: 360 }, 5, 0.4, 0.4);
  assert.strictEqual(times.length, 5);
  for (const t of times) assert.ok(t >= 0 && t <= 0.4, `${t} out of range`);
});

test('resolveFont rejects unknown names and non-font paths', () => {
  assert.throws(() => resolveFont('comic-sans-deluxe'), /Unknown font/);
  const txt = path.join(__dirname, 'notafont.txt');
  fs.writeFileSync(txt, 'x');
  try { assert.throws(() => resolveFont(txt), /not a \.ttf/); } finally { fs.unlinkSync(txt); }
});
