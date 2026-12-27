import assert from 'node:assert/strict';
import test from 'node:test';
import type { ForkiMember } from '../types';
import {
  buildForkiRecapSummary,
  escapeReportText,
  sortMembersForReport,
} from './forkiReportSummary.ts';

function makeMember(partial: Partial<ForkiMember> & { memberKey: string; memberId: string; name: string }): ForkiMember {
  return {
    noUrut: 1,
    nameLower: partial.name.toLowerCase(),
    ttl: 'JEPARA, 1 JANUARI 2012',
    address: 'BANGSRI, RT 001 RW 002',
    perguruan: 'INKAI',
    validUntil: '30 DESEMBER 2028',
    status: 'aktif',
    hasPhoto: false,
    createdBy: 'admin',
    createdAt: null,
    updatedAt: null,
    ...partial,
  };
}

test('buildForkiRecapSummary aggregates counts, perguruan, and kecamatan accurately', () => {
  const members = [
    makeMember({ memberKey: 'A_1', memberId: 'A.1', name: 'ATLET A', noUrut: 1, perguruan: 'INKAI', address: 'BANGSRI RT 01', status: 'aktif', hasPhoto: true }),
    makeMember({ memberKey: 'A_2', memberId: 'A.2', name: 'ATLET B', noUrut: 2, perguruan: 'inkai', address: 'MLONGGO RT 02', status: 'nonaktif', hasPhoto: false }),
    makeMember({ memberKey: 'A_3', memberId: 'A.3', name: 'ATLET C', noUrut: 3, perguruan: 'INKANAS', address: 'BANGSRI RT 03', status: 'aktif', hasPhoto: true }),
  ];

  const summary = buildForkiRecapSummary(members);
  assert.equal(summary.total, 3);
  assert.equal(summary.active, 2);
  assert.equal(summary.inactive, 1);
  assert.equal(summary.withPhoto, 2);
  assert.equal(summary.withoutPhoto, 1);
  assert.equal(summary.photoPct, 67);
  assert.equal(summary.perguruanRows[0].label, 'INKAI');
  assert.equal(summary.perguruanRows[0].total, 2);
  assert.equal(summary.kecamatanRows[0].label, 'BANGSRI');
  assert.equal(summary.kecamatanRows[0].total, 2);
});

test('sortMembersForReport orders by positive noUrut then name', () => {
  const members = [
    makeMember({ memberKey: 'A_3', memberId: 'A.3', name: 'ZACK', noUrut: 0 }),
    makeMember({ memberKey: 'A_2', memberId: 'A.2', name: 'BUDI', noUrut: 2 }),
    makeMember({ memberKey: 'A_1', memberId: 'A.1', name: 'ANDI', noUrut: 1 }),
  ];
  const sorted = sortMembersForReport(members);
  assert.deepEqual(sorted.map((m) => m.memberId), ['A.1', 'A.2', 'A.3']);
});

test('escapeReportText neutralizes HTML special characters', () => {
  assert.equal(
    escapeReportText('<script>"alert(\'x\')" & test</script>'),
    '&lt;script&gt;&quot;alert(&#39;x&#39;)&quot; &amp; test&lt;/script&gt;'
  );
});
