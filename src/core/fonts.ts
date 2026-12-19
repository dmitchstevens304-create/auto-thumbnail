import * as fs from 'fs';
import * as path from 'path';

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

export const BUNDLED_FONTS: BundledFont[] = [
  { key: 'anton', label: 'Anton', file: 'Anton-Regular.ttf', note: 'Heavy condensed. The classic YouTube thumbnail look.' },
  { key: 'bebas', label: 'Bebas Neue', file: 'BebasNeue-Regular.ttf', note: 'Tall condensed caps. Fits long headlines in a small space.' },
  { key: 'oswald', label: 'Oswald Bold', file: 'Oswald-Bold.ttf', note: 'Condensed but more readable than Anton at small sizes.' },
  { key: 'archivo', label: 'Archivo Black', file: 'ArchivoBlack-Regular.ttf', note: 'Wide and very heavy. High impact, few words.' },
  { key: 'poppins', label: 'Poppins Bold', file: 'Poppins-Bold.ttf', note: 'Geometric and friendly. Good for lifestyle and tutorials.' },
  { key: 'montserrat', label: 'Montserrat ExtraBold', file: 'Montserrat-ExtraBold.ttf', note: 'Wide geometric. Clean and corporate.' },
];

/** Font used when none is specified. */
export const DEFAULT_FONT = 'anton';

/**
 * Locate the bundled assets directory.
 *
 * This has to work both from compiled `lib/core/` during local development and
 * from the single-file `dist/index.js` bundle the Action runs from, so we walk
 * upward looking for the fonts rather than assuming a fixed depth.
 */
export function assetsDir(): string {
  const candidates: string[] = [];
  let dir = __dirname;
  for (let i = 0; i < 6; i++) {
    candidates.push(path.join(dir, 'assets', 'fonts'));
    dir = path.dirname(dir);
  }
  if (process.env.AUTO_THUMBNAIL_ASSETS) {
    candidates.unshift(process.env.AUTO_THUMBNAIL_ASSETS);
  }
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error(
    'Could not locate the bundled assets/fonts directory. ' +
      'Set AUTO_THUMBNAIL_ASSETS to its path, or pass an explicit font file.'
  );
}

/**
 * Resolve a `font` value to a readable font file path.
 * Accepts a bundled key (case-insensitive) or a filesystem path.
 */
export function resolveFont(font?: string): string {
  const name = (font ?? DEFAULT_FONT).trim();

  const bundled = BUNDLED_FONTS.find((f) => f.key === name.toLowerCase());
  if (bundled) {
    return path.join(assetsDir(), bundled.file);
  }

  // Treat anything else as a path to the user's own font.
  const resolved = path.resolve(name);
  if (fs.existsSync(resolved)) {
    const ext = path.extname(resolved).toLowerCase();
    if (ext !== '.ttf' && ext !== '.otf' && ext !== '.ttc') {
      throw new Error(`Font file "${name}" is not a .ttf, .otf or .ttc file.`);
    }
    return resolved;
  }

  const keys = BUNDLED_FONTS.map((f) => f.key).join(', ');
  throw new Error(
    `Unknown font "${name}". Use one of the bundled fonts (${keys}) ` +
      'or give a path to a .ttf/.otf file in your repository.'
  );
}
