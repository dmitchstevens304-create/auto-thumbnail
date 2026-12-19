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

interface TableRecord {
  offset: number;
  length: number;
}

function readTables(buf: Buffer): Map<string, TableRecord> {
  const tables = new Map<string, TableRecord>();
  let base = 0;

  // TrueType Collection: use the first font in the collection.
  if (buf.length >= 16 && buf.toString('ascii', 0, 4) === 'ttcf') {
    base = buf.readUInt32BE(12);
  }

  const numTables = buf.readUInt16BE(base + 4);
  for (let i = 0; i < numTables; i++) {
    const rec = base + 12 + i * 16;
    if (rec + 16 > buf.length) break;
    const tag = buf.toString('ascii', rec, rec + 4);
    tables.set(tag, {
      offset: buf.readUInt32BE(rec + 8),
      length: buf.readUInt32BE(rec + 12),
    });
  }
  return tables;
}

/** Parse a cmap format 4 subtable into a code point -> glyph id lookup. */
function parseCmap4(buf: Buffer, off: number, map: Map<number, number>): void {
  const segCountX2 = buf.readUInt16BE(off + 6);
  const segCount = segCountX2 / 2;
  const endCodes = off + 14;
  const startCodes = endCodes + segCountX2 + 2;
  const idDeltas = startCodes + segCountX2;
  const idRangeOffsets = idDeltas + segCountX2;

  for (let s = 0; s < segCount; s++) {
    const end = buf.readUInt16BE(endCodes + s * 2);
    const start = buf.readUInt16BE(startCodes + s * 2);
    if (start > end) continue;
    const delta = buf.readInt16BE(idDeltas + s * 2);
    const rangeOffsetPos = idRangeOffsets + s * 2;
    const rangeOffset = buf.readUInt16BE(rangeOffsetPos);

    for (let c = start; c <= end && c !== 0xffff; c++) {
      let gid: number;
      if (rangeOffset === 0) {
        gid = (c + delta) & 0xffff;
      } else {
        const gidPos = rangeOffsetPos + rangeOffset + (c - start) * 2;
        if (gidPos + 2 > buf.length) continue;
        gid = buf.readUInt16BE(gidPos);
        if (gid !== 0) gid = (gid + delta) & 0xffff;
      }
      if (gid !== 0 && !map.has(c)) map.set(c, gid);
    }
  }
}

/** Parse a cmap format 12 subtable (full Unicode range). */
function parseCmap12(buf: Buffer, off: number, map: Map<number, number>): void {
  const nGroups = buf.readUInt32BE(off + 12);
  for (let g = 0; g < nGroups; g++) {
    const rec = off + 16 + g * 12;
    if (rec + 12 > buf.length) break;
    const start = buf.readUInt32BE(rec);
    const end = buf.readUInt32BE(rec + 4);
    const startGid = buf.readUInt32BE(rec + 8);
    // Guard against pathological ranges in malformed fonts.
    if (end - start > 0x10000) continue;
    for (let c = start; c <= end; c++) {
      if (!map.has(c)) map.set(c, startGid + (c - start));
    }
  }
}

function parseCmap(buf: Buffer, rec: TableRecord): Map<number, number> {
  const map = new Map<number, number>();
  const off = rec.offset;
  if (off + 4 > buf.length) return map;
  const numSubtables = buf.readUInt16BE(off + 2);

  // Prefer a full-Unicode subtable, then Windows BMP, then anything usable.
  const candidates: Array<{ platform: number; encoding: number; sub: number }> = [];
  for (let i = 0; i < numSubtables; i++) {
    const r = off + 4 + i * 8;
    if (r + 8 > buf.length) break;
    candidates.push({
      platform: buf.readUInt16BE(r),
      encoding: buf.readUInt16BE(r + 2),
      sub: off + buf.readUInt32BE(r + 4),
    });
  }

  const rank = (c: { platform: number; encoding: number }): number => {
    if (c.platform === 3 && c.encoding === 10) return 0;
    if (c.platform === 0 && c.encoding >= 4) return 1;
    if (c.platform === 3 && c.encoding === 1) return 2;
    if (c.platform === 0) return 3;
    return 4;
  };
  candidates.sort((a, b) => rank(a) - rank(b));

  for (const c of candidates) {
    if (c.sub + 2 > buf.length) continue;
    const format = buf.readUInt16BE(c.sub);
    try {
      if (format === 4) parseCmap4(buf, c.sub, map);
      else if (format === 12) parseCmap12(buf, c.sub, map);
    } catch {
      // Skip malformed subtables rather than failing the whole run.
      continue;
    }
    if (map.size > 0) break;
  }
  return map;
}

/**
 * Read the metrics needed for text measurement from a font file.
 * Throws if the file is not a parseable sfnt font.
 */
export function readFontMetrics(buf: Buffer): FontMetrics {
  const tables = readTables(buf);
  const head = tables.get('head');
  const hhea = tables.get('hhea');
  const hmtx = tables.get('hmtx');
  if (!head || !hhea || !hmtx) {
    throw new Error('Font is missing head, hhea or hmtx tables');
  }

  const unitsPerEm = buf.readUInt16BE(head.offset + 18) || 1000;
  const numberOfHMetrics = buf.readUInt16BE(hhea.offset + 34);

  const advances: number[] = [];
  for (let i = 0; i < numberOfHMetrics; i++) {
    const p = hmtx.offset + i * 4;
    if (p + 2 > buf.length) break;
    advances.push(buf.readUInt16BE(p));
  }
  const lastAdvance = advances.length ? advances[advances.length - 1] : unitsPerEm / 2;

  const cmapRec = tables.get('cmap');
  const cmap = cmapRec ? parseCmap(buf, cmapRec) : new Map<number, number>();

  // Fallback width used when a glyph is genuinely missing from the font.
  const fallback = lastAdvance || unitsPerEm / 2;

  return {
    unitsPerEm,
    advanceOf(codePoint: number): number {
      const gid = cmap.get(codePoint);
      if (gid === undefined) return fallback;
      return gid < advances.length ? advances[gid] : lastAdvance;
    },
  };
}

/** Width of `text` in pixels when rendered at `fontSize` px. */
export function measureText(metrics: FontMetrics, text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += metrics.advanceOf(ch.codePointAt(0)!);
  }
  return (units / metrics.unitsPerEm) * fontSize;
}
