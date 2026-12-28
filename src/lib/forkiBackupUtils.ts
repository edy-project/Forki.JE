import type { ForkiMember, ForkiMemberInput } from '../types';
import {
  DEFAULT_FORKI_VALID_UNTIL,
  FORKI_MAX_PHOTO_CHARS,
  normalizeForkiMemberKey,
  normalizeForkiPhotoUrl,
  normalizeNoUrut,
  validateForkiMemberInput,
} from './forkiMemberUtils';

/** Matches public/schema.sql check (char_length(photo_data_url) <= 450000) with margin. */
export const FORKI_IMPORT_MAX_PHOTO_CHARS = 440_000;

export interface ForkiBackupMemberRecord {
  noUrut: number;
  memberId: string;
  name: string;
  ttl: string;
  address: string;
  perguruan: string;
  validUntil: string;
  status: 'aktif' | 'nonaktif';
  photoUrl?: string;
  photoDataUrl?: string | null;
}

export interface ForkiBackupFile {
  app: 'Forki.JE';
  version: 1;
  exportedAt: string;
  sourceProjectId: string;
  sourceDatabaseId: string;
  totalMembers: number;
  members: ForkiBackupMemberRecord[];
}

export interface ForkiBackupSkipReasons {
  invalidOrMissing: number;
  duplicateId: number;
  oversizedPhotoDropped: number;
}

export interface ParsedForkiBackupResult {
  ok: boolean;
  error?: string;
  sourceProjectId?: string;
  sourceDatabaseId?: string;
  exportedAt?: string;
  validMembers: ForkiMemberInput[];
  withPhotosCount: number;
  skippedCount: number;
  totalRawRows?: number;
  skippedReasons?: ForkiBackupSkipReasons;
}

function emptyReasons(): ForkiBackupSkipReasons {
  return {
    invalidOrMissing: 0,
    duplicateId: 0,
    oversizedPhotoDropped: 0,
  };
}

export function stripUtf8Bom(text: string): string {
  return text.startsWith('\ufeff') ? text.slice(1) : text;
}

/**
 * Splits items into batches bounded by BOTH item count and estimated JSON character size.
 * Prevents oversized POST payloads when importing hundreds of records containing base64 photos.
 */
export function chunkItemsByPayloadBudget<T>(
  items: T[],
  options: { maxItems?: number; maxChars?: number } = {}
): T[][] {
  const maxItems = Math.max(1, options.maxItems ?? 25);
  const maxChars = Math.max(10_000, options.maxChars ?? 280_000);
  const chunks: T[][] = [];
  let current: T[] = [];
  let currentChars = 2; // "[]"

  for (const item of items) {
    const itemChars = JSON.stringify(item).length + 1;
    if (current.length > 0 && (current.length >= maxItems || currentChars + itemChars > maxChars)) {
      chunks.push(current);
      current = [];
      currentChars = 2;
    }
    current.push(item);
    currentChars += itemChars;
    if (itemChars >= maxChars) {
      chunks.push(current);
      current = [];
      currentChars = 2;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

export function buildForkiBackupPayload(
  members: ForkiMember[],
  meta: { projectId: string; databaseId: string }
): ForkiBackupFile {
  const cleanMembers: ForkiBackupMemberRecord[] = members.map((m, idx) => {
    const rec: ForkiBackupMemberRecord = {
      noUrut: m.noUrut > 0 ? m.noUrut : idx + 1,
      memberId: m.memberId,
      name: m.name.toUpperCase(),
      ttl: m.ttl || '',
      address: m.address || '',
      perguruan: m.perguruan || '',
      validUntil: m.validUntil || DEFAULT_FORKI_VALID_UNTIL,
      status: m.status === 'nonaktif' ? 'nonaktif' : 'aktif',
    };
    const safePhotoUrl = normalizeForkiPhotoUrl(m.photoUrl);
    if (safePhotoUrl) {
      rec.photoUrl = safePhotoUrl;
    }
    if (
      typeof m.photoDataUrl === 'string' &&
      m.photoDataUrl.startsWith('data:image/') &&
      m.photoDataUrl.length <= FORKI_MAX_PHOTO_CHARS
    ) {
      rec.photoDataUrl = m.photoDataUrl;
    }
    return rec;
  });

  return {
    app: 'Forki.JE',
    version: 1,
    exportedAt: new Date().toISOString(),
    sourceProjectId: meta.projectId,
    sourceDatabaseId: meta.databaseId,
    totalMembers: cleanMembers.length,
    members: cleanMembers,
  };
}

function buildPhotoLookupFromJson(obj: Record<string, unknown>): Map<string, string> {
  const map = new Map<string, string>();
  const candidates = [obj.photos, obj.forki_member_photos, obj.forkiMemberPhotos];
  for (const src of candidates) {
    if (!src) continue;
    if (Array.isArray(src)) {
      for (const entry of src) {
        if (!entry || typeof entry !== 'object') continue;
        const r = entry as Record<string, unknown>;
        const key = normalizeForkiMemberKey(String(r.member_key ?? r.memberKey ?? r.member_id ?? r.memberId ?? ''));
        const dataUrl =
          typeof r.photo_data_url === 'string'
            ? r.photo_data_url
            : typeof r.photoDataUrl === 'string'
              ? r.photoDataUrl
              : '';
        if (key && dataUrl.startsWith('data:image/')) {
          map.set(key, dataUrl);
        }
      }
    } else if (typeof src === 'object') {
      for (const [k, v] of Object.entries(src as Record<string, unknown>)) {
        const key = normalizeForkiMemberKey(k);
        if (key && typeof v === 'string' && v.startsWith('data:image/')) {
          map.set(key, v);
        }
      }
    }
  }
  return map;
}

/**
 * Safely parse and validate a Forki.JE JSON database backup file (or raw member array / Supabase export).
 * Supports wrapper keys: members, forki_members, forkiMembers, data, rows, records, items,
 * and optional separated photos maps/arrays.
 */
export function parseForkiBackupJson(rawText: string): ParsedForkiBackupResult {
  const cleaned = stripUtf8Bom(rawText || '');
  if (!cleaned.trim()) {
    return {
      ok: false,
      error: 'File JSON kosong.',
      validMembers: [],
      withPhotosCount: 0,
      skippedCount: 0,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return {
      ok: false,
      error: 'Format file JSON tidak valid.',
      validMembers: [],
      withPhotosCount: 0,
      skippedCount: 0,
    };
  }

  let rawList: unknown[] | null = null;
  let sourceProjectId: string | undefined;
  let sourceDatabaseId: string | undefined;
  let exportedAt: string | undefined;
  let photoMap = new Map<string, string>();

  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    photoMap = buildPhotoLookupFromJson(obj);
    const listKeys = ['members', 'forki_members', 'forkiMembers', 'data', 'rows', 'records', 'items'];
    for (const k of listKeys) {
      if (Array.isArray(obj[k])) {
        rawList = obj[k] as unknown[];
        break;
      }
    }
    sourceProjectId = typeof obj.sourceProjectId === 'string' ? obj.sourceProjectId : undefined;
    sourceDatabaseId = typeof obj.sourceDatabaseId === 'string' ? obj.sourceDatabaseId : undefined;
    exportedAt = typeof obj.exportedAt === 'string' ? obj.exportedAt : undefined;
  }

  if (!rawList) {
    return {
      ok: false,
      error:
        'Struktur backup tidak dikenali. Pastikan file JSON berupa daftar array atau memiliki properti "members" / "data".',
      validMembers: [],
      withPhotosCount: 0,
      skippedCount: 0,
    };
  }

  const seenKeys = new Set<string>();
  const validMembers: ForkiMemberInput[] = [];
  const reasons = emptyReasons();
  let withPhotosCount = 0;
  let skippedCount = 0;

  rawList.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') {
      skippedCount += 1;
      reasons.invalidOrMissing += 1;
      return;
    }
    const r = entry as Record<string, unknown>;
    const memberId = String(
      r.memberId ?? r.member_id ?? r.noRegestrasi ?? r.noRegistrasi ?? r.memberKey ?? r.member_key ?? r.id ?? ''
    ).trim();
    const explicitKey = normalizeForkiMemberKey(String(r.memberKey ?? r.member_key ?? memberId));
    const name = String(r.name ?? r.nama ?? r.namaAtlet ?? r.nama_atlet ?? '').trim();
    const inlinePhoto =
      typeof r.photoDataUrl === 'string'
        ? r.photoDataUrl
        : typeof r.photo_data_url === 'string'
          ? r.photo_data_url
          : null;
    const rawPhoto = inlinePhoto || (explicitKey ? photoMap.get(explicitKey) || null : null);
    let safePhoto: string | null = null;
    if (rawPhoto && rawPhoto.startsWith('data:image/')) {
      if (rawPhoto.length <= FORKI_IMPORT_MAX_PHOTO_CHARS) {
        safePhoto = rawPhoto;
      } else {
        reasons.oversizedPhotoDropped += 1;
      }
    }
    const safePhotoUrl = normalizeForkiPhotoUrl(r.photoUrl ?? r.photo_url ?? r.linkFoto ?? r.fotoUrl);

    const candidate: ForkiMemberInput = {
      noUrut: normalizeNoUrut(r.noUrut ?? r.no_urut, idx + 1),
      memberId,
      name,
      ttl: String(r.ttl ?? r.tempatTanggalLahir ?? ''),
      address: String(r.address ?? r.alamat ?? ''),
      perguruan: String(r.perguruan ?? ''),
      validUntil: String(r.validUntil ?? r.valid_until ?? DEFAULT_FORKI_VALID_UNTIL),
      status: String(r.status || '').toLowerCase() === 'nonaktif' ? 'nonaktif' : 'aktif',
      photoUrl: safePhotoUrl,
      photoDataUrl: null, // validated separately with FORKI_IMPORT_MAX_PHOTO_CHARS
    };

    const validated = validateForkiMemberInput(candidate);
    if (!validated.ok || !validated.data) {
      skippedCount += 1;
      reasons.invalidOrMissing += 1;
      return;
    }

    const key = normalizeForkiMemberKey(validated.data.memberId);
    if (!key || seenKeys.has(key)) {
      skippedCount += 1;
      reasons.duplicateId += 1;
      return;
    }
    seenKeys.add(key);

    if (safePhoto || safePhotoUrl) {
      withPhotosCount += 1;
    }

    validMembers.push({
      ...validated.data,
      photoUrl: safePhotoUrl,
      photoDataUrl: safePhoto,
    });
  });

  if (validMembers.length === 0) {
    return {
      ok: false,
      error: 'Tidak ada data anggota valid yang ditemukan di dalam file JSON.',
      validMembers: [],
      withPhotosCount: 0,
      skippedCount,
      totalRawRows: rawList.length,
      skippedReasons: reasons,
    };
  }

  return {
    ok: true,
    sourceProjectId,
    sourceDatabaseId,
    exportedAt,
    validMembers,
    withPhotosCount,
    skippedCount,
    totalRawRows: rawList.length,
    skippedReasons: reasons,
  };
}

const DEFAULT_FORKI_MEMBERS_COLUMNS = [
  'member_key',
  'no_urut',
  'member_id',
  'name',
  'name_lower',
  'ttl',
  'address',
  'perguruan',
  'valid_until',
  'status',
  'has_photo',
  'photo_url',
  'created_by',
  'created_at',
  'updated_at',
];

const DEFAULT_FORKI_PHOTOS_COLUMNS = ['member_key', 'photo_data_url', 'updated_by', 'updated_at'];

function matchDollarQuoteTag(sql: string, index: number): string | null {
  if (sql[index] !== '$') return null;
  const sub = sql.slice(index, Math.min(sql.length, index + 32));
  const m = sub.match(/^\$[A-Za-z_0-9]*\$/);
  return m ? m[0] : null;
}

function splitSqlValuesList(tupleContent: string): string[] {
  const result: string[] = [];
  let current = '';
  let inSingle = false;
  let escapeNext = false;
  let dollarTag: string | null = null;

  for (let i = 0; i < tupleContent.length; i += 1) {
    const ch = tupleContent[i];
    if (dollarTag) {
      if (tupleContent.startsWith(dollarTag, i)) {
        current += dollarTag;
        i += dollarTag.length - 1;
        dollarTag = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (inSingle) {
      current += ch;
      if (escapeNext) {
        escapeNext = false;
        continue;
      }
      if (ch === '\\') {
        escapeNext = true;
        continue;
      }
      if (ch === "'") {
        if (tupleContent[i + 1] === "'") {
          current += "'";
          i += 1;
        } else {
          inSingle = false;
        }
      }
      continue;
    }

    if (ch === '$') {
      const tag = matchDollarQuoteTag(tupleContent, i);
      if (tag) {
        dollarTag = tag;
        current += tag;
        i += tag.length - 1;
        continue;
      }
    }
    if (ch === "'") {
      inSingle = true;
      current += ch;
      continue;
    }
    if (ch === ',') {
      result.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }

  if (current.trim() !== '' || tupleContent.trimEnd().endsWith(',')) {
    result.push(current.trim());
  }
  return result;
}

function parseSqlLiteral(raw: string): string | number | boolean | null {
  const trimmed = raw.trim();
  if (!trimmed || /^null$/i.test(trimmed)) return null;
  if (/^true$/i.test(trimmed)) return true;
  if (/^false$/i.test(trimmed)) return false;

  // PostgreSQL $tag$...$tag$ string literal
  const dollarTag = matchDollarQuoteTag(trimmed, 0);
  if (dollarTag && trimmed.length >= dollarTag.length * 2 && trimmed.endsWith(dollarTag)) {
    return trimmed.slice(dollarTag.length, -dollarTag.length);
  }

  // PostgreSQL E'...' or standard '...' string literal (with optional ::type cast stripped)
  const withoutCast = trimmed.replace(/::[A-Za-z0-9_.\s\[\]"]+$/i, '').trim();
  const isEscapeStr = /^[eE]'/.test(withoutCast);
  if ((isEscapeStr || withoutCast.startsWith("'")) && withoutCast.endsWith("'")) {
    const inner = withoutCast.slice(isEscapeStr ? 2 : 1, -1);
    const unquoted = inner.replace(/''/g, "'");
    if (!isEscapeStr) return unquoted;
    return unquoted
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, '\t')
      .replace(/\\'/g, "'")
      .replace(/\\\\/g, '\\');
  }

  if (/^-?\d+(\.\d+)?$/.test(withoutCast)) {
    return Number(withoutCast);
  }
  return withoutCast;
}

function extractSqlTuples(valuesBlock: string): string[][] {
  const tuples: string[][] = [];
  let inSingle = false;
  let escapeNext = false;
  let dollarTag: string | null = null;
  let depth = 0;
  let start = -1;

  for (let i = 0; i < valuesBlock.length; i += 1) {
    const ch = valuesBlock[i];
    if (dollarTag) {
      if (valuesBlock.startsWith(dollarTag, i)) {
        i += dollarTag.length - 1;
        dollarTag = null;
      }
      continue;
    }
    if (inSingle) {
      if (escapeNext) {
        escapeNext = false;
        continue;
      }
      if (ch === '\\') {
        escapeNext = true;
        continue;
      }
      if (ch === "'") {
        if (valuesBlock[i + 1] === "'") {
          i += 1;
        } else {
          inSingle = false;
        }
      }
      continue;
    }

    if (ch === '$') {
      const tag = matchDollarQuoteTag(valuesBlock, i);
      if (tag) {
        dollarTag = tag;
        i += tag.length - 1;
        continue;
      }
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    // Stop before trailing ON CONFLICT clause
    if (depth === 0 && (ch === 'O' || ch === 'o') && /^ON\s+CONFLICT\b/i.test(valuesBlock.slice(i, i + 20))) {
      break;
    }
    if (ch === '(') {
      if (depth === 0) start = i + 1;
      depth += 1;
      continue;
    }
    if (ch === ')') {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        tuples.push(splitSqlValuesList(valuesBlock.slice(start, i)));
        start = -1;
      }
      continue;
    }
    if (ch === ';' && depth === 0) {
      break;
    }
  }
  return tuples;
}

function findStatementEnd(sql: string, fromIndex: number): number {
  let inSingle = false;
  let escapeNext = false;
  let dollarTag: string | null = null;
  for (let i = fromIndex; i < sql.length; i += 1) {
    const ch = sql[i];
    if (dollarTag) {
      if (sql.startsWith(dollarTag, i)) {
        i += dollarTag.length - 1;
        dollarTag = null;
      }
      continue;
    }
    if (inSingle) {
      if (escapeNext) {
        escapeNext = false;
        continue;
      }
      if (ch === '\\') {
        escapeNext = true;
        continue;
      }
      if (ch === "'") {
        if (sql[i + 1] === "'") {
          i += 1;
        } else {
          inSingle = false;
        }
      }
      continue;
    }
    if (ch === '$') {
      const tag = matchDollarQuoteTag(sql, i);
      if (tag) {
        dollarTag = tag;
        i += tag.length - 1;
        continue;
      }
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === ';') return i;
  }
  return sql.length;
}

function unescapePgCopyField(raw: string): string | null {
  if (raw === '\\N') return null;
  return raw
    .replace(/\\t/g, '\t')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\\\/g, '\\');
}

function parseCopyBlocks(
  sql: string,
  membersRaw: Array<Record<string, unknown>>,
  photoMap: Map<string, string>,
  reasons: ForkiBackupSkipReasons
): void {
  const copyRe =
    /COPY\s+(?:["`]?(?:public)["`]?\s*\.\s*)?["`]?(forki_members|forki_member_photos)["`]?\s*(?:\(([^)]+)\))?\s+FROM\s+stdin\s*;[ \t]*\r?\n/gi;
  let match: RegExpExecArray | null;
  while ((match = copyRe.exec(sql)) !== null) {
    const tableName = match[1].toLowerCase();
    const cols = match[2]
      ? match[2].split(',').map((c) => c.trim().replace(/^["`]|["`]$/g, '').toLowerCase())
      : tableName === 'forki_member_photos'
        ? DEFAULT_FORKI_PHOTOS_COLUMNS
        : DEFAULT_FORKI_MEMBERS_COLUMNS;

    const dataStart = match.index + match[0].length;
    const lines = sql.slice(dataStart).split(/\r?\n/);
    let consumedLen = 0;

    for (const line of lines) {
      consumedLen += line.length + 1;
      if (line === '\\.' || line.trim() === '\\.') {
        break;
      }
      if (!line.trim()) continue;
      const parts = line.split('\t');
      const row: Record<string, unknown> = {};
      cols.forEach((col, i) => {
        if (i < parts.length) {
          row[col] = unescapePgCopyField(parts[i]);
        }
      });

      if (tableName === 'forki_member_photos') {
        const key = normalizeForkiMemberKey(String(row.member_key ?? row.memberkey ?? ''));
        const dataUrl =
          typeof row.photo_data_url === 'string'
            ? row.photo_data_url
            : typeof row.photodataurl === 'string'
              ? row.photodataurl
              : '';
        if (key && dataUrl.startsWith('data:image/')) {
          if (dataUrl.length <= FORKI_IMPORT_MAX_PHOTO_CHARS) {
            photoMap.set(key, dataUrl);
          } else {
            reasons.oversizedPhotoDropped += 1;
          }
        }
      } else {
        membersRaw.push(row);
      }
    }

    copyRe.lastIndex = Math.min(sql.length, dataStart + consumedLen);
  }
}

/**
 * Safely parses BOTH `INSERT INTO forki_members (...) VALUES (...);` (with or without column lists,
 * supporting `'...'`, `E'...'`, and `$$...$$` literals) AND `pg_dump` `COPY ... FROM stdin;` blocks
 * for `forki_members` and `forki_member_photos` purely in memory (never executes raw SQL).
 */
export function parseForkiSqlInsertDump(rawText: string): ParsedForkiBackupResult {
  const cleaned = stripUtf8Bom(rawText || '');
  if (!cleaned.trim()) {
    return {
      ok: false,
      error: 'File SQL kosong.',
      validMembers: [],
      withPhotosCount: 0,
      skippedCount: 0,
    };
  }

  const membersRaw: Array<Record<string, unknown>> = [];
  const photoMap = new Map<string, string>();
  const reasons = emptyReasons();

  // 1. Parse standard PostgreSQL COPY ... FROM stdin; blocks (from pg_dump / Supabase CLI)
  parseCopyBlocks(cleaned, membersRaw, photoMap, reasons);

  // 2. Parse INSERT INTO ... VALUES ... blocks (with optional column list)
  const insertRe =
    /INSERT\s+INTO\s+(?:["`]?(?:public)["`]?\s*\.\s*)?["`]?(forki_members|forki_member_photos)["`]?\s*(?:\(([^)]+)\))?\s*VALUES\s*/gi;

  let match: RegExpExecArray | null;
  while ((match = insertRe.exec(cleaned)) !== null) {
    const tableName = match[1].toLowerCase();
    const cols = match[2]
      ? match[2].split(',').map((c) => c.trim().replace(/^["`]|["`]$/g, '').toLowerCase())
      : tableName === 'forki_member_photos'
        ? DEFAULT_FORKI_PHOTOS_COLUMNS
        : DEFAULT_FORKI_MEMBERS_COLUMNS;

    const valuesStart = match.index + match[0].length;
    const stmtEnd = findStatementEnd(cleaned, valuesStart);
    const valuesBlock = cleaned.slice(valuesStart, stmtEnd);
    const tuples = extractSqlTuples(valuesBlock);

    for (const tuple of tuples) {
      if (tuple.length === 0) continue;
      const row: Record<string, unknown> = {};
      cols.forEach((col, i) => {
        if (i < tuple.length) {
          row[col] = parseSqlLiteral(tuple[i]);
        }
      });

      if (tableName === 'forki_member_photos') {
        const key = normalizeForkiMemberKey(String(row.member_key ?? row.memberkey ?? ''));
        const dataUrl =
          typeof row.photo_data_url === 'string'
            ? row.photo_data_url
            : typeof row.photodataurl === 'string'
              ? row.photodataurl
              : '';
        if (key && dataUrl.startsWith('data:image/')) {
          if (dataUrl.length <= FORKI_IMPORT_MAX_PHOTO_CHARS) {
            photoMap.set(key, dataUrl);
          } else {
            reasons.oversizedPhotoDropped += 1;
          }
        }
      } else {
        membersRaw.push(row);
      }
    }

    insertRe.lastIndex = Math.min(cleaned.length, stmtEnd + 1);
  }

  if (membersRaw.length === 0) {
    return {
      ok: false,
      error:
        'Tidak ditemukan data forki_members (INSERT INTO atau COPY FROM stdin) di dalam file .sql ini. Jika file ini hanya berisi struktur tabel (schema.sql), jalankan langsung di Supabase → SQL Editor.',
      validMembers: [],
      withPhotosCount: 0,
      skippedCount: 0,
    };
  }

  const seenKeys = new Set<string>();
  const validMembers: ForkiMemberInput[] = [];
  let withPhotosCount = 0;
  let skippedCount = 0;

  membersRaw.forEach((r, idx) => {
    const memberId = String(r.member_id ?? r.memberid ?? r.member_key ?? r.memberkey ?? '').trim();
    const explicitKey = normalizeForkiMemberKey(String(r.member_key ?? r.memberkey ?? memberId));
    const inlinePhoto =
      typeof r.photo_data_url === 'string'
        ? r.photo_data_url
        : typeof r.photodataurl === 'string'
          ? r.photodataurl
          : null;
    const mappedPhoto = (explicitKey && photoMap.get(explicitKey)) || inlinePhoto || null;
    let safePhoto: string | null = null;
    if (mappedPhoto && mappedPhoto.startsWith('data:image/')) {
      if (mappedPhoto.length <= FORKI_IMPORT_MAX_PHOTO_CHARS) {
        safePhoto = mappedPhoto;
      } else if (inlinePhoto) {
        reasons.oversizedPhotoDropped += 1;
      }
    }
    const safePhotoUrl = normalizeForkiPhotoUrl(r.photo_url ?? r.photourl);

    const candidate: ForkiMemberInput = {
      noUrut: normalizeNoUrut(r.no_urut ?? r.nourut, idx + 1),
      memberId,
      name: String(r.name ?? ''),
      ttl: String(r.ttl ?? ''),
      address: String(r.address ?? ''),
      perguruan: String(r.perguruan ?? ''),
      validUntil: String(r.valid_until ?? r.validuntil ?? DEFAULT_FORKI_VALID_UNTIL),
      status: String(r.status || '').toLowerCase() === 'nonaktif' ? 'nonaktif' : 'aktif',
      photoUrl: safePhotoUrl,
      photoDataUrl: null,
    };

    const validated = validateForkiMemberInput(candidate);
    if (!validated.ok || !validated.data) {
      skippedCount += 1;
      reasons.invalidOrMissing += 1;
      return;
    }

    const key = normalizeForkiMemberKey(validated.data.memberId);
    if (!key || seenKeys.has(key)) {
      skippedCount += 1;
      reasons.duplicateId += 1;
      return;
    }
    seenKeys.add(key);
    if (safePhoto || safePhotoUrl) withPhotosCount += 1;

    validMembers.push({
      ...validated.data,
      photoUrl: safePhotoUrl,
      photoDataUrl: safePhoto,
    });
  });

  if (validMembers.length === 0) {
    return {
      ok: false,
      error: 'Baris forki_members ditemukan, tetapi tidak ada data anggota yang valid.',
      validMembers: [],
      withPhotosCount: 0,
      skippedCount,
      totalRawRows: membersRaw.length,
      skippedReasons: reasons,
    };
  }

  return {
    ok: true,
    sourceDatabaseId: 'File Backup SQL (.sql)',
    validMembers,
    withPhotosCount,
    skippedCount,
    totalRawRows: membersRaw.length,
    skippedReasons: reasons,
  };
}
