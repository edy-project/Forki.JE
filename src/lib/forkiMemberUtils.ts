import type { CsvForkiMemberInput, ForkiMemberInput, ForkiMemberStatus } from '../types';

export const FORKI_MAX_KEY_LEN = 64;
export const FORKI_MAX_ID_LEN = 64;
export const FORKI_MAX_NAME_LEN = 160;
export const FORKI_MAX_TTL_LEN = 160;
export const FORKI_MAX_ADDRESS_LEN = 240;
export const FORKI_MAX_PERGURUAN_LEN = 120;
export const FORKI_MAX_VALID_UNTIL_LEN = 80;
export const FORKI_MAX_PHOTO_CHARS = 300_000;
export const FORKI_MAX_NO_URUT = 1_000_000;
export const DEFAULT_FORKI_VALID_UNTIL = '30 DESEMBER 2028';

/**
 * Exact 6-column export header structure matching FORKI Jepara spreadsheet.
 */
export const FORKI_EXPORT_HEADERS = [
  'No. Urut',
  'NAMA ATLET',
  'TEMPAT, TANGGAL LAHIR',
  'ALAMAT',
  'PERGURUAN',
  'No. Regestrasi',
] as const;

/**
 * Initial 30 athlete rows supplied by Admin.
 * Only inserted into Firestore when Admin clicks the explicit import button.
 */
export const SAMPLE_FORKI_MEMBERS: CsvForkiMemberInput[] = [
  { noUrut: 1, name: 'ABID DAFFA PRADIPTA', ttl: 'JEPARA, 16 MEI 2013', address: 'SENDANG KALINYAMATAN JEPARA', perguruan: 'INKAI', memberId: 'A.2026120001' },
  { noUrut: 2, name: 'ABISEKA ASKA BRAMANTYA', ttl: 'JEPARA, 20 JULI 2020', address: 'JL. MAWAR INDAH NO.23 RT.005/RW.004, MULYOHAJO JEPARA', perguruan: 'INKAI', memberId: 'A.2026120002' },
  { noUrut: 3, name: 'ABIYYU HAMIZAN KURNIAWAN', ttl: 'JEPARA, 2 APRIL 2013', address: 'KALINYAMATAN', perguruan: 'INKAI', memberId: 'A.2026120003' },
  { noUrut: 4, name: 'ABQARY RASHEESARYA NARENDRA', ttl: 'JEPARA, 5 JULI 2015', address: 'BAWU 3/1 BATEALIT JEPARA', perguruan: 'INKANAS', memberId: 'A.2026120004' },
  { noUrut: 5, name: 'ABRISAM NUR FALAH', ttl: 'TANGERANG SELATAN, 02 AGUSTUS 2015', address: 'POTROYUDAN JEPARA, RT 002, RW 001 JEPARA', perguruan: 'LEMKARI', memberId: 'A.2026120005' },
  { noUrut: 6, name: 'ADAM NURIS SALAM', ttl: 'JEPARA, 5 APRIL 2011', address: 'KELET KELING JEPARA', perguruan: 'BKC', memberId: 'A.2026120006' },
  { noUrut: 7, name: 'ADEEVA AFSHEEN MYESHA', ttl: 'JEPARA, 14 DESEMBER 2015', address: 'PENGKOL RT 01/02 JEPARA', perguruan: 'INKANAS', memberId: 'A.2026120007' },
  { noUrut: 8, name: 'ADIBA KEYSHA ZAHRA YAHYA', ttl: 'JEPARA, 23 JANUARI 2016', address: 'DEMAAN RT 01 RW 03 JEPARA', perguruan: 'INKAI', memberId: 'A.2026120008' },
  { noUrut: 9, name: 'ADINDA SACHI ASHIBYAN', ttl: 'JEPARA, 19 DESEMBER 2016', address: 'MLONGGO, JEPARA', perguruan: 'INKAI', memberId: 'A.2026120009' },
  { noUrut: 10, name: 'ADISTY ALESHA PRAMONO', ttl: 'JEPARA, 18 AGUSTUS 2015', address: 'SENENAN RT 07 RW 03 TAHUNAN JEPARA', perguruan: 'INKAI', memberId: 'A.2026120010' },
  { noUrut: 11, name: 'ADZRA AYUDIA INARA', ttl: 'JEPARA, 22 OKTOBER 2016', address: 'KELET KELING JEPARA', perguruan: 'BKC', memberId: 'A.2026120011' },
  { noUrut: 12, name: 'AFITA ARSYA KHAIRANI', ttl: 'JEPARA, 3 SEPTEMBER 2015', address: 'MANTINGAN', perguruan: 'INKAI', memberId: 'A.2026120012' },
  { noUrut: 13, name: 'AFRIZAL NUR MAULANA', ttl: 'JEPARA, 10 MARET 2012', address: 'JL SEROJA 1 NO.22 RT 01 RW 06', perguruan: 'INKAI', memberId: 'A.2026120013' },
  { noUrut: 14, name: 'AHMAD KHALIFI AKBAR', ttl: 'JEPARA, 12 NOVEMBER 2015', address: 'KERSO, RT.10 RW.01', perguruan: 'INKANAS', memberId: 'A.2026120014' },
  { noUrut: 15, name: 'AHMAD LANANG MAULANA', ttl: 'JEPARA, 30 OKTOBER 2019', address: 'JERUKWANGI 03/07 BANGSRI JEPARA', perguruan: 'INKAI', memberId: 'A.2026120015' },
  { noUrut: 16, name: 'AHZA AIDAN AL ISLAMI', ttl: 'JEPARA, 9 DESEMBER 2016', address: 'DESA PEKALONGAN RT.01 RW.02 BATEALIT JEPARA', perguruan: 'INKANAS', memberId: 'A.2026120016' },
  { noUrut: 17, name: 'AIRIN RAMADHANI WIJAYANTO PUTRI', ttl: 'PATI, 22 JUNI 2017', address: 'DS.GELANG, RT 01 RW 02. KEC.KELING, KAB.JEPARA.JAWA TENGAH', perguruan: 'SHINDOKA', memberId: 'A.2026120017' },
  { noUrut: 18, name: 'AISABELLE GIOVANA MARANTI', ttl: 'JEPARA, 19 JANUARI 2014', address: 'JLN TAMAN SADEWA NO 314', perguruan: 'INKANAS', memberId: 'A.2026120018' },
  { noUrut: 19, name: 'AL CARROL DARBY AGRACIANO ADDAKHIL', ttl: 'JEPARA, 25 MARET 2010', address: 'BANGSRI, JEPARA', perguruan: 'INKAI', memberId: 'A.2026120019' },
  { noUrut: 20, name: 'ALAMGIR ABRISAM YAHYA', ttl: 'JEPARA, 24 OKTOBER 2015', address: 'MLONGGO', perguruan: 'INKANAS', memberId: 'A.2026120020' },
  { noUrut: 21, name: 'ALEX AURELIA AL FAIRUS', ttl: 'JEPARA, 13 APRIL 2010', address: 'KEDUNG LEPET RT02/04', perguruan: 'INKANAS', memberId: 'A.2026120021' },
  { noUrut: 22, name: 'ALIF KHOIRUDIN', ttl: 'JEPARA, 11 SEPTEMBER 2016', address: 'BRANTAK SEKARJATI RT 007 RW 001 KEC. WELAHAN KAB.JEPARA', perguruan: 'INKAI', memberId: 'A.2026120022' },
  { noUrut: 23, name: 'ALISHA AZAILA AZURA', ttl: 'JEPARA 20 APRIL 2015', address: 'BANGSRI RT 02 RW 17', perguruan: 'INKAI', memberId: 'A.2026120023' },
  { noUrut: 24, name: 'ALTHAF ARGANI PUTRA', ttl: '10 NOVEMBER 2016', address: 'KAUMAN JEPARA RT 0032 RW 002', perguruan: 'INKAI', memberId: 'A.2026120024' },
  { noUrut: 25, name: 'ALVARO DWI PRASETYA', ttl: 'JEPARA 5 NOVEMBER 2012', address: 'BANDENGAN RT 13 RW 04 JEPARA', perguruan: 'LEMKARI', memberId: 'A.2026120025' },
  { noUrut: 26, name: 'ALYA SAFITRI', ttl: 'JEPARA, 7 JANUARI 2010', address: 'DK. MLANGAN RT 02 RW 01 KEC. NALUMSARI KAB. JEPARA', perguruan: 'INKANAS', memberId: 'A.2026120026' },
  { noUrut: 27, name: 'AMIRA ZERINA FALISHA', ttl: 'JEPARA, 25 AGUSTUS 2015', address: 'KUWASEN RT 02 RW 01 JEPARA', perguruan: 'INKAI', memberId: 'A.2026120027' },
  { noUrut: 28, name: 'ANDELIN DINA PRAMESWARI', ttl: 'JEPARA, 2 AGUSTUS 2017', address: 'DS CLERING RT 02 / RW 01. KEC. DONOROJO. KAB. JEPARA', perguruan: 'LEMKARI', memberId: 'A.2026120028' },
  { noUrut: 29, name: 'ANGELINA ROHMA', ttl: 'JEPARA, 28 MARET 2014', address: 'KRASAK BANGSRI RT 004 RW 17', perguruan: 'INKAI', memberId: 'A.2026120029' },
  { noUrut: 30, name: 'ANINDYA DANU PUTRA', ttl: 'JEPARA, 28 JULI 2010', address: 'BONDO RT 03 RW 03', perguruan: 'INKAI', memberId: 'A.2026120030' },
];

export const SAMPLE_FORKI_MEMBER: CsvForkiMemberInput = SAMPLE_FORKI_MEMBERS[0];

/**
 * Normalize a raw No. Regestrasi / Kode ID (e.g. "A.2026120001") into a safe Firestore document key
 * matching `^[A-Z0-9_-]+$` while keeping the original `memberId` for display on the card.
 */
export function normalizeForkiMemberKey(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, FORKI_MAX_KEY_LEN);
}

/**
 * Clean display No. Regestrasi while preserving dots, dashes, and alphanumeric characters.
 */
export function normalizeForkiMemberDisplayId(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .slice(0, FORKI_MAX_ID_LEN);
}

export function normalizeNoUrut(raw: unknown, fallback = 0): number {
  const digits = String(raw ?? '').replace(/[^0-9]/g, '');
  if (!digits) return Math.max(0, Math.min(FORKI_MAX_NO_URUT, Math.floor(fallback)));
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return Math.max(0, Math.floor(fallback));
  return Math.min(FORKI_MAX_NO_URUT, parsed);
}

export function normalizeForkiStatus(raw: unknown): ForkiMemberStatus {
  const val = String(raw || '')
    .trim()
    .toLowerCase();
  if (val === 'nonaktif' || val === 'inactive' || val === 'tidak aktif' || val === '0') {
    return 'nonaktif';
  }
  return 'aktif';
}

export function cleanTextSpaces(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export interface NormalizedForkiMemberFields {
  noUrut: number;
  memberKey: string;
  memberId: string;
  name: string;
  nameLower: string;
  ttl: string;
  address: string;
  perguruan: string;
  validUntil: string;
  status: ForkiMemberStatus;
}

export function validateForkiMemberInput(input: ForkiMemberInput): {
  ok: boolean;
  error?: string;
  data?: NormalizedForkiMemberFields;
} {
  const noUrut = normalizeNoUrut(input.noUrut, 0);
  const memberId = normalizeForkiMemberDisplayId(input.memberId);
  const memberKey = normalizeForkiMemberKey(memberId);
  const name = cleanTextSpaces(input.name, FORKI_MAX_NAME_LEN).toUpperCase();
  const ttl = cleanTextSpaces(input.ttl, FORKI_MAX_TTL_LEN);
  const address = cleanTextSpaces(input.address, FORKI_MAX_ADDRESS_LEN);
  const perguruan = cleanTextSpaces(input.perguruan, FORKI_MAX_PERGURUAN_LEN).toUpperCase();
  const validUntil =
    cleanTextSpaces(input.validUntil, FORKI_MAX_VALID_UNTIL_LEN).toUpperCase() ||
    DEFAULT_FORKI_VALID_UNTIL;
  const status = input.status === 'nonaktif' ? 'nonaktif' : 'aktif';

  if (!memberId || !memberKey) {
    return { ok: false, error: 'No. Regestrasi / Kode ID wajib diisi (contoh: A.2026120001).' };
  }
  if (!/^[A-Z0-9_-]+$/.test(memberKey)) {
    return { ok: false, error: 'No. Regestrasi hanya boleh berisi huruf, angka, titik, atau garis.' };
  }
  if (!name) {
    return { ok: false, error: 'Nama Atlet wajib diisi.' };
  }
  if (input.photoDataUrl && input.photoDataUrl.length > FORKI_MAX_PHOTO_CHARS) {
    return { ok: false, error: 'Ukuran foto terlalu besar. Gunakan foto yang lebih kecil.' };
  }

  return {
    ok: true,
    data: {
      noUrut,
      memberKey,
      memberId,
      name,
      nameLower: name.toLowerCase(),
      ttl,
      address,
      perguruan,
      validUntil,
      status,
    },
  };
}

function normalizeHeaderKey(key: string): string {
  // Collapse multi-line Excel headers & drop parenthetical instructions / "Contoh : ..."
  const firstLine = key.split(/[\r\n]+/)[0] || key;
  return firstLine
    .replace(/\(.*?\)/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Map a flexible CSV/TSV object (supports exact multi-line FORKI Jepara Excel headers,
 * tab-separated paste, and both "No. Regestrasi" and "No. Registrasi").
 */
export function mapForkiCsvRow(
  rawRow: Record<string, unknown>,
  rowIndex = 0
): CsvForkiMemberInput | null {
  const normalized: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawRow)) {
    const cleanKey = normalizeHeaderKey(k);
    if (cleanKey && !(cleanKey in normalized)) {
      normalized[cleanKey] = String(v ?? '').trim();
    }
  }

  const pick = (keys: string[]): string => {
    for (const k of keys) {
      if (normalized[k]) return normalized[k];
    }
    for (const [nk, val] of Object.entries(normalized)) {
      if (val && keys.some((prefix) => nk.startsWith(prefix))) {
        return val;
      }
    }
    return '';
  };

  const memberId = pick([
    'noregestrasi',
    'noregistrasi',
    'regestrasi',
    'registrasi',
    'kodeid',
    'idanggota',
    'memberid',
    'noanggota',
    'barcode',
    'id',
    'kode',
  ]);
  const name = pick(['namaatlet', 'namalengkap', 'nama', 'name', 'fullname']);
  if (!memberId || !name) return null;

  const noUrutRaw = pick(['nourut', 'urut', 'no', 'nomor']);

  return {
    noUrut: normalizeNoUrut(noUrutRaw, rowIndex + 1),
    memberId: normalizeForkiMemberDisplayId(memberId),
    name: cleanTextSpaces(name, FORKI_MAX_NAME_LEN).toUpperCase(),
    ttl: cleanTextSpaces(
      pick(['tempattanggallahir', 'ttl', 'tgllahir', 'birth', 'tempatlahir']),
      FORKI_MAX_TTL_LEN
    ),
    address: cleanTextSpaces(pick(['alamat', 'address', 'domisili']), FORKI_MAX_ADDRESS_LEN),
    perguruan: cleanTextSpaces(
      pick(['perguruan', 'dojo', 'aliran', 'klub', 'instansi']),
      FORKI_MAX_PERGURUAN_LEN
    ).toUpperCase(),
    validUntil:
      cleanTextSpaces(
        pick(['masaberlaku', 'berlakusampai', 'validuntil', 'expired', 'exp']),
        FORKI_MAX_VALID_UNTIL_LEN
      ).toUpperCase() || DEFAULT_FORKI_VALID_UNTIL,
    status: normalizeForkiStatus(pick(['status', 'keaktifan'])),
  };
}

/**
 * Official 16 Kecamatan in Kabupaten Jepara (specific kecamatan checked before generic "JEPARA").
 */
export const SPECIFIC_JEPARA_KECAMATAN = [
  'KALINYAMATAN',
  'KARIMUNJAWA',
  'PAKIS AJI',
  'PECANGAAN',
  'NALUMSARI',
  'BATEALIT',
  'DONOROJO',
  'BANGSRI',
  'KEMBANG',
  'MLONGGO',
  'TAHUNAN',
  'WELAHAN',
  'KELING',
  'KEDUNG',
  'MAYONG',
] as const;

const DESA_TO_KECAMATAN: Array<[string, string]> = [
  ['MULYOHARJO', 'JEPARA'],
  ['MULYOHAJO', 'JEPARA'],
  ['POTROYUDAN', 'JEPARA'],
  ['PENGKOL', 'JEPARA'],
  ['DEMAAN', 'JEPARA'],
  ['KAUMAN', 'JEPARA'],
  ['KUWASEN', 'JEPARA'],
  ['BANDENGAN', 'JEPARA'],
  ['PANGGANG', 'JEPARA'],
  ['BAPANGAN', 'JEPARA'],
  ['SARIPAN', 'JEPARA'],
  ['UJUNGBATU', 'JEPARA'],
  ['JOBOKUTO', 'JEPARA'],
  ['SENENAN', 'TAHUNAN'],
  ['MANTINGAN', 'TAHUNAN'],
  ['PEKALONGAN', 'BATEALIT'],
  ['BAWU', 'BATEALIT'],
  ['JERUKWANGI', 'BANGSRI'],
  ['KRASAK', 'BANGSRI'],
  ['BONDO', 'BANGSRI'],
  ['SENDANG', 'KALINYAMATAN'],
  ['KELET', 'KELING'],
  ['GELANG', 'KELING'],
  ['CLERING', 'DONOROJO'],
  ['BRANTAK', 'WELAHAN'],
  ['MLANGAN', 'NALUMSARI'],
  ['KERSO', 'KEDUNG'],
  ['KEDUNG LEPET', 'KEDUNG'],
];

/**
 * Infer Kabupaten Jepara kecamatan (or region) from an athlete's free-text ALAMAT field.
 */
export function extractKecamatan(address: string): string {
  const upper = String(address || '')
    .toUpperCase()
    .replace(/[.,/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!upper) return 'BELUM DIISI';

  // 1. Explicit "KEC ..." or "KECAMATAN ..."
  const explicitMatch = upper.match(/\b(?:KECAMATAN|KEC)\s+([A-Z]+(?:\s+AJI)?)\b/);
  if (explicitMatch && explicitMatch[1]) {
    const candidate = explicitMatch[1].trim();
    if (candidate !== 'KAB' && candidate !== 'JAWA') {
      if (candidate === 'PAKIS') return 'PAKIS AJI';
      return candidate;
    }
  }

  // 2. Match specific Jepara kecamatan (before checking generic "JEPARA")
  for (const kec of SPECIFIC_JEPARA_KECAMATAN) {
    const pattern = new RegExp(`\\b${kec.replace(/\s+/g, '\\s*')}\\b`);
    if (pattern.test(upper)) {
      return kec;
    }
  }

  // 3. Match known desa / kelurahan names
  for (const [desa, kec] of DESA_TO_KECAMATAN) {
    if (upper.includes(desa)) {
      return kec;
    }
  }

  // 4. Generic Jepara (city center / Kec. Jepara)
  if (/\bJEPARA\b/.test(upper)) {
    return 'JEPARA';
  }

  return 'LAINNYA';
}

export interface MemberGroupBucket<T> {
  label: string;
  count: number;
  items: T[];
}

export function groupItemsByLabel<T>(
  items: T[],
  getLabel: (item: T) => string
): MemberGroupBucket<T>[] {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const raw = String(getLabel(item) || '').trim().toUpperCase();
    const label = raw || 'LAINNYA';
    const existing = map.get(label);
    if (existing) {
      existing.push(item);
    } else {
      map.set(label, [item]);
    }
  }
  return [...map.entries()]
    .map(([label, list]) => ({ label, count: list.length, items: list }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.label.localeCompare(b.label);
    });
}

