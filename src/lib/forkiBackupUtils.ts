import type { ForkiMember, ForkiMemberInput } from '../types';
import {
  DEFAULT_FORKI_VALID_UNTIL,
  FORKI_MAX_PHOTO_CHARS,
  normalizeForkiMemberKey,
  normalizeForkiPhotoUrl,
  normalizeNoUrut,
  validateForkiMemberInput,
} from './forkiMemberUtils';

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

export interface ParsedForkiBackupResult {
  ok: boolean;
  error?: string;
  sourceProjectId?: string;
  sourceDatabaseId?: string;
  exportedAt?: string;
  validMembers: ForkiMemberInput[];
  withPhotosCount: number;
  skippedCount: number;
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

/**
 * Safely parse and validate a Forki.JE JSON database backup file (or raw member array).
 * Enforces every schema boundary and deduplicates by normalized memberKey.
 */
export function parseForkiBackupJson(rawText: string): ParsedForkiBackupResult {
  if (!rawText || !rawText.trim()) {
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
    parsed = JSON.parse(rawText);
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

  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.members)) {
      rawList = obj.members;
      sourceProjectId = typeof obj.sourceProjectId === 'string' ? obj.sourceProjectId : undefined;
      sourceDatabaseId = typeof obj.sourceDatabaseId === 'string' ? obj.sourceDatabaseId : undefined;
      exportedAt = typeof obj.exportedAt === 'string' ? obj.exportedAt : undefined;
    }
  }

  if (!rawList) {
    return {
      ok: false,
      error: 'Struktur backup tidak dikenali. Pastikan file JSON memiliki array "members".',
      validMembers: [],
      withPhotosCount: 0,
      skippedCount: 0,
    };
  }

  const seenKeys = new Set<string>();
  const validMembers: ForkiMemberInput[] = [];
  let withPhotosCount = 0;
  let skippedCount = 0;

  rawList.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') {
      skippedCount += 1;
      return;
    }
    const r = entry as Record<string, unknown>;
    const memberId = String(r.memberId ?? r.member_id ?? r.noRegestrasi ?? r.id ?? '').trim();
    const name = String(r.name ?? r.nama ?? '').trim();
    const rawPhoto =
      typeof r.photoDataUrl === 'string'
        ? r.photoDataUrl
        : typeof r.photo_data_url === 'string'
          ? r.photo_data_url
          : null;
    const safePhoto =
      rawPhoto && rawPhoto.startsWith('data:image/') && rawPhoto.length <= FORKI_MAX_PHOTO_CHARS
        ? rawPhoto
        : null;
    const safePhotoUrl = normalizeForkiPhotoUrl(r.photoUrl ?? r.photo_url ?? r.linkFoto ?? r.fotoUrl);

    const candidate: ForkiMemberInput = {
      noUrut: normalizeNoUrut(r.noUrut ?? r.no_urut, idx + 1),
      memberId,
      name,
      ttl: String(r.ttl ?? ''),
      address: String(r.address ?? r.alamat ?? ''),
      perguruan: String(r.perguruan ?? ''),
      validUntil: String(r.validUntil ?? r.valid_until ?? DEFAULT_FORKI_VALID_UNTIL),
      status: r.status === 'nonaktif' ? 'nonaktif' : 'aktif',
      photoUrl: safePhotoUrl,
      photoDataUrl: safePhoto,
    };

    const validated = validateForkiMemberInput(candidate);
    if (!validated.ok || !validated.data) {
      skippedCount += 1;
      return;
    }

    const key = normalizeForkiMemberKey(validated.data.memberId);
    if (!key || seenKeys.has(key)) {
      skippedCount += 1;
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
  };
}

function splitSqlValuesList(tupleContent: string): string[] {
  const result: string[] = [];
  let current = '';
  let inSingle = false;
  let escapeNext = false;

  for (let i = 0; i < tupleContent.length; i += 1) {
    const ch = tupleContent[i];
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

  // PostgreSQL E'...' or standard '...' string literal
  const isEscapeStr = /^[eE]'/.test(trimmed);
  if ((isEscapeStr || trimmed.startsWith("'")) && trimmed.endsWith("'")) {
    const inner = trimmed.slice(isEscapeStr ? 2 : 1, -1);
    const unquoted = inner.replace(/''/g, "'");
    if (!isEscapeStr) return unquoted;
    return unquoted
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, '\t')
      .replace(/\\'/g, "'")
      .replace(/\\\\/g, '\\');
  }

  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return Number(trimmed);
  }
  return trimmed;
}

function extractSqlTuples(valuesBlock: string): string[][] {
  const tuples: string[][] = [];
  let inSingle = false;
  let escapeNext = false;
  let depth = 0;
  let start = -1;

  for (let i = 0; i < valuesBlock.length; i += 1) {
    const ch = valuesBlock[i];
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

    if (ch === "'") {
      inSingle = true;
      continue;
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
  for (let i = fromIndex; i < sql.length; i += 1) {
    const ch = sql[i];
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
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === ';') return i;
  }
  return sql.length;
}

/**
 * Safely parses `INSERT INTO forki_members (...) VALUES (...);` and
 * `INSERT INTO forki_member_photos (...) VALUES (...);` statements from a `.sql` backup file
 * purely in memory (never executes raw SQL against the database).
 */
export function parseForkiSqlInsertDump(rawText: string): ParsedForkiBackupResult {
  if (!rawText || !rawText.trim()) {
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
  const insertRe =
    /INSERT\s+INTO\s+(?:["`]?(?:public)["`]?\s*\.\s*)?["`]?(forki_members|forki_member_photos)["`]?\s*\(([^)]+)\)\s*VALUES\s*/gi;

  let match: RegExpExecArray | null;
  while ((match = insertRe.exec(rawText)) !== null) {
    const tableName = match[1].toLowerCase();
    const cols = match[2]
      .split(',')
      .map((c) => c.trim().replace(/^["`]|["`]$/g, '').toLowerCase());
    const valuesStart = match.index + match[0].length;
    const stmtEnd = findStatementEnd(rawText, valuesStart);
    const valuesBlock = rawText.slice(valuesStart, stmtEnd);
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
        if (key && dataUrl.startsWith('data:image/') && dataUrl.length <= FORKI_MAX_PHOTO_CHARS) {
          photoMap.set(key, dataUrl);
        }
      } else {
        membersRaw.push(row);
      }
    }

    insertRe.lastIndex = Math.min(rawText.length, stmtEnd + 1);
  }

  if (membersRaw.length === 0) {
    return {
      ok: false,
      error:
        'Tidak ditemukan perintah INSERT INTO forki_members di dalam file .sql ini. Jika file ini berisi struktur tabel (schema.sql), jalankan langsung di Supabase → SQL Editor.',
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
    const memberId = String(r.member_id ?? r.memberid ?? '').trim();
    const explicitKey = normalizeForkiMemberKey(String(r.member_key ?? r.memberkey ?? memberId));
    const inlinePhoto =
      typeof r.photo_data_url === 'string'
        ? r.photo_data_url
        : typeof r.photodataurl === 'string'
          ? r.photodataurl
          : null;
    const mappedPhoto = (explicitKey && photoMap.get(explicitKey)) || inlinePhoto || null;
    const safePhoto =
      mappedPhoto && mappedPhoto.startsWith('data:image/') && mappedPhoto.length <= FORKI_MAX_PHOTO_CHARS
        ? mappedPhoto
        : null;
    const safePhotoUrl = normalizeForkiPhotoUrl(r.photo_url ?? r.photourl);

    const candidate: ForkiMemberInput = {
      noUrut: normalizeNoUrut(r.no_urut ?? r.nourut, idx + 1),
      memberId,
      name: String(r.name ?? ''),
      ttl: String(r.ttl ?? ''),
      address: String(r.address ?? ''),
      perguruan: String(r.perguruan ?? ''),
      validUntil: String(r.valid_until ?? r.validuntil ?? DEFAULT_FORKI_VALID_UNTIL),
      status: r.status === 'nonaktif' ? 'nonaktif' : 'aktif',
      photoUrl: safePhotoUrl,
      photoDataUrl: safePhoto,
    };

    const validated = validateForkiMemberInput(candidate);
    if (!validated.ok || !validated.data) {
      skippedCount += 1;
      return;
    }

    const key = normalizeForkiMemberKey(validated.data.memberId);
    if (!key || seenKeys.has(key)) {
      skippedCount += 1;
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
    };
  }

  return {
    ok: true,
    sourceDatabaseId: 'File Backup SQL (.sql)',
    validMembers,
    withPhotosCount,
    skippedCount,
  };
}
