import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import Papa from 'papaparse';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { CsvForkiMemberInput, ForkiMember, ForkiMemberInput } from '../types';
import {
  DEFAULT_FORKI_VALID_UNTIL,
  FORKI_EXPORT_HEADERS,
  normalizeForkiMemberKey,
  normalizeNoUrut,
  SAMPLE_FORKI_MEMBERS,
  validateForkiMemberInput,
} from './forkiMemberUtils';

export const FORKI_MEMBERS_COLLECTION = 'forkiMembers';
export const FORKI_MEMBER_PHOTOS_COLLECTION = 'forkiMemberPhotos';

function toDate(val: unknown): Date | null {
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return null;
}

function mapForkiMemberDoc(id: string, data: Record<string, unknown>): ForkiMember {
  return {
    noUrut: normalizeNoUrut(data.noUrut, 0),
    memberKey: String(data.memberKey || id),
    memberId: String(data.memberId || id),
    name: String(data.name || 'TANPA NAMA').toUpperCase(),
    nameLower: String(data.nameLower || '').toLowerCase(),
    ttl: String(data.ttl || ''),
    address: String(data.address || ''),
    perguruan: String(data.perguruan || ''),
    validUntil: String(data.validUntil || DEFAULT_FORKI_VALID_UNTIL),
    status: data.status === 'nonaktif' ? 'nonaktif' : 'aktif',
    hasPhoto: Boolean(data.hasPhoto),
    createdBy: String(data.createdBy || ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function sortByNoUrut(items: ForkiMember[]): ForkiMember[] {
  return [...items].sort((a, b) => {
    const aNo = a.noUrut > 0 ? a.noUrut : Number.MAX_SAFE_INTEGER;
    const bNo = b.noUrut > 0 ? b.noUrut : Number.MAX_SAFE_INTEGER;
    if (aNo !== bNo) return aNo - bNo;
    return a.nameLower.localeCompare(b.nameLower);
  });
}

/**
 * Public single-document lookup by exact No. Regestrasi / Kode ID (e.g. "A.2026120001").
 * Also loads the separated compressed photo document if `hasPhoto` is true.
 */
export async function lookupForkiMemberById(rawId: string): Promise<ForkiMember | null> {
  const memberKey = normalizeForkiMemberKey(rawId);
  if (!memberKey) return null;
  const path = `${FORKI_MEMBERS_COLLECTION}/${memberKey}`;
  try {
    const snap = await getDoc(doc(db, FORKI_MEMBERS_COLLECTION, memberKey));
    if (!snap.exists()) return null;
    const member = mapForkiMemberDoc(snap.id, snap.data() as Record<string, unknown>);
    if (member.hasPhoto) {
      member.photoDataUrl = await loadForkiMemberPhoto(memberKey).catch(() => null);
    } else {
      member.photoDataUrl = null;
    }
    return member;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function loadForkiMemberPhoto(memberKey: string): Promise<string | null> {
  const key = normalizeForkiMemberKey(memberKey);
  if (!key) return null;
  const path = `${FORKI_MEMBER_PHOTOS_COLLECTION}/${key}`;
  try {
    const snap = await getDoc(doc(db, FORKI_MEMBER_PHOTOS_COLLECTION, key));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return typeof data.photoDataUrl === 'string' && data.photoDataUrl ? data.photoDataUrl : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchForkiMembersCount(): Promise<number> {
  try {
    const snap = await getCountFromServer(collection(db, FORKI_MEMBERS_COLLECTION));
    return snap.data().count;
  } catch {
    return 0;
  }
}

export async function fetchForkiMembersPage(options: {
  pageSize?: number;
  cursor?: QueryDocumentSnapshot | null;
  statusFilter?: 'all' | 'aktif' | 'nonaktif';
}): Promise<{
  items: ForkiMember[];
  lastDoc: QueryDocumentSnapshot | null;
  hasMore: boolean;
}> {
  const pageSize = Math.min(Math.max(options.pageSize ?? 50, 1), 100);
  const path = FORKI_MEMBERS_COLLECTION;
  try {
    const constraints: QueryConstraint[] = [];
    if (options.statusFilter === 'aktif' || options.statusFilter === 'nonaktif') {
      constraints.push(where('status', '==', options.statusFilter));
    }
    constraints.push(orderBy('nameLower', 'asc'), orderBy(documentId(), 'asc'));
    if (options.cursor) {
      constraints.push(startAfter(options.cursor));
    }
    constraints.push(limit(pageSize + 1));

    const snap: QuerySnapshot = await getDocs(query(collection(db, path), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const slice = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    const mapped = slice.map((d) => mapForkiMemberDoc(d.id, d.data() as Record<string, unknown>));
    return {
      items: sortByNoUrut(mapped),
      lastDoc: slice.length ? slice[slice.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function searchForkiMembersByName(prefix: string): Promise<ForkiMember[]> {
  const cleaned = prefix.trim().toLowerCase();
  if (!cleaned) return [];
  const path = FORKI_MEMBERS_COLLECTION;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('nameLower', '>=', cleaned),
        where('nameLower', '<=', `${cleaned}\uf8ff`),
        orderBy('nameLower', 'asc'),
        limit(30)
      )
    );
    return sortByNoUrut(
      snap.docs.map((d) => mapForkiMemberDoc(d.id, d.data() as Record<string, unknown>))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertForkiMember(input: ForkiMemberInput): Promise<ForkiMember> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Silakan masuk sebagai Admin terlebih dahulu.');
  }

  const validated = validateForkiMemberInput(input);
  if (!validated.ok || !validated.data) {
    throw new Error(validated.error || 'Data atlet tidak valid.');
  }

  const fields = validated.data;
  const memberRef = doc(db, FORKI_MEMBERS_COLLECTION, fields.memberKey);
  const photoRef = doc(db, FORKI_MEMBER_PHOTOS_COLLECTION, fields.memberKey);
  const path = `${FORKI_MEMBERS_COLLECTION}/${fields.memberKey}`;

  try {
    const existingSnap = await getDoc(memberRef);
    const hasNewPhoto = Boolean(input.photoDataUrl && input.photoDataUrl.length > 0);
    const removePhoto = Boolean(input.removePhoto);
    const prevHasPhoto = existingSnap.exists() ? Boolean(existingSnap.data().hasPhoto) : false;
    const nextHasPhoto = hasNewPhoto ? true : removePhoto ? false : prevHasPhoto;

    if (existingSnap.exists()) {
      await updateDoc(memberRef, {
        noUrut: fields.noUrut,
        memberId: fields.memberId,
        name: fields.name,
        nameLower: fields.nameLower,
        ttl: fields.ttl,
        address: fields.address,
        perguruan: fields.perguruan,
        validUntil: fields.validUntil,
        status: fields.status,
        hasPhoto: nextHasPhoto,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(memberRef, {
        noUrut: fields.noUrut,
        memberKey: fields.memberKey,
        memberId: fields.memberId,
        name: fields.name,
        nameLower: fields.nameLower,
        ttl: fields.ttl,
        address: fields.address,
        perguruan: fields.perguruan,
        validUntil: fields.validUntil,
        status: fields.status,
        hasPhoto: hasNewPhoto,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (hasNewPhoto && input.photoDataUrl) {
      await setDoc(photoRef, {
        memberKey: fields.memberKey,
        photoDataUrl: input.photoDataUrl,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } else if (removePhoto) {
      await deleteDoc(photoRef).catch(() => undefined);
    }

    return {
      ...fields,
      hasPhoto: nextHasPhoto,
      createdBy: existingSnap.exists() ? String(existingSnap.data().createdBy || uid) : uid,
      createdAt: existingSnap.exists() ? toDate(existingSnap.data().createdAt) : new Date(),
      updatedAt: new Date(),
      photoDataUrl: hasNewPhoto ? input.photoDataUrl || null : removePhoto ? null : undefined,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteForkiMember(memberKey: string): Promise<void> {
  const key = normalizeForkiMemberKey(memberKey);
  if (!key) return;
  const path = `${FORKI_MEMBERS_COLLECTION}/${key}`;
  try {
    await deleteDoc(doc(db, FORKI_MEMBER_PHOTOS_COLLECTION, key)).catch(() => undefined);
    await deleteDoc(doc(db, FORKI_MEMBERS_COLLECTION, key));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function importForkiMembersBatch(
  rows: CsvForkiMemberInput[],
  onProgress?: (done: number, total: number) => void
): Promise<{ imported: number; skipped: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Silakan masuk sebagai Admin terlebih dahulu.');
  }

  let imported = 0;
  let skipped = 0;
  const validRows = [];

  for (let idx = 0; idx < rows.length; idx += 1) {
    const row = rows[idx];
    const res = validateForkiMemberInput({
      ...row,
      noUrut: row.noUrut && row.noUrut > 0 ? row.noUrut : idx + 1,
    });
    if (res.ok && res.data) {
      validRows.push(res.data);
    } else {
      skipped += 1;
    }
  }

  const chunkSize = 120;
  for (let i = 0; i < validRows.length; i += chunkSize) {
    const chunk = validRows.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const item of chunk) {
      const ref = doc(db, FORKI_MEMBERS_COLLECTION, item.memberKey);
      batch.set(ref, {
        noUrut: item.noUrut,
        memberKey: item.memberKey,
        memberId: item.memberId,
        name: item.name,
        nameLower: item.nameLower,
        ttl: item.ttl,
        address: item.address,
        perguruan: item.perguruan,
        validUntil: item.validUntil,
        status: item.status,
        hasPhoto: false,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      imported += chunk.length;
      onProgress?.(Math.min(i + chunk.length, validRows.length), validRows.length);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, FORKI_MEMBERS_COLLECTION);
    }
  }

  return { imported, skipped };
}

export async function seedSampleForkiMembers(): Promise<{ imported: number; skipped: number }> {
  return importForkiMembersBatch(SAMPLE_FORKI_MEMBERS);
}

/**
 * Generate a downloadable blank CSV template using the exact 6-column structure.
 */
export function buildForkiTemplateCsv(): string {
  return Papa.unparse({
    fields: [...FORKI_EXPORT_HEADERS],
    data: [
      [1, 'RAFAEL AGHAYEV', 'JEPARA, 3 NOVEMBER 2000', 'BANGSRI, RT 002 RW 017', 'INKAI', 'A.2026120001'],
    ],
  });
}

/**
 * Fetch up to `maxDocs` Forki.JE athlete records sorted by No. Urut
 * for accurate Per Perguruan and Per Kecamatan breakdowns.
 */
export async function fetchAllForkiMembers(maxDocs = 500): Promise<ForkiMember[]> {
  const path = FORKI_MEMBERS_COLLECTION;
  const members: ForkiMember[] = [];
  let cursor: QueryDocumentSnapshot | null = null;
  let hasMore = true;

  try {
    while (hasMore && members.length < maxDocs) {
      const batchLimit = Math.min(500, maxDocs - members.length);
      const constraints: QueryConstraint[] = [
        orderBy('nameLower', 'asc'),
        orderBy(documentId(), 'asc'),
      ];
      if (cursor) {
        constraints.push(startAfter(cursor));
      }
      constraints.push(limit(batchLimit));
      const snap: QuerySnapshot = await getDocs(query(collection(db, path), ...constraints));
      for (const d of snap.docs) {
        members.push(mapForkiMemberDoc(d.id, d.data() as Record<string, unknown>));
      }
      hasMore = snap.docs.length === batchLimit;
      cursor = snap.docs.length ? snap.docs[snap.docs.length - 1] : null;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }

  return sortByNoUrut(members);
}

/**
 * Export all (or filtered) Forki.JE athlete records with the exact 6-column structure sorted by No. Urut.
 */
export async function exportForkiMembersCsv(subset?: ForkiMember[]): Promise<string> {
  const members = subset ? sortByNoUrut(subset) : await fetchAllForkiMembers(2000);
  return Papa.unparse({
    fields: [...FORKI_EXPORT_HEADERS],
    data: members.map((m, idx) => [
      m.noUrut > 0 ? m.noUrut : idx + 1,
      m.name.toUpperCase(),
      m.ttl,
      m.address,
      m.perguruan,
      m.memberId,
    ]),
  });
}
