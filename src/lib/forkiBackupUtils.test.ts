import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildForkiBackupPayload,
  chunkItemsByPayloadBudget,
  parseForkiBackupJson,
  parseForkiSqlInsertDump,
} from './forkiBackupUtils';
import type { ForkiMember } from '../types';

const sampleMember: ForkiMember = {
  noUrut: 1,
  memberKey: 'A_2026120001',
  memberId: 'A.2026120001',
  name: 'ABID DAFFA PRADIPTA',
  nameLower: 'abid daffa pradipta',
  ttl: 'JEPARA, 16 MEI 2013',
  address: 'SENDANG KALINYAMATAN JEPARA',
  perguruan: 'INKAI',
  validUntil: '30 DESEMBER 2028',
  status: 'aktif',
  hasPhoto: true,
  photoDataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
  createdBy: 'uid-1',
  createdAt: null,
  updatedAt: null,
};

test('buildForkiBackupPayload creates versioned backup and preserves valid photo data URL', () => {
  const payload = buildForkiBackupPayload([sampleMember], {
    projectId: 'proj-a',
    databaseId: 'db-a',
  });
  assert.equal(payload.app, 'Forki.JE');
  assert.equal(payload.version, 1);
  assert.equal(payload.totalMembers, 1);
  assert.equal(payload.sourceProjectId, 'proj-a');
  assert.equal(payload.members[0].photoDataUrl, sampleMember.photoDataUrl);
});

test('parseForkiBackupJson round-trips backup payload and deduplicates by memberKey', () => {
  const payload = buildForkiBackupPayload([sampleMember, sampleMember], {
    projectId: 'proj-a',
    databaseId: 'db-a',
  });
  const parsed = parseForkiBackupJson(JSON.stringify(payload));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.validMembers.length, 1);
  assert.equal(parsed.withPhotosCount, 1);
  assert.equal(parsed.skippedCount, 1);
  assert.equal(parsed.validMembers[0].memberId, 'A.2026120001');
  assert.equal(parsed.sourceProjectId, 'proj-a');
});

test('parseForkiBackupJson rejects invalid JSON and strips oversized or non-image photos', () => {
  const bad = parseForkiBackupJson('{broken');
  assert.equal(bad.ok, false);

  const oversized = parseForkiBackupJson(
    JSON.stringify({
      members: [
        {
          noUrut: 1,
          memberId: 'A.2026120002',
          name: 'TEST ATLET',
          photoDataUrl: 'https://evil.example/img.png',
        },
        {
          noUrut: 2,
          memberId: '',
          name: 'MISSING ID',
        },
      ],
    })
  );
  assert.equal(oversized.ok, true);
  assert.equal(oversized.validMembers.length, 1);
  assert.equal(oversized.withPhotosCount, 0);
  assert.equal(oversized.validMembers[0].photoDataUrl, null);
  assert.equal(oversized.skippedCount, 1);
});

test('buildForkiBackupPayload and parseForkiBackupJson preserve safe photoUrl and drop unsafe schemes', () => {
  const withLink: ForkiMember = {
    ...sampleMember,
    hasPhoto: false,
    photoDataUrl: null,
    photoUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWx/view?usp=sharing',
  };
  const payload = buildForkiBackupPayload([withLink], {
    projectId: 'proj-a',
    databaseId: 'db-a',
  });
  assert.equal(
    payload.members[0].photoUrl,
    'https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQrStUvWx&sz=w600'
  );

  const parsed = parseForkiBackupJson(JSON.stringify(payload));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.withPhotosCount, 1);
  assert.equal(
    parsed.validMembers[0].photoUrl,
    'https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQrStUvWx&sz=w600'
  );

  const unsafe = parseForkiBackupJson(
    JSON.stringify({
      members: [
        {
          noUrut: 1,
          memberId: 'A.2026120003',
          name: 'UNSAFE LINK',
          photoUrl: 'javascript:alert(1)',
        },
      ],
    })
  );
  assert.equal(unsafe.ok, true);
  assert.equal(unsafe.validMembers[0].photoUrl, '');
  assert.equal(unsafe.withPhotosCount, 0);
});

test('parseForkiBackupJson supports snake_case Supabase JSON exports', () => {
  const parsed = parseForkiBackupJson(
    JSON.stringify([
      {
        no_urut: 7,
        member_id: 'A.2026120007',
        name: 'RAKA PRATAMA',
        ttl: 'JEPARA, 1 MEI 2010',
        address: 'TAHUNAN JEPARA',
        perguruan: 'INKANAS',
        valid_until: '30 DESEMBER 2029',
        status: 'aktif',
        photo_data_url: 'data:image/png;base64,iVBORw0KGgo=',
      },
    ])
  );
  assert.equal(parsed.ok, true);
  assert.equal(parsed.validMembers.length, 1);
  assert.equal(parsed.withPhotosCount, 1);
  assert.equal(parsed.validMembers[0].noUrut, 7);
  assert.equal(parsed.validMembers[0].memberId, 'A.2026120007');
  assert.equal(parsed.validMembers[0].photoDataUrl, 'data:image/png;base64,iVBORw0KGgo=');
});

test('parseForkiSqlInsertDump parses multi-row INSERT statements and joins forki_member_photos', () => {
  const sql = `
    -- Export data
    INSERT INTO public.forki_members (member_key, no_urut, member_id, name, ttl, address, perguruan, valid_until, status, photo_url)
    VALUES
      ('A_2026120001', 1, 'A.2026120001', 'SYAFI''I PUTRA', 'JEPARA, 2 JUNI 2011', 'PECANGAAN, JEPARA', 'INKAI', '30 DESEMBER 2028', 'aktif', ''),
      ('A_2026120002', 2, 'A.2026120002', 'DEWI ANJANI', 'JEPARA, 3 JULI 2012', 'MLONGGO JEPARA', 'KUSHIN RYU', '30 DESEMBER 2028', 'nonaktif', 'https://example.com/dewi.jpg');

    INSERT INTO public.forki_member_photos (member_key, photo_data_url)
    VALUES ('A_2026120001', 'data:image/jpeg;base64,/9j/4AAQ=');
  `;
  const parsed = parseForkiSqlInsertDump(sql);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.validMembers.length, 2);
  assert.equal(parsed.withPhotosCount, 2);
  assert.equal(parsed.validMembers[0].name, "SYAFI'I PUTRA");
  assert.equal(parsed.validMembers[0].photoDataUrl, 'data:image/jpeg;base64,/9j/4AAQ=');
  assert.equal(parsed.validMembers[1].status, 'nonaktif');
  assert.equal(parsed.validMembers[1].photoUrl, 'https://example.com/dewi.jpg');
});

test('parseForkiSqlInsertDump rejects schema-only SQL without member INSERT rows', () => {
  const res = parseForkiSqlInsertDump('CREATE TABLE public.forki_members (id TEXT PRIMARY KEY);');
  assert.equal(res.ok, false);
  assert.match(res.error || '', /SQL Editor/i);
});

test('parseForkiSqlInsertDump parses pg_dump COPY FROM stdin blocks for members and photos', () => {
  const dump = [
    'COPY public.forki_members (member_key, no_urut, member_id, name, name_lower, ttl, address, perguruan, valid_until, status, has_photo, photo_url, created_by) FROM stdin;',
    'A_2026120010\t10\tA.2026120010\tBIMA SAKTI\tbima sakti\tJEPARA, 1 MEI 2012\tBANGSRI\tINKAI\t30 DESEMBER 2028\taktif\tt\t\tadmin',
    'A_2026120011\t11\tA.2026120011\tCITRA LESTARI\tcitra lestari\tJEPARA, 2 MEI 2012\tMLONGGO\tINKANAS\t30 DESEMBER 2028\taktif\tf\t\\N\tadmin',
    '\\.',
    'COPY public.forki_member_photos (member_key, photo_data_url) FROM stdin;',
    'A_2026120010\tdata:image/jpeg;base64,/9j/4AAQ=',
    '\\.',
  ].join('\n');

  const parsed = parseForkiSqlInsertDump(dump);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.validMembers.length, 2);
  assert.equal(parsed.withPhotosCount, 1);
  assert.equal(parsed.validMembers[0].name, 'BIMA SAKTI');
  assert.equal(parsed.validMembers[0].photoDataUrl, 'data:image/jpeg;base64,/9j/4AAQ=');
  assert.equal(parsed.validMembers[1].photoUrl, '');
});

test('parseForkiSqlInsertDump supports dollar-quoted strings and column-less INSERT statements', () => {
  const sql = `
    INSERT INTO public.forki_members VALUES
      ('A_2026120020', 20, 'A.2026120020', $$EKO PRASETYO$$, 'eko prasetio', 'JEPARA, 5 JUNI 2010', 'TAHUNAN', 'BKC', '30 DESEMBER 2028', 'aktif', true, '', 'admin');
    INSERT INTO public.forki_member_photos VALUES
      ('A_2026120020', $$data:image/png;base64,iVBORw0KGgo=$$, 'admin');
  `;
  const parsed = parseForkiSqlInsertDump(sql);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.validMembers.length, 1);
  assert.equal(parsed.withPhotosCount, 1);
  assert.equal(parsed.validMembers[0].photoDataUrl, 'data:image/png;base64,iVBORw0KGgo=');
});

test('parseForkiBackupJson supports alternate wrapper keys, separated photos, and reports skip reasons', () => {
  const raw = JSON.stringify({
    forki_members: [
      { no_urut: 1, member_id: 'A.2026120030', name: 'FARHAN HAKIM', perguruan: 'INKAI' },
      { no_urut: 2, member_id: 'A.2026120030', name: 'FARHAN DUPLIKAT', perguruan: 'INKAI' },
      { no_urut: 3, member_id: '', name: 'TANPA ID' },
    ],
    forki_member_photos: [
      { member_key: 'A_2026120030', photo_data_url: 'data:image/jpeg;base64,/9j/OK==' },
    ],
  });
  const parsed = parseForkiBackupJson(raw);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.totalRawRows, 3);
  assert.equal(parsed.validMembers.length, 1);
  assert.equal(parsed.withPhotosCount, 1);
  assert.equal(parsed.skippedCount, 2);
  assert.equal(parsed.skippedReasons?.duplicateId, 1);
  assert.equal(parsed.skippedReasons?.invalidOrMissing, 1);
});

test('chunkItemsByPayloadBudget isolates large-photo records into single-item chunks', () => {
  const items = [
    { id: 1, photo: 'x'.repeat(20_000) },
    { id: 2, photo: 'y'.repeat(1_000) },
    { id: 3, photo: 'z'.repeat(1_000) },
  ];
  const chunks = chunkItemsByPayloadBudget(items, { maxItems: 25, maxChars: 15_000 });
  assert.equal(chunks.length, 2);
  assert.deepEqual(chunks[0].map((i) => i.id), [1]);
  assert.deepEqual(chunks[1].map((i) => i.id), [2, 3]);
});
