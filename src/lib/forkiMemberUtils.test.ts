import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FORKI_VALID_UNTIL,
  FORKI_EXPORT_HEADERS,
  extractKecamatan,
  groupItemsByLabel,
  mapForkiCsvRow,
  normalizeForkiMemberDisplayId,
  normalizeForkiMemberKey,
  normalizeNoUrut,
  SAMPLE_FORKI_MEMBERS,
  validateForkiMemberInput,
} from './forkiMemberUtils';

test('normalizeForkiMemberKey converts dot registration IDs to safe uppercase keys', () => {
  assert.equal(normalizeForkiMemberKey('A.2026120001'), 'A_2026120001');
  assert.equal(normalizeForkiMemberKey('  a.2026120030  '), 'A_2026120030');
  assert.equal(normalizeForkiMemberKey(''), '');
});

test('normalizeForkiMemberDisplayId preserves dot and strips spaces', () => {
  assert.equal(normalizeForkiMemberDisplayId('  a.2026120015 '), 'A.2026120015');
});

test('normalizeNoUrut parses integers and falls back cleanly', () => {
  assert.equal(normalizeNoUrut('12'), 12);
  assert.equal(normalizeNoUrut('No. 7'), 7);
  assert.equal(normalizeNoUrut('', 5), 5);
});

test('FORKI_EXPORT_HEADERS matches exact 6-column user specification', () => {
  assert.deepEqual([...FORKI_EXPORT_HEADERS], [
    'No. Urut',
    'NAMA ATLET',
    'TEMPAT, TANGGAL LAHIR',
    'ALAMAT',
    'PERGURUAN',
    'No. Regestrasi',
  ]);
});

test('mapForkiCsvRow parses exact multi-line Excel headers including No. Regestrasi typo', () => {
  const row = {
    'No. Urut': '1',
    'NAMA ATLET (Diisi dengan huruf Kapital)\nContoh : RAFAEL AGHAYEV': 'abid daffa pradipta',
    'TEMPAT, TANGGAL LAHIR\nContoh : Jepara, 3  November 2000': 'JEPARA, 16 MEI 2013',
    ALAMAT: '  SENDANG KALINYAMATAN JEPARA  ',
    PERGURUAN: 'inkai',
    'No. Regestrasi': 'A.2026120001',
  };

  assert.deepEqual(mapForkiCsvRow(row, 0), {
    noUrut: 1,
    memberId: 'A.2026120001',
    name: 'ABID DAFFA PRADIPTA',
    ttl: 'JEPARA, 16 MEI 2013',
    address: 'SENDANG KALINYAMATAN JEPARA',
    perguruan: 'INKAI',
    validUntil: DEFAULT_FORKI_VALID_UNTIL,
    status: 'aktif',
  });
});

test('mapForkiCsvRow also accepts No. Registrasi spelling', () => {
  const mapped = mapForkiCsvRow({
    'No. Urut': '30',
    'NAMA ATLET': 'ANINDYA DANU PUTRA',
    'TEMPAT, TANGGAL LAHIR': 'JEPARA, 28 JULI 2010',
    ALAMAT: 'BONDO RT 03 RW 03',
    PERGURUAN: 'INKAI',
    'No. Registrasi': 'A.2026120030',
  });
  assert.equal(mapped?.memberId, 'A.2026120030');
  assert.equal(mapped?.noUrut, 30);
});

test('SAMPLE_FORKI_MEMBERS has 30 unique athlete records matching validation schema', () => {
  assert.equal(SAMPLE_FORKI_MEMBERS.length, 30);
  const seenKeys = new Set<string>();
  for (const row of SAMPLE_FORKI_MEMBERS) {
    const res = validateForkiMemberInput(row);
    assert.equal(res.ok, true, `Row ${row.noUrut} failed validation: ${res.error}`);
    assert.ok(res.data);
    assert.equal(seenKeys.has(res.data.memberKey), false, `Duplicate key ${res.data.memberKey}`);
    seenKeys.add(res.data.memberKey);
  }
});

test('extractKecamatan accurately identifies Jepara kecamatan from athlete addresses', () => {
  assert.equal(extractKecamatan('SENDANG KALINYAMATAN JEPARA'), 'KALINYAMATAN');
  assert.equal(extractKecamatan('KELET KELING JEPARA'), 'KELING');
  assert.equal(
    extractKecamatan('DS.GELANG, RT 01 RW 02. KEC.KELING, KAB.JEPARA.JAWA TENGAH'),
    'KELING'
  );
  assert.equal(
    extractKecamatan('BRANTAK SEKARJATI RT 007 RW 001 KEC. WELAHAN KAB.JEPARA'),
    'WELAHAN'
  );
  assert.equal(extractKecamatan('BAWU 3/1 BATEALIT JEPARA'), 'BATEALIT');
  assert.equal(extractKecamatan('MANTINGAN'), 'TAHUNAN');
  assert.equal(extractKecamatan('KERSO, RT.10 RW.01'), 'KEDUNG');
  assert.equal(extractKecamatan('BONDO RT 03 RW 03'), 'BANGSRI');
  assert.equal(extractKecamatan('POTROYUDAN JEPARA, RT 002, RW 001 JEPARA'), 'JEPARA');
  assert.equal(extractKecamatan(''), 'BELUM DIISI');
});

test('groupItemsByLabel groups athletes by perguruan and kecamatan sorted by count', () => {
  const byPerguruan = groupItemsByLabel(SAMPLE_FORKI_MEMBERS, (m) => m.perguruan);
  assert.equal(byPerguruan[0].label, 'INKAI');
  assert.equal(byPerguruan.reduce((acc, g) => acc + g.count, 0), 30);

  const byKec = groupItemsByLabel(SAMPLE_FORKI_MEMBERS, (m) => extractKecamatan(m.address));
  assert.ok(byKec.some((b) => b.label === 'BANGSRI'));
  assert.ok(byKec.some((b) => b.label === 'KELING'));
  assert.equal(byKec.reduce((acc, g) => acc + g.count, 0), 30);
});
