import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toLatinDigits } from '../frontend/src/lib/jalali.ts';
import { isValidIranianMobile, normalizePhone } from '../frontend/src/lib/phone.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const EXPORT_DIR = path.join(ROOT_DIR, 'data', 'panelpayamak-exports');

// Priority order: highest-priority branch wins for the 65 cross-branch duplicates
const FILE_SOURCES = [
  { file: 'proshot-premium.csv', branch_slug: 'premium', gender: 'male' },
  { file: 'proshot-premium-daftarche.csv', branch_slug: 'premium', gender: 'male' },
  { file: 'proshot-plus.csv', branch_slug: 'plus-men', gender: 'male' },
  { file: 'proshot-mollasadra.csv', branch_slug: 'standard-men', gender: 'male' },
  { file: 'proshot-lady.csv', branch_slug: 'plus-women', gender: 'female' },
  { file: 'khakshenasi.csv', branch_slug: 'standard-women', gender: 'female' },
];

function sanitizeDob(raw) {
  if (!raw) return null;
  const normalized = toLatinDigits(String(raw)).trim().replace(/-/g, '/');
  const m = normalized.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1300 || year > 1398) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > (month <= 6 ? 31 : 30)) return null;
  return `${year}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`;
}

function parseCsvLine(line) {
  const cols = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols;
}

function loadDeduplicatedMembers() {
  const byMobile = new Map();
  let rawRows = 0;
  let invalidRows = 0;

  for (const src of FILE_SOURCES) {
    const fullPath = path.join(EXPORT_DIR, src.file);
    if (!fs.existsSync(fullPath)) {
      console.warn(`⚠️ Missing export file: ${src.file}`);
      continue;
    }
    const raw = fs.readFileSync(fullPath, 'utf8').replace(/^\uFEFF/, '');
    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0).slice(1);
    rawRows += lines.length;

    for (const line of lines) {
      const [rawPhone = '', rawBirthday = '', rawName = '', rawFamily = ''] = parseCsvLine(line);
      const digits = toLatinDigits(rawPhone).replace(/[\s\-()+.]/g, '');
      const localMobile = digits.startsWith('98') && digits.length === 12
        ? '0' + digits.slice(2)
        : digits;

      if (!isValidIranianMobile(localMobile)) {
        invalidRows++;
        continue;
      }

      const norm = normalizePhone(localMobile);
      const firstName = rawName.trim();
      const lastName = rawFamily.trim();
      const dob = sanitizeDob(rawBirthday);

      if (!byMobile.has(norm)) {
        byMobile.set(norm, {
          mobile: localMobile,
          first_name: firstName,
          last_name: lastName,
          date_of_birth: dob,
          branch_slug: src.branch_slug,
          gender: src.gender,
        });
      } else {
        const existing = byMobile.get(norm);
        if (!existing.first_name && firstName) existing.first_name = firstName;
        if (!existing.last_name && lastName) existing.last_name = lastName;
        if (!existing.date_of_birth && dob) existing.date_of_birth = dob;
      }
    }
  }

  const members = [...byMobile.values()];
  const withFullName = members.filter((m) => m.first_name && m.last_name).length;
  const withDob = members.filter((m) => m.date_of_birth).length;
  console.log(
    JSON.stringify({
      stage: 'parsed',
      rawRows,
      invalidRows,
      uniqueMembers: members.length,
      withFullName,
      withDob,
    })
  );
  return members;
}

const args = process.argv.slice(2);
const isLocal = args.includes('--local');
const remoteIdx = args.indexOf('--remote');
const remoteBase = remoteIdx !== -1 ? String(args[remoteIdx + 1] || '').replace(/\/$/, '') : '';

if (!isLocal && !remoteBase) {
  console.error('Usage: node scripts/import-panelpayamak-csv.mjs --local | --remote <apiBaseUrl>');
  process.exit(1);
}

const members = loadDeduplicatedMembers();
const BATCH_SIZE = 500;
let totalInserted = 0;
let totalUpdated = 0;
let totalSkipped = 0;
let finalTotal = 0;

if (isLocal) {
  const { handleApiRequest, signSessionToken } = await import('../server/app.ts');
  const staffAuth = `Bearer ${signSessionToken(1, 'staff')}`;
  for (let i = 0; i < members.length; i += BATCH_SIZE) {
    const batch = members.slice(i, i + BATCH_SIZE);
    const res = await handleApiRequest(
      'POST',
      '/api/v1/staff/members/import',
      new URLSearchParams(),
      { members: batch },
      staffAuth
    );
    if (res.status !== 200 || !res.body?.success) {
      throw new Error(`Local batch ${i / BATCH_SIZE + 1} failed: HTTP ${res.status} ${JSON.stringify(res.body)}`);
    }
    totalInserted += res.body.inserted;
    totalUpdated += res.body.updated;
    totalSkipped += res.body.skipped;
    finalTotal = res.body.total_members;
  }
} else {
  const pin = process.env.PROSHOT_STAFF_PIN || '24680';
  const loginRes = await fetch(`${remoteBase}/auth/staff-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  const loginData = await loginRes.json();
  if (!loginRes.ok || !loginData?.token) {
    throw new Error(`Staff login failed on ${remoteBase}: HTTP ${loginRes.status}`);
  }
  const staffAuth = `Bearer ${loginData.token}`;

  for (let i = 0; i < members.length; i += BATCH_SIZE) {
    const batch = members.slice(i, i + BATCH_SIZE);
    const res = await fetch(`${remoteBase}/staff/members/import`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: staffAuth,
      },
      body: JSON.stringify({ members: batch }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      throw new Error(`Remote batch ${i / BATCH_SIZE + 1} failed: HTTP ${res.status} ${JSON.stringify(data)}`);
    }
    totalInserted += data.inserted;
    totalUpdated += data.updated;
    totalSkipped += data.skipped;
    finalTotal = data.total_members;
    console.log(
      JSON.stringify({
        batch: i / BATCH_SIZE + 1,
        sent: batch.length,
        inserted: data.inserted,
        updated: data.updated,
        skipped: data.skipped,
      })
    );
  }
}

console.log(
  JSON.stringify({
    stage: 'done',
    target: isLocal ? 'local' : remoteBase,
    totalInserted,
    totalUpdated,
    totalSkipped,
    totalMembersInDb: finalTotal,
  })
);
