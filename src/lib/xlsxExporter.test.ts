import test from 'node:test';
import assert from 'node:assert/strict';
import { buildForkiMembersXlsxBytes } from './xlsxExporter';
import { parseXlsxBuffer } from './spreadsheetParser';
import { mapForkiCsvRow } from './forkiMemberUtils';
import type { ForkiMember } from '../types';

const sampleMembers: ForkiMember[] = [
  {
    noUrut: 1,
    memberKey: 'A_2026120001',
    memberId: 'A.2026120001',
    name: 'ABID DAFFA PRADIPTA',
    nameLower: 'abid daffa pradipta',
    ttl: 'JEPARA, 16 MEI 2013',
    address: 'SENDANG KALINYAMATAN & JEPARA',
    perguruan: 'INKAI',
    validUntil: '30 DESEMBER 2028',
    status: 'aktif',
    hasPhoto: false,
    photoUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWx/view?usp=sharing',
    createdBy: 'admin',
    createdAt: null,
    updatedAt: null,
  },
  {
    noUrut: 2,
    memberKey: 'A_2026120002',
    memberId: 'A.2026120002',
    name: '=SUM(1,1) TEST & CO',
    nameLower: '=sum(1,1) test & co',
    ttl: 'JEPARA, 20 JULI 2020',
    address: 'JL. MAWAR INDAH NO. 23, JEPARA',
    perguruan: 'INKANAS',
    validUntil: '30 DESEMBER 2028',
    status: 'nonaktif',
    hasPhoto: false,
    photoUrl: 'javascript:alert(1)',
    createdBy: 'admin',
    createdAt: null,
    updatedAt: null,
  },
];

test('buildForkiMembersXlsxBytes produces a valid .xlsx workbook that round-trips via parseXlsxBuffer', async () => {
  const bytes = buildForkiMembersXlsxBytes(sampleMembers);
  // Valid ZIP magic header "PK\x03\x04"
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);

  const rows = await parseXlsxBuffer(bytes);
  assert.equal(rows.length, 2);

  const first = mapForkiCsvRow(rows[0], 0);
  assert.ok(first);
  assert.equal(first.noUrut, 1);
  assert.equal(first.memberId, 'A.2026120001');
  assert.equal(first.name, 'ABID DAFFA PRADIPTA');
  assert.equal(first.address, 'SENDANG KALINYAMATAN & JEPARA');
  assert.equal(
    first.photoUrl,
    'https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQrStUvWx&sz=w600'
  );

  // Unsafe javascript: URL is stripped cleanly and XML special characters are preserved
  const second = mapForkiCsvRow(rows[1], 1);
  assert.ok(second);
  assert.equal(second.memberId, 'A.2026120002');
  assert.equal(second.name, '=SUM(1,1) TEST & CO');
  assert.equal(second.photoUrl, undefined);

  // Confirm raw XML contains expected OpenXML styling & hyperlink structure
  const rawAscii = new TextDecoder('utf-8').decode(bytes);
  assert.ok(rawAscii.includes('<autoFilter ref="A3:G5"/>'));
  assert.ok(rawAscii.includes('Target="https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQrStUvWx&amp;sz=w600"'));
  assert.ok(!rawAscii.includes('javascript:alert'));
});

test('buildForkiMembersXlsxBytes handles empty member lists safely', async () => {
  const bytes = buildForkiMembersXlsxBytes([]);
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  const rows = await parseXlsxBuffer(bytes);
  assert.equal(rows.length, 0);
});
