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
    const memberId = String(r.memberId ?? r.noRegestrasi ?? r.id ?? '').trim();
    const name = String(r.name ?? r.nama ?? '').trim();
    const rawPhoto = typeof r.photoDataUrl === 'string' ? r.photoDataUrl : null;
    const safePhoto =
      rawPhoto && rawPhoto.startsWith('data:image/') && rawPhoto.length <= FORKI_MAX_PHOTO_CHARS
        ? rawPhoto
        : null;
    const safePhotoUrl = normalizeForkiPhotoUrl(r.photoUrl ?? r.linkFoto ?? r.fotoUrl);

    const candidate: ForkiMemberInput = {
      noUrut: normalizeNoUrut(r.noUrut, idx + 1),
      memberId,
      name,
      ttl: String(r.ttl ?? ''),
      address: String(r.address ?? r.alamat ?? ''),
      perguruan: String(r.perguruan ?? ''),
      validUntil: String(r.validUntil ?? DEFAULT_FORKI_VALID_UNTIL),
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
