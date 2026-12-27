import test from 'node:test';
import assert from 'node:assert/strict';
import { buildForkiBackupPayload, parseForkiBackupJson } from './forkiBackupUtils';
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
