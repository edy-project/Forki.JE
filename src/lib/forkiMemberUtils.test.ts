import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSequentialNoUrutUpdates,
  DEFAULT_FORKI_VALID_UNTIL,
  FORKI_EXPORT_HEADERS,
  extractKecamatan,
  groupItemsByLabel,
  isLikelyTenMultipliedSequence,
  mapForkiCsvRow,
  memberHasAnyPhoto,
  normalizeForkiMemberDisplayId,
  normalizeForkiMemberKey,
  normalizeForkiPhotoUrl,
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

test('normalizeNoUrut parses integers, Excel floats, thousands, labels, and rejects IDs', () => {
  assert.equal(normalizeNoUrut('12'), 12);
  assert.equal(normalizeNoUrut('007'), 7);
  assert.equal(normalizeNoUrut('No. 7'), 7);
  assert.equal(normalizeNoUrut('#15'), 15);
  assert.equal(normalizeNoUrut('8.'), 8);
  assert.equal(normalizeNoUrut('1.0'), 1);
  assert.equal(normalizeNoUrut('2.00'), 2);
  assert.equal(normalizeNoUrut('10,0'), 10);
  assert.equal(normalizeNoUrut('1.000'), 1000);
  assert.equal(normalizeNoUrut('1,250'), 1250);
  assert.equal(normalizeNoUrut('1.2e1'), 12);
  assert.equal(normalizeNoUrut(25.0), 25);
  assert.equal(normalizeNoUrut('A.2026120001', 3), 3);
  assert.equal(normalizeNoUrut('', 5), 5);
});

test('isLikelyTenMultipliedSequence detects legacy 10, 20, 30 data and computeSequentialNoUrutUpdates returns minimal diffs', () => {
  assert.equal(
    isLikelyTenMultipliedSequence([{ noUrut: 10 }, { noUrut: 20 }, { noUrut: 30 }]),
    true
  );
  assert.equal(
    isLikelyTenMultipliedSequence([{ noUrut: 1 }, { noUrut: 2 }, { noUrut: 10 }]),
    false
  );
  assert.equal(isLikelyTenMultipliedSequence([{ noUrut: 10 }, { noUrut: 20 }]), false);

  assert.deepEqual(
    computeSequentialNoUrutUpdates([
      { memberKey: 'A_1', noUrut: 10 },
      { memberKey: 'A_2', noUrut: 20 },
      { memberKey: 'A_3', noUrut: 30 },
    ]),
    [
      { memberKey: 'A_1', nextNoUrut: 1 },
      { memberKey: 'A_2', nextNoUrut: 2 },
      { memberKey: 'A_3', nextNoUrut: 3 },
    ]
  );

  assert.deepEqual(
    computeSequentialNoUrutUpdates([
      { memberKey: 'A_1', noUrut: 1 },
      { memberKey: 'A_2', noUrut: 20 },
      { memberKey: 'A_3', noUrut: 3 },
    ]),
    [{ memberKey: 'A_2', nextNoUrut: 2 }]
  );
});

test('mapForkiCsvRow never confuses No. Regestrasi with missing or blank No. Urut', () => {
  const missingCol = mapForkiCsvRow(
    {
      'NAMA ATLET': 'BUDI SANTOSO',
      'No. Regestrasi': 'A.2026120005',
      PERGURUAN: 'INKAI',
    },
    4
  );
  assert.equal(missingCol?.noUrut, 5);

  const blankCell = mapForkiCsvRow(
    {
      'No. Urut': '',
      'NAMA ATLET': 'SITI AMINAH',
      'No. Regestrasi': 'A.2026120006',
      'No. HP': '081234567890',
      PERGURUAN: 'INKANAS',
    },
    5
  );
  assert.equal(blankCell?.noUrut, 6);

  const hashCol = mapForkiCsvRow(
    {
      '#': '14',
      'NAMA ATLET': 'AHMAD KHALIFI',
      'No. Regestrasi': 'A.2026120014',
      PERGURUAN: 'INKANAS',
    },
    0
  );
  assert.equal(hashCol?.noUrut, 14);
});

test('FORKI_EXPORT_HEADERS matches 7-column structure with optional Link Foto', () => {
  assert.deepEqual([...FORKI_EXPORT_HEADERS], [
    'No. Urut',
    'NAMA ATLET',
    'TEMPAT, TANGGAL LAHIR',
    'ALAMAT',
    'PERGURUAN',
    'No. Regestrasi',
    'Link Foto',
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

test('mapForkiCsvRow also accepts No. Registrasi spelling and optional Link Foto column', () => {
  const mapped = mapForkiCsvRow({
    'No. Urut': '30',
    'NAMA ATLET': 'ANINDYA DANU PUTRA',
    'TEMPAT, TANGGAL LAHIR': 'JEPARA, 28 JULI 2010',
    ALAMAT: 'BONDO RT 03 RW 03',
    PERGURUAN: 'INKAI',
    'No. Registrasi': 'A.2026120030',
    'Link Foto': 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWx/view?usp=sharing',
  });
  assert.equal(mapped?.memberId, 'A.2026120030');
  assert.equal(mapped?.noUrut, 30);
  assert.equal(
    mapped?.photoUrl,
    'https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQrStUvWx&sz=w600'
  );
});

test('normalizeForkiPhotoUrl converts Google Drive links and rejects unsafe schemes', () => {
  assert.equal(
    normalizeForkiPhotoUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWx/view'),
    'https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQrStUvWx&sz=w600'
  );
  assert.equal(
    normalizeForkiPhotoUrl('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWx'),
    'https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQrStUvWx&sz=w600'
  );
  assert.equal(
    normalizeForkiPhotoUrl('https://example.com/foto/atlet1.jpg'),
    'https://example.com/foto/atlet1.jpg'
  );
  assert.equal(normalizeForkiPhotoUrl('javascript:alert(1)'), '');
  assert.equal(normalizeForkiPhotoUrl('data:image/png;base64,abc'), '');
  assert.equal(normalizeForkiPhotoUrl('bukan url'), '');
  assert.equal(memberHasAnyPhoto({ hasPhoto: false, photoUrl: 'https://example.com/a.jpg' }), true);
  assert.equal(memberHasAnyPhoto({ hasPhoto: false, photoUrl: '' }), false);
});

test('validateForkiMemberInput rejects invalid non-empty photoUrl', () => {
  const bad = validateForkiMemberInput({
    ...SAMPLE_FORKI_MEMBERS[0],
    photoUrl: 'javascript:alert(1)',
  });
  assert.equal(bad.ok, false);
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
