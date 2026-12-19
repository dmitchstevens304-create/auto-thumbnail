#!/usr/bin/env node
import { createThumbnails } from './core';
import { BUNDLED_FONTS } from './core/fonts';
import { Placement, Scrim, ThumbnailOptions } from './core/types';

const HELP = `
auto-thumbnail - generate YouTube-ready thumbnails from a video

Usage:
  auto-thumbnail --video <file> [options]

Required:
  --video <path>           Source video file.

Common options:
  --out <dir>              Output directory (default: thumbnails)
  --title <text>           Headline drawn on the thumbnail
  --subtitle <text>        Smaller supporting line
  --font <name|path>       ${BUNDLED_FONTS.map((f) => f.key).join(', ')}, or a .ttf path
  --variants <n>           Generate n thumbnails for A/B testing (default: 1)
  --placement <where>      bottom | top | center | left | right
  --scrim <kind>           gradient | box | darken | none
  --uppercase              Upper-case the headline
  --json                   Print the result as JSON

Appearance:
  --title-color <c>        Headline colour (default: #FFFFFF)
  --subtitle-color <c>     Subtitle colour (default: #F2C200)
  --stroke-color <c>       Outline colour (default: #000000)
  --stroke-width <n>       Outline thickness in px (default: 6)
  --font-size <n>          Force headline size instead of auto-fitting
  --scrim-opacity <0-1>    Shading strength (default: 0.72)
  --logo <path>            Logo image to composite on
  --logo-position <pos>    top-left | top-right | bottom-left | bottom-right
  --logo-scale <0-1>       Logo width as a fraction of thumbnail width

Output:
  --width <n>              Default 1280
  --height <n>             Default 720
  --format <jpg|png>       Default jpg
  --quality <2-31>         JPEG quality, lower is better (default: 2)
  --basename <name>        Output filename without extension

Frame selection:
  --sample-count <n>       Candidate frames to score (default: 14)
  --skip-start <0-1>       Fraction ignored at the start (default: 0.08)
  --skip-end <0-1>         Fraction ignored at the end (default: 0.08)
  --min-gap <seconds>      Minimum spacing between variants (default: 3)
  --no-score               Grab at fixed intervals instead of scoring

Fonts bundled:
${BUNDLED_FONTS.map((f) => `  ${f.key.padEnd(12)} ${f.label} - ${f.note}`).join('\n')}
`;

const FLAGS = new Set(['uppercase', 'no-score', 'json', 'help', 'version']);

function parseArgs(argv: string[]): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    if (FLAGS.has(key)) {
      out[key] = true;
    } else {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) {
        throw new Error(`Option --${key} needs a value.`);
      }
      out[key] = value;
      i++;
    }
  }
  return out;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  if (args.help || process.argv.length <= 2) {
    process.stdout.write(HELP);
    return;
  }
  if (args.version) {
    process.stdout.write('auto-thumbnail 1.0.0\n');
    return;
  }
  if (!args.video) {
    throw new Error('--video is required. Run with --help for usage.');
  }

  const n = (k: string): number | undefined =>
    args[k] === undefined ? undefined : Number(args[k]);

  const options: ThumbnailOptions = {
    video: String(args.video),
    outDir: String(args.out ?? 'thumbnails'),
    basename: args.basename as string | undefined,
    title: args.title as string | undefined,
    subtitle: args.subtitle as string | undefined,
    font: args.font as string | undefined,
    subtitleFont: args['subtitle-font'] as string | undefined,
    titleColor: args['title-color'] as string | undefined,
    subtitleColor: args['subtitle-color'] as string | undefined,
    strokeColor: args['stroke-color'] as string | undefined,
    strokeWidth: n('stroke-width'),
    fontSize: n('font-size'),
    uppercase: args.uppercase === true,
    placement: args.placement as Placement | undefined,
    scrim: args.scrim as Scrim | undefined,
    scrimOpacity: n('scrim-opacity'),
    logo: args.logo as string | undefined,
    logoPosition: args['logo-position'] as ThumbnailOptions['logoPosition'],
    logoScale: n('logo-scale'),
    width: n('width'),
    height: n('height'),
    format: args.format as 'jpg' | 'png' | undefined,
    quality: n('quality'),
    variants: n('variants'),
    sampleCount: n('sample-count'),
    skipStart: n('skip-start'),
    skipEnd: n('skip-end'),
    minGap: n('min-gap'),
    noScore: args['no-score'] === true,
    logger: args.json ? undefined : (m) => process.stderr.write(m + '\n'),
  };

  const result = await createThumbnails(options);

  if (args.json) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } else {
    for (const f of result.files) process.stdout.write(f + '\n');
  }
}

main().catch((err) => {
  process.stderr.write(`auto-thumbnail: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
