import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { parseDelimitedText, parseXlsxBuffer } from './spreadsheetParser.ts';

function buildMinimalZip(files: Record<string, string>): Buffer {
  const localParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;

  for (const [name, content] of Object.entries(files)) {
    const nameBuf = Buffer.from(name, 'utf8');
    const rawBuf = Buffer.from(content, 'utf8');
    const compBuf = deflateRawSync(rawBuf);

    const lfh = Buffer.alloc(30 + nameBuf.length);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0, 6);
    lfh.writeUInt16LE(8, 8); // deflate
    lfh.writeUInt32LE(compBuf.length, 18);
    lfh.writeUInt32LE(rawBuf.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28);
    nameBuf.copy(lfh, 30);

    localParts.push(lfh, compBuf);

    const cdh = Buffer.alloc(46 + nameBuf.length);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(0, 8);
    cdh.writeUInt16LE(8, 10);
    cdh.writeUInt32LE(compBuf.length, 20);
    cdh.writeUInt32LE(rawBuf.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt32LE(offset, 42);
    nameBuf.copy(cdh, 46);

    cdParts.push(cdh);
    offset += lfh.length + compBuf.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(cdParts.length, 8);
  eocd.writeUInt16LE(cdParts.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

test('parseXlsxBuffer reads genuine deflated .xlsx files with sharedStrings and inlineStr', async () => {
  const xlsx = buildMinimalZip({
    'xl/sharedStrings.xml': `<?xml version="1.0" encoding="UTF-8"?>
      <sst>
        <si><t>No. Urut</t></si>
        <si><t>NAMA ATLET</t></si>
        <si><t>PERGURUAN</t></si>
        <si><t>No. Regestrasi</t></si>
        <si><t>RATU BILQIS</t></si>
        <si><t>INKANAS</t></si>
        <si><t>A.2026120001</t></si>
      </sst>`,
    'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8"?>
      <worksheet>
        <sheetData>
          <row r="1">
            <c r="A1" t="s"><v>0</v></c>
            <c r="B1" t="s"><v>1</v></c>
            <c r="C1" t="s"><v>2</v></c>
            <c r="D1" t="s"><v>3</v></c>
          </row>
          <row r="2">
            <c r="A2"><v>1</v></c>
            <c r="B2" t="s"><v>4</v></c>
            <c r="C2" t="s"><v>5</v></c>
            <c r="D2" t="s"><v>6</v></c>
          </row>
          <row r="3">
            <c r="A3"><v>2</v></c>
            <c r="B3" t="inlineStr"><is><t>BAGAS PRATAMA</t></is></c>
            <c r="C3" t="inlineStr"><is><t>INKAI</t></is></c>
            <c r="D3" t="inlineStr"><is><t>A.2026120002</t></is></c>
          </row>
        </sheetData>
      </worksheet>`,
  });

  const rows = await parseXlsxBuffer(xlsx);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], {
    'No. Urut': '1',
    'NAMA ATLET': 'RATU BILQIS',
    PERGURUAN: 'INKANAS',
    'No. Regestrasi': 'A.2026120001',
  });
  assert.deepEqual(rows[1], {
    'No. Urut': '2',
    'NAMA ATLET': 'BAGAS PRATAMA',
    PERGURUAN: 'INKAI',
    'No. Regestrasi': 'A.2026120002',
  });
});

test('parseDelimitedText supports semicolon CSV exported by Indonesian Excel', () => {
  const csv = '\ufeffNo. Urut;NAMA ATLET;PERGURUAN;No. Regestrasi\n1;BUDI SANTOSO;INKAI;A.2026120099';
  const rows = parseDelimitedText(csv);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]['NAMA ATLET'], 'BUDI SANTOSO');
  assert.equal(rows[0]['No. Regestrasi'], 'A.2026120099');
});

test('parseXlsxBuffer normalizes Excel numeric float XML values without turning 1.0 into 10 or 1.000 into 1000', async () => {
  const xlsx = buildMinimalZip({
    'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8"?>
      <worksheet>
        <sheetData>
          <row r="1">
            <c r="A1" t="inlineStr"><is><t>No. Urut</t></is></c>
            <c r="B1" t="inlineStr"><is><t>NAMA ATLET</t></is></c>
          </row>
          <row r="2">
            <c r="A2"><v>1.0</v></c>
            <c r="B2" t="inlineStr"><is><t>ATLET SATU</t></is></c>
          </row>
          <row r="3">
            <c r="A3" t="n"><v>2.00</v></c>
            <c r="B3" t="inlineStr"><is><t>ATLET DUA</t></is></c>
          </row>
          <row r="4">
            <c r="A4"><v>3.000</v></c>
            <c r="B4" t="inlineStr"><is><t>ATLET TIGA</t></is></c>
          </row>
          <row r="5">
            <c r="A5"><v>1.2e1</v></c>
            <c r="B5" t="inlineStr"><is><t>ATLET DUA BELAS</t></is></c>
          </row>
        </sheetData>
      </worksheet>`,
  });

  const rows = await parseXlsxBuffer(xlsx);
  assert.deepEqual(
    rows.map((r) => r['No. Urut']),
    ['1', '2', '3', '12']
  );
});
