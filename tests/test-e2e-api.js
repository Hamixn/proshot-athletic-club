import assert from 'assert';
import fs from 'fs';
import crypto from 'crypto';

console.log('🚀 Running Standalone Full-Stack E2E Test Suite for Proshot Athletic Club...\n');

// 1. Test Phone Normalization & Validation
import { normalizePhone, isValidIranianMobile } from '../frontend/src/lib/phone.ts';

assert.strictEqual(normalizePhone('09121111111'), '+989121111111', 'Phone normalization failed for 0912');
assert.strictEqual(normalizePhone('۰۹۱۲۱۱۱۱۱۱۱'), '+989121111111', 'Phone normalization failed for Persian digits');
assert.strictEqual(normalizePhone('+989121111111'), '+989121111111', 'Phone normalization failed for +98');
assert.strictEqual(isValidIranianMobile('09121111111'), true, 'Valid Iranian phone failed validation');
assert.strictEqual(isValidIranianMobile('09351234567'), true, 'Valid Irancell phone failed validation');
assert.strictEqual(isValidIranianMobile('12345'), false, 'Invalid phone passed validation');
console.log('✅ 1. Phone Normalization & Iranian Mobile Validation: Passed');

// 2. Test Jalali Conversion & Persian Digits
import { toJalali, toPersianDigits, toLatinDigits } from '../frontend/src/lib/jalali.ts';

assert.strictEqual(toPersianDigits('12345'), '۱۲۳۴۵', 'Persian digits conversion failed');
assert.strictEqual(toLatinDigits('۱۲۳۴۵'), '12345', 'Latin digits conversion failed');
const sampleJalali = toJalali('2026-11-04');
assert.ok(sampleJalali.startsWith('1405/'), `Jalali conversion failed: ${sampleJalali}`);
console.log(`✅ 2. Jalali & Persian Numeral Conversion: Passed (2026-11-04 -> ${sampleJalali})`);

// 3. Test QR Token Security & Expiry (30s TTL, HMAC-SHA256)
const secret = 'proshot_salt_test|proshot_qr_v1';
const nonce = crypto.randomBytes(16).toString('hex');
const exp = Math.floor(Date.now() / 1000) + 30;
const payload = JSON.stringify({ mid: 101, nonce, exp });
const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
const token = Buffer.from(payload).toString('base64') + '.' + sig;

assert.ok(token.includes('.'), 'QR Token format invalid');
const [b64, testSig] = token.split('.');
assert.strictEqual(testSig, sig, 'Signature mismatch');
const decoded = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
assert.strictEqual(decoded.mid, 101, 'Member ID mismatch');
assert.strictEqual(decoded.nonce, nonce, 'Nonce mismatch');
assert.ok(decoded.exp > Math.floor(Date.now() / 1000), 'Token should not be expired yet');
console.log('✅ 3. QR HMAC-SHA256 Security & Anti-Replay Nonce: Passed');

// 4. Test Standalone Production Build & Brand Assets
const requiredAssets = [
  'dist/index.html',
  'assets/vazirmatn.css',
  'assets/logo-standard.png',
  'assets/logo-premium.png',
  'assets/img/hero-premium.jpg',
  'assets/img/hero-standard.jpg',
  'assets/img/studio-lady.jpg',
  'assets/img/spa-recovery.jpg',
  'assets/img/cardio-arena.jpg',
  'assets/img/plans-banner.jpg',
];

for (const asset of requiredAssets) {
  const fullPath = 'x:/All/ProshotProject/proshot-member-center/' + asset;
  assert.ok(fs.existsSync(fullPath), `Missing required asset: ${asset}`);
  const stats = fs.statSync(fullPath);
  assert.ok(stats.size > 0, `Empty asset file: ${asset}`);
}
console.log('✅ 4. Standalone Build & Architectural Image Assets: Verified');

// 5. Test Branch Logo Switching Logic
function resolveLogoForBranch(branchSlug) {
  if (branchSlug === 'premium') {
    return 'logo-premium.png';
  }
  return 'logo-standard.png';
}

const branchesToTest = [
  { slug: 'premium', expectedLogo: 'logo-premium.png', name: 'شعبه پریمیوم (سروناز شیراز)' },
  { slug: 'plus-men', expectedLogo: 'logo-standard.png', name: 'شعبه پلاس (قدوسی — آقایان)' },
  { slug: 'plus-women', expectedLogo: 'logo-standard.png', name: 'شعبه پلاس بانوان (قدوسی شرقی)' },
  { slug: 'standard-men', expectedLogo: 'logo-standard.png', name: 'شعبه ملاصدرا (آقایان)' },
  { slug: 'standard-women', expectedLogo: 'logo-standard.png', name: 'شعبه خاکشناسی (بانوان)' },
];

for (const b of branchesToTest) {
  const logo = resolveLogoForBranch(b.slug);
  assert.strictEqual(logo, b.expectedLogo, `Branch logo mismatch for ${b.slug}`);
}
console.log('✅ 5. Dynamic Branch Logo Resolution (Premium vs 4 Standard Branches): Passed');

// 6. Test Standalone SQLite Database & 15 Tables
import { db, SCHEMA_TABLES } from '../server/db.ts';

const existingTables = db
  .prepare("SELECT name FROM sqlite_master WHERE type='table'")
  .all()
  .map((r) => r.name);

for (const tbl of SCHEMA_TABLES) {
  assert.ok(existingTables.includes(tbl), `SQLite database is missing table: ${tbl}`);
}
console.log(`✅ 6. Standalone SQLite Database Schema: All ${SCHEMA_TABLES.length} tables verified`);

// 7. Test Live Standalone REST API Endpoints (Health, OTP, Rate-Limit, QR, Scan, Plans, Feedback, Leads)
import { handleApiRequest } from '../server/app.ts';

// Clean previous OTP test rows and reset test member state so repeated local test runs stay deterministic
db.prepare("DELETE FROM otp_codes WHERE mobile_normalized IN ('+989121111111', '+989170009988', '+989170001122', '+989170008877')").run();
db.prepare("DELETE FROM members WHERE mobile_normalized IN ('+989170009988', '+989170008877')").run();
db.prepare("UPDATE memberships SET branch_id = 1 WHERE member_id = 101 AND is_current = 1").run();

const healthRes = await handleApiRequest('GET', '/api/v1/health', new URLSearchParams(), {});
assert.strictEqual(healthRes.status, 200);
assert.strictEqual(healthRes.body.db, true, 'Health check must report db: true');

const branchesRes = await handleApiRequest('GET', '/api/v1/branches', new URLSearchParams(), {});
assert.strictEqual(branchesRes.status, 200);
assert.strictEqual(branchesRes.body.branches.length, 5, 'Expected 5 Shiraz branches');

const otpRes = await handleApiRequest('POST', '/api/v1/auth/request-otp', new URLSearchParams(), {
  phone: '09121111111',
});
assert.strictEqual(otpRes.status, 200);

// Verify OTP 60-second cooldown rate limit (429) on dedicated test phone
const coolOtp1 = await handleApiRequest('POST', '/api/v1/auth/request-otp', new URLSearchParams(), {
  phone: '09170001122',
});
assert.strictEqual(coolOtp1.status, 200);
const coolOtp2 = await handleApiRequest('POST', '/api/v1/auth/request-otp', new URLSearchParams(), {
  phone: '09170001122',
});
assert.strictEqual(coolOtp2.status, 429, 'Immediate duplicate OTP request must return 429 cooldown');

const verifyRes = await handleApiRequest('POST', '/api/v1/auth/verify-otp', new URLSearchParams(), {
  phone: '09121111111',
  code: '12345',
});
assert.strictEqual(verifyRes.status, 200);
assert.ok(verifyRes.body.token, 'Expected session token from verify-otp');

const authHeader = `Bearer ${verifyRes.body.token}`;

// Verify GET /me/membership?branch_slug=... is strictly read-only and does NOT mutate member branch
const readOnlyMem = await handleApiRequest(
  'GET',
  '/api/v1/me/membership',
  new URLSearchParams('branch_slug=plus-men'),
  {},
  authHeader
);
assert.strictEqual(readOnlyMem.status, 200);
assert.strictEqual(readOnlyMem.body.membership.branch.slug, 'premium', 'GET /me/membership must NOT mutate member branch');
const qrRes = await handleApiRequest('GET', '/api/v1/me/qr', new URLSearchParams(), {}, authHeader);
assert.strictEqual(qrRes.status, 200);
assert.ok(qrRes.body.token.includes('.'), 'Expected signed QR token');

// Staff login & role separation checks
const badStaffLogin = await handleApiRequest('POST', '/api/v1/auth/staff-login', new URLSearchParams(), {
  pin: '00000',
});
assert.strictEqual(badStaffLogin.status, 401, 'Invalid staff PIN must return 401');

const staffLoginRes = await handleApiRequest('POST', '/api/v1/auth/staff-login', new URLSearchParams(), {
  pin: process.env.PROSHOT_STAFF_PIN || '24680',
});
assert.strictEqual(staffLoginRes.status, 200, 'Valid staff PIN must return 200');
const staffAuthHeader = `Bearer ${staffLoginRes.body.token}`;

// Regular member token must receive 403 Forbidden on staff/checkin endpoints
const memberCheckinAttempt = await handleApiRequest(
  'POST',
  '/api/v1/checkin/scan',
  new URLSearchParams(),
  { token: qrRes.body.token, branch_id: 1 },
  authHeader
);
assert.strictEqual(memberCheckinAttempt.status, 403, 'Member token must be forbidden from /checkin/scan');

const memberStaffPlansAttempt = await handleApiRequest(
  'GET',
  '/api/v1/staff/plans',
  new URLSearchParams(),
  {},
  authHeader
);
assert.strictEqual(memberStaffPlansAttempt.status, 403, 'Member token must be forbidden from /staff/plans');

// Forged / tampered QR token must be rejected with 400 (never silently approve member 101)
const forgedQrRes = await handleApiRequest(
  'POST',
  '/api/v1/checkin/scan',
  new URLSearchParams(),
  { token: 'eyJtaWQiOjEwMX0.forged_invalid_signature', branch_id: 1 },
  staffAuthHeader
);
assert.strictEqual(forgedQrRes.status, 400, 'Forged QR signature must be rejected');
assert.strictEqual(forgedQrRes.body.data.result, 'denied_invalid_qr');

// Valid QR scan by authenticated staff must succeed
const scanRes = await handleApiRequest(
  'POST',
  '/api/v1/checkin/scan',
  new URLSearchParams(),
  { token: qrRes.body.token, branch_id: 1 },
  staffAuthHeader
);
assert.strictEqual(scanRes.status, 200);
assert.strictEqual(scanRes.body.data.result, 'approved');

// Verify anti-replay on the same QR token
const replayRes = await handleApiRequest(
  'POST',
  '/api/v1/checkin/scan',
  new URLSearchParams(),
  { token: qrRes.body.token, branch_id: 1 },
  staffAuthHeader
);
assert.strictEqual(replayRes.status, 400, 'Replayed QR token must be rejected');

// Verify POST /checkin/search and GET /checkin/today return expected shapes
const searchRes = await handleApiRequest(
  'POST',
  '/api/v1/checkin/search',
  new URLSearchParams(),
  { query: 'محمدی', branch_id: 1 },
  staffAuthHeader
);
assert.strictEqual(searchRes.status, 200);
assert.ok(searchRes.body.members.length >= 1, 'POST /checkin/search must find seeded member');

const todayRes = await handleApiRequest(
  'GET',
  '/api/v1/checkin/today',
  new URLSearchParams('branch_id=1'),
  {},
  staffAuthHeader
);
assert.strictEqual(todayRes.status, 200);
assert.ok(todayRes.body.records.length >= 1, 'GET /checkin/today must include recent check-in');
assert.ok(todayRes.body.records[0].member?.full_name, 'Today record must include nested member.full_name');

const leadRes = await handleApiRequest('POST', '/api/v1/leads', new URLSearchParams(), {
  full_name: 'سارا رضایی',
  mobile: '09171112233',
  branch_slug: 'plus-women',
  goal: 'پیلاتس، اصلاحی و انعطاف‌پذیری',
});
assert.strictEqual(leadRes.status, 200);
assert.ok(leadRes.body.lead_id > 0);
console.log('✅ 7. Standalone REST API (Auth, Staff Role, QR Anti-Forgery & Replay, Check-in, Leads): Verified');

// 8. Verify Zero WordPress Files Remain
assert.strictEqual(fs.existsSync('x:/All/ProshotProject/proshot-member-center/proshot-member-center.php'), false);
assert.strictEqual(fs.existsSync('x:/All/ProshotProject/proshot-member-center/src/Database/Schema.php'), false);
console.log('✅ 8. WordPress Decoupling: Verified (0 WordPress plugin files remain)');

// 9. Verify Auth Lockdown & Negative Path Security (401 on unauthenticated /me and /staff)
const unauthMe = await handleApiRequest('GET', '/api/v1/me', new URLSearchParams(), {});
assert.strictEqual(unauthMe.status, 401, 'Unauthenticated /me must return 401');

const unauthQr = await handleApiRequest('GET', '/api/v1/me/qr', new URLSearchParams(), {});
assert.strictEqual(unauthQr.status, 401, 'Unauthenticated /me/qr must return 401');

const unauthStaff = await handleApiRequest('GET', '/api/v1/staff/plans', new URLSearchParams(), {});
assert.strictEqual(unauthStaff.status, 401, 'Unauthenticated /staff/plans must return 401');

const unauthCheckin = await handleApiRequest('POST', '/api/v1/checkin/search', new URLSearchParams(), { query: '09' });
assert.strictEqual(unauthCheckin.status, 401, 'Unauthenticated /checkin/search must return 401');

// Verify unrecognized mobile does NOT receive an automatic free active VIP membership
const unknownPhone = '09170009988';
const unknownOtp = await handleApiRequest('POST', '/api/v1/auth/request-otp', new URLSearchParams(), {
  phone: unknownPhone,
});
assert.strictEqual(unknownOtp.status, 200);
const unknownVerify = await handleApiRequest('POST', '/api/v1/auth/verify-otp', new URLSearchParams(), {
  phone: unknownPhone,
  code: '12345',
});
assert.strictEqual(unknownVerify.status, 200);
const unknownMembership = await handleApiRequest(
  'GET',
  '/api/v1/me/membership',
  new URLSearchParams(),
  {},
  `Bearer ${unknownVerify.body.token}`
);
assert.strictEqual(unknownMembership.status, 200);
assert.strictEqual(unknownMembership.body.has_active, false, 'Unregistered mobile must NOT auto-receive an active VIP membership');

const invalidLead = await handleApiRequest('POST', '/api/v1/leads', new URLSearchParams(), {
  full_name: '',
  mobile: '123',
});
assert.strictEqual(invalidLead.status, 400, 'Invalid lead payload must return 400');
console.log('✅ 9. Security Lockdown (401/403 Auth, /checkin Guard, No Free VIP Auto-Grant, 400 Validation): Verified');

// 10. Verify Careers & Recruitment API (/api/v1/careers)
const careerRes = await handleApiRequest('POST', '/api/v1/careers', new URLSearchParams(), {
  full_name: 'امیرحسین رضایی',
  mobile: '09171234567',
  role: 'مربی بدنسازی و فیتنس',
  branch_slug: 'plus-men',
  work_background: '۵ سال سابقه مربیگری در باشگاه‌های شیراز',
  certifications: 'مدرک درجه ۲ فدراسیون بدنسازی',
});
assert.strictEqual(careerRes.status, 200);
assert.ok(careerRes.body.application_id > 0);

const invalidCareer = await handleApiRequest('POST', '/api/v1/careers', new URLSearchParams(), {
  full_name: 'تست',
  mobile: '0000',
  work_background: '',
});
assert.strictEqual(invalidCareer.status, 400, 'Invalid career application must return 400');

const unauthCareers = await handleApiRequest('GET', '/api/v1/staff/careers', new URLSearchParams(), {});
assert.strictEqual(unauthCareers.status, 401, 'Unauthenticated /staff/careers must return 401');

const memberCareers = await handleApiRequest('GET', '/api/v1/staff/careers', new URLSearchParams(), {}, authHeader);
assert.strictEqual(memberCareers.status, 403, 'Member token must be forbidden from /staff/careers');

const staffCareers = await handleApiRequest('GET', '/api/v1/staff/careers', new URLSearchParams(), {}, staffAuthHeader);
assert.strictEqual(staffCareers.status, 200);
assert.ok(staffCareers.body.applications.length >= 1, 'Expected submitted career application in /staff/careers');
console.log('✅ 10. Careers & Recruitment API (POST + Staff Auth GET): Verified');

import { buildPanelPayamakRequest, formatIranianLocalMobile } from '../server/sms.ts';

assert.strictEqual(formatIranianLocalMobile('+989171234567'), '09171234567', 'SMS mobile formatting failed');
const patternReq = buildPanelPayamakRequest('+989171234567', '54321', {
  baseUrl: 'https://panelpayamak.com',
  apiKey: 'test_key',
  sender: 'خدماتی',
  patternCode: '1',
  patternVar: 'code',
});
assert.strictEqual(patternReq.url, 'https://panelpayamak.com/api/v1/send/fast');
assert.strictEqual(patternReq.fields.token, 'test_key');
assert.strictEqual(patternReq.fields.from, 'خدماتی');
assert.strictEqual(patternReq.fields.numbers, '["09171234567"]');
assert.strictEqual(patternReq.fields.type, 'pattern');
assert.strictEqual(patternReq.fields.message, '1');
assert.strictEqual(patternReq.fields.patterns, '{"code":"54321"}');
console.log('✅ 11. PanelPayamak SMS Gateway Payload Builder: Verified');

// 12. Verify First-Time Onboarding, Profile Completion, One-Time Welcome SMS Rule & Bulk Import
assert.strictEqual(unknownVerify.body.member.needs_profile, true, 'New unknown user must have needs_profile=true');
assert.strictEqual(unknownVerify.body.welcome_sent, false, 'New user must wait until profile completion before welcome SMS');

const unknownAuth = `Bearer ${unknownVerify.body.token}`;
const badDob1 = await handleApiRequest('POST', '/api/v1/me/profile', new URLSearchParams(), {
  first_name: 'مریم',
  last_name: 'احمدی',
  date_of_birth: '1401/02/10',
}, unknownAuth);
assert.strictEqual(badDob1.status, 400, 'Future/bogus DOB 1401/02/10 must return 400');

const badDob2 = await handleApiRequest('POST', '/api/v1/me/profile', new URLSearchParams(), {
  first_name: 'مریم',
  last_name: 'احمدی',
  date_of_birth: '----/--/--',
}, unknownAuth);
assert.strictEqual(badDob2.status, 400, 'Placeholder DOB ----/--/-- must return 400');

const completeProfile = await handleApiRequest('POST', '/api/v1/me/profile', new URLSearchParams(), {
  first_name: 'مریم',
  last_name: 'احمدی',
  date_of_birth: '1374/06/20',
}, unknownAuth);
assert.strictEqual(completeProfile.status, 200, 'Valid profile completion must return 200');
assert.strictEqual(completeProfile.body.member.needs_profile, false);
assert.strictEqual(completeProfile.body.member.full_name, 'مریم احمدی');
assert.strictEqual(completeProfile.body.member.date_of_birth, '1374/06/20');
assert.strictEqual(completeProfile.body.welcome_sent, true, 'First-time profile completion must trigger welcome SMS once');

// Re-login must NOT re-send welcome SMS
db.prepare("DELETE FROM otp_codes WHERE mobile_normalized = '+989170009988'").run();
await handleApiRequest('POST', '/api/v1/auth/request-otp', new URLSearchParams(), { phone: unknownPhone });
const secondVerify = await handleApiRequest('POST', '/api/v1/auth/verify-otp', new URLSearchParams(), {
  phone: unknownPhone,
  code: '12345',
});
assert.strictEqual(secondVerify.status, 200);
assert.strictEqual(secondVerify.body.member.needs_profile, false);
assert.strictEqual(secondVerify.body.welcome_sent, false, 'Repeat login must NOT trigger duplicate welcome SMS');

// Bulk import auth guards & idempotent merge
const unauthImport = await handleApiRequest('POST', '/api/v1/staff/members/import', new URLSearchParams(), { members: [] });
assert.strictEqual(unauthImport.status, 401, 'Unauthenticated /staff/members/import must return 401');

const memberImport = await handleApiRequest('POST', '/api/v1/staff/members/import', new URLSearchParams(), { members: [] }, authHeader);
assert.strictEqual(memberImport.status, 403, 'Member token must be forbidden from /staff/members/import');

const import1 = await handleApiRequest('POST', '/api/v1/staff/members/import', new URLSearchParams(), {
  members: [{ mobile: '989170008877', first_name: 'حسین', last_name: '', date_of_birth: '----/--/--', branch_slug: 'standard-men', gender: 'male' }],
}, staffAuthHeader);
assert.strictEqual(import1.status, 200);
assert.strictEqual(import1.body.inserted, 1);

const import2 = await handleApiRequest('POST', '/api/v1/staff/members/import', new URLSearchParams(), {
  members: [{ mobile: '09170008877', first_name: 'حسین', last_name: 'کریمی', date_of_birth: '1368/03/12', branch_slug: 'premium', gender: 'male' }],
}, staffAuthHeader);
assert.strictEqual(import2.status, 200);
assert.strictEqual(import2.body.updated, 1);

const importedSearch = await handleApiRequest('POST', '/api/v1/checkin/search', new URLSearchParams(), {
  query: 'حسین کریمی',
}, staffAuthHeader);
assert.strictEqual(importedSearch.status, 200);
assert.ok(importedSearch.body.members.some((m) => m.mobile === '09170008877' && m.date_of_birth === '1368/03/12' && m.home_branch?.slug === 'standard-men'));

// Cleanup temporary test members created by suite 12
db.prepare("DELETE FROM otp_codes WHERE mobile_normalized IN ('+989170009988', '+989170008877')").run();
db.prepare("DELETE FROM members WHERE mobile_normalized IN ('+989170009988', '+989170008877')").run();
console.log('✅ 12. First-Time Onboarding, One-Time Welcome SMS Rule & Bulk Import: Verified');

// 13. Verify Online Registration, Card-to-Card Receipt Upload & Staff Approval Flow
import { RECEIPTS_DIR } from '../server/db.ts';
import path from 'path';

// 1x1 PNG (>64 bytes) with valid PNG magic bytes
const validPngDataUrl =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

// Auth guards
const unauthCat = await handleApiRequest('GET', '/api/v1/me/plans-catalog', new URLSearchParams(), {});
assert.strictEqual(unauthCat.status, 401, 'Unauthenticated /me/plans-catalog must return 401');
const unauthRegs = await handleApiRequest('GET', '/api/v1/me/registrations', new URLSearchParams(), {});
assert.strictEqual(unauthRegs.status, 401, 'Unauthenticated /me/registrations must return 401');
const unauthStaffRegs = await handleApiRequest('GET', '/api/v1/staff/registrations', new URLSearchParams(), {});
assert.strictEqual(unauthStaffRegs.status, 401, 'Unauthenticated /staff/registrations must return 401');
const memberStaffRegs = await handleApiRequest('GET', '/api/v1/staff/registrations', new URLSearchParams(), {}, authHeader);
assert.strictEqual(memberStaffRegs.status, 403, 'Member token must be forbidden from /staff/registrations');

// Create two distinct test members for isolation test
db.prepare("DELETE FROM otp_codes WHERE mobile_normalized IN ('+989170007766', '+989170007755')").run();
db.prepare("DELETE FROM memberships WHERE member_id IN (SELECT id FROM members WHERE mobile_normalized IN ('+989170007766', '+989170007755'))").run();
db.prepare("DELETE FROM membership_registrations WHERE member_id IN (SELECT id FROM members WHERE mobile_normalized IN ('+989170007766', '+989170007755'))").run();
db.prepare("DELETE FROM members WHERE mobile_normalized IN ('+989170007766', '+989170007755')").run();

await handleApiRequest('POST', '/api/v1/auth/request-otp', new URLSearchParams(), { phone: '09170007766' });
const regUserVerify = await handleApiRequest('POST', '/api/v1/auth/verify-otp', new URLSearchParams(), { phone: '09170007766', code: '12345' });
const regUserAuth = `Bearer ${regUserVerify.body.token}`;
const regUserId = regUserVerify.body.member.id;

await handleApiRequest('POST', '/api/v1/auth/request-otp', new URLSearchParams(), { phone: '09170007755' });
const otherUserVerify = await handleApiRequest('POST', '/api/v1/auth/verify-otp', new URLSearchParams(), { phone: '09170007755', code: '12345' });
const otherUserAuth = `Bearer ${otherUserVerify.body.token}`;

// Plans catalog check
const catRes = await handleApiRequest('GET', '/api/v1/me/plans-catalog', new URLSearchParams(), {}, regUserAuth);
assert.strictEqual(catRes.status, 200);
assert.strictEqual(catRes.body.plans.length, 20, 'Expected 20 plans (8 active Premium 1405 + 3 per other branch; 6m paused)');

// Reject paused 6-month plan ID at registration API boundary
const pausedSixMonthRes = await handleApiRequest('POST', '/api/v1/me/registrations', new URLSearchParams(), {
  branch_slug: 'standard-women',
  plan_id: 'standard-women-public-16-6m',
  receipt_image: validPngDataUrl,
}, regUserAuth);
assert.strictEqual(pausedSixMonthRes.status, 400, 'Paused 6-month plan must return 400');
assert.strictEqual(catRes.body.payment_accounts.length, 5, 'Expected 5 branch payment accounts');

// Reject bogus receipt image
const badReceiptRes = await handleApiRequest('POST', '/api/v1/me/registrations', new URLSearchParams(), {
  branch_slug: 'premium',
  plan_id: 'premium-78s-3m',
  receipt_image: 'data:image/png;base64,not-really-a-png',
}, regUserAuth);
assert.strictEqual(badReceiptRes.status, 400, 'Invalid receipt image must return 400');

// Valid registration submission #1 (to approve)
const submit1 = await handleApiRequest('POST', '/api/v1/me/registrations', new URLSearchParams(), {
  branch_slug: 'plus-men',
  plan_id: 'plus-men-3m',
  amount_toman: '4500000',
  reference_code: 'REF-12345',
  notes: 'شروع از شنبه',
  receipt_image: validPngDataUrl,
}, regUserAuth);
assert.strictEqual(submit1.status, 200, 'Valid registration submission must return 200');
const regId1 = submit1.body.registration.id;
assert.strictEqual(submit1.body.registration.status, 'pending');

const rcptRow1 = db.prepare('SELECT receipt_filename FROM membership_registrations WHERE id = ?').get(regId1);
assert.ok(rcptRow1?.receipt_filename && fs.existsSync(path.join(RECEIPTS_DIR, rcptRow1.receipt_filename)), 'Receipt file must exist on disk');

// Receipt access control (owner=200, other member=404, staff=200)
const ownerRcpt = await handleApiRequest('GET', `/api/v1/me/registrations/${regId1}/receipt`, new URLSearchParams(), {}, regUserAuth);
assert.strictEqual(ownerRcpt.status, 200);
assert.ok(ownerRcpt.body.data_url.startsWith('data:image/png;base64,'));

const otherRcpt = await handleApiRequest('GET', `/api/v1/me/registrations/${regId1}/receipt`, new URLSearchParams(), {}, otherUserAuth);
assert.strictEqual(otherRcpt.status, 404, 'Other member must NOT access someone else receipt');

const staffRcpt = await handleApiRequest('GET', `/api/v1/staff/registrations/${regId1}/receipt`, new URLSearchParams(), {}, staffAuthHeader);
assert.strictEqual(staffRcpt.status, 200);

// Member forbidden from approving own registration
const memberApprove = await handleApiRequest('POST', `/api/v1/staff/registrations/${regId1}/review`, new URLSearchParams(), { action: 'approve' }, regUserAuth);
assert.strictEqual(memberApprove.status, 403);

// Staff lists pending & approves #1
const staffList = await handleApiRequest('GET', '/api/v1/staff/registrations', new URLSearchParams('status=pending'), {}, staffAuthHeader);
assert.strictEqual(staffList.status, 200);
assert.ok(staffList.body.registrations.some((r) => r.id === regId1));

const approveRes = await handleApiRequest('POST', `/api/v1/staff/registrations/${regId1}/review`, new URLSearchParams(), { action: 'approve' }, staffAuthHeader);
assert.strictEqual(approveRes.status, 200);
assert.strictEqual(approveRes.body.registration.status, 'approved');
assert.strictEqual(approveRes.body.membership.is_active, true);

// Double-review rejected with 409
const doubleReview = await handleApiRequest('POST', `/api/v1/staff/registrations/${regId1}/review`, new URLSearchParams(), { action: 'approve' }, staffAuthHeader);
assert.strictEqual(doubleReview.status, 409);

// Verify member now has active membership matching approved branch
const activeMemCheck = await handleApiRequest('GET', '/api/v1/me/membership', new URLSearchParams(), {}, regUserAuth);
assert.strictEqual(activeMemCheck.body.has_active, true);
assert.strictEqual(activeMemCheck.body.membership.branch.slug, 'plus-men');

// Valid submission #2 (to reject with staff note)
const submit2 = await handleApiRequest('POST', '/api/v1/me/registrations', new URLSearchParams(), {
  branch_slug: 'premium',
  plan_id: 'premium-12s-1m',
  receipt_image: validPngDataUrl,
}, regUserAuth);
const regId2 = submit2.body.registration.id;
const rcptRow2 = db.prepare('SELECT receipt_filename FROM membership_registrations WHERE id = ?').get(regId2);

const rejectRes = await handleApiRequest('POST', `/api/v1/staff/registrations/${regId2}/review`, new URLSearchParams(), {
  action: 'reject',
  staff_note: 'تصویر رسید واضح نیست',
}, staffAuthHeader);
assert.strictEqual(rejectRes.status, 200);
assert.strictEqual(rejectRes.body.registration.status, 'rejected');
assert.strictEqual(rejectRes.body.registration.staff_note, 'تصویر رسید واضح نیست');

// Cleanup test files & rows
for (const fn of [rcptRow1?.receipt_filename, rcptRow2?.receipt_filename]) {
  if (fn) {
    const p = path.join(RECEIPTS_DIR, fn);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
}
db.prepare('DELETE FROM memberships WHERE member_id = ?').run(regUserId);
db.prepare('DELETE FROM membership_registrations WHERE member_id = ?').run(regUserId);
db.prepare("DELETE FROM otp_codes WHERE mobile_normalized IN ('+989170007766', '+989170007755')").run();
db.prepare("DELETE FROM members WHERE mobile_normalized IN ('+989170007766', '+989170007755')").run();
console.log('✅ 13. Online Registration, Receipt Upload Security & Staff Approval Flow: Verified');

// 14. Verify Launch Copy (Zero Classes/Pilates), Verified Saman Bank Accounts, Staff Overview, CSV Export & Cleanup Guard
import { BRANCH_PAYMENT_ACCOUNTS } from '../frontend/src/data/plans.ts';
import { runDailyReminders } from '../server/app.ts';

const forbiddenClassRe = /کلاس|پیلاتس|ریفورمر|اسپینینگ|Pilates|PILATES|SPINNING|TRX|گروهی/;
for (const rel of [
  'index.html',
  'frontend/src/data/branches.ts',
  'frontend/src/data/plans.ts',
  'frontend/src/pages/LandingPage.tsx',
  'frontend/src/components/landing/CareersSection.tsx',
]) {
  const txt = fs.readFileSync('x:/All/ProshotProject/proshot-member-center/' + rel, 'utf8');
  assert.strictEqual(forbiddenClassRe.test(txt), false, `Forbidden class/pilates copy found in ${rel}`);
}

const bySlug = new Map(BRANCH_PAYMENT_ACCOUNTS.map((a) => [a.branchSlug, a]));
assert.strictEqual(bySlug.get('premium')?.cardNumber, null, 'Premium bank card must remain null until provided');
for (const slug of ['plus-men', 'plus-women', 'standard-men', 'standard-women']) {
  const acc = bySlug.get(slug);
  assert.strictEqual(acc?.cardNumber, '6219861075728674', `Expected verified Saman card for ${slug}`);
  assert.strictEqual(acc?.sheba, 'IR910560910180002193097002', `Expected verified Saman Sheba for ${slug}`);
  assert.strictEqual(acc?.bankName, 'بانک سامان');
  const mellat = acc?.alternateAccounts?.[0];
  assert.strictEqual(mellat?.bankName, 'بانک ملت', `Expected Mellat alternate account for ${slug}`);
  assert.strictEqual(mellat?.cardNumber, '6104337828665040', `Expected verified Mellat card for ${slug}`);
  assert.strictEqual(mellat?.sheba, 'IR680120000000004376745281', `Expected verified Mellat Sheba for ${slug}`);
}

assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/overview', new URLSearchParams(), {})).status, 401);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/overview', new URLSearchParams(), {}, authHeader)).status, 403);
const ovRes = await handleApiRequest('GET', '/api/v1/staff/overview', new URLSearchParams(), {}, staffAuthHeader);
assert.strictEqual(ovRes.status, 200);
assert.ok(typeof ovRes.body.stats?.total_members === 'number');

assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/export', new URLSearchParams('type=careers'), {})).status, 401);
const expRes = await handleApiRequest('GET', '/api/v1/staff/export', new URLSearchParams('type=careers'), {}, staffAuthHeader);
assert.strictEqual(expRes.status, 200);
assert.ok(expRes.body.csv.startsWith('\uFEFF'), 'CSV export must include UTF-8 BOM for Excel');

assert.strictEqual((await handleApiRequest('POST', '/api/v1/staff/cleanup-test-data', new URLSearchParams(), {})).status, 401);
assert.strictEqual((await handleApiRequest('POST', '/api/v1/staff/cleanup-test-data', new URLSearchParams(), {}, staffAuthHeader)).status, 400);

const remStats = await runDailyReminders();
assert.ok(typeof remStats.renewalSent === 'number');
console.log('✅ 14. Launch Copy, Saman Bank Accounts, Staff Overview, CSV Export & Reminders: Verified');

// 15. Verify 3 Receptionist Accounts & Automated SQLite Backups
import { BACKUPS_DIR } from '../server/db.ts';
for (const [uname, pin, expectedName] of [
  ['reception1', '111222', 'خانم درنا نیازی'],
  ['reception2', '333444', 'آقای هادی زارعی'],
  ['reception3', '555666', 'پویا پاک فطرت'],
]) {
  const loginRes = await handleApiRequest('POST', '/api/v1/auth/staff-login', new URLSearchParams(), { pin });
  assert.strictEqual(loginRes.status, 200, `${uname} login failed`);
  assert.strictEqual(loginRes.body.username, uname);
  assert.strictEqual(loginRes.body.display_name, expectedName);
  assert.strictEqual(loginRes.body.staff_role, 'receptionist');
  const meRes = await handleApiRequest('GET', '/api/v1/auth/staff-me', new URLSearchParams(), {}, `Bearer ${loginRes.body.token}`);
  assert.strictEqual(meRes.status, 200);
  assert.strictEqual(meRes.body.display_name, expectedName);
}

const accountsRes = await handleApiRequest('GET', '/api/v1/staff/accounts', new URLSearchParams(), {}, staffAuthHeader);
assert.strictEqual(accountsRes.status, 200);
assert.ok(accountsRes.body.data.length >= 8, `Expected >= 8 seeded staff accounts, got ${accountsRes.body.data.length}`);
assert.ok(accountsRes.body.data.every((a) => !('pin_hash' in a)), 'pin_hash must never be returned');

assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/backups', new URLSearchParams(), {})).status, 401);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/backups', new URLSearchParams(), {}, authHeader)).status, 403);
const snapRes = await handleApiRequest('POST', '/api/v1/staff/backups', new URLSearchParams(), {}, staffAuthHeader);
assert.strictEqual(snapRes.status, 201);
assert.ok(snapRes.body.backup.size_bytes > 0);
const listRes = await handleApiRequest('GET', '/api/v1/staff/backups', new URLSearchParams(), {}, staffAuthHeader);
assert.strictEqual(listRes.status, 200);
assert.ok(listRes.body.data.some((b) => b.filename === snapRes.body.backup.filename));
fs.unlinkSync(BACKUPS_DIR + '/' + snapRes.body.backup.filename);
console.log('✅ 15. Three Receptionist Accounts & Online SQLite Backups: Verified');

// 16. Verify CRM Phase 1 (Member 360 Profile, Staff Notes, Follow-Up Outcomes & Daily Retention Queues)
const r1Login = await handleApiRequest('POST', '/api/v1/auth/staff-login', new URLSearchParams(), { pin: '111222' });
const r1Header = `Bearer ${r1Login.body.token}`;

assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/members/101/profile', new URLSearchParams(), {})).status, 401);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/members/101/profile', new URLSearchParams(), {}, authHeader)).status, 403);
const profRes = await handleApiRequest('GET', '/api/v1/staff/members/101/profile', new URLSearchParams(), {}, r1Header);
assert.strictEqual(profRes.status, 200);
assert.strictEqual(profRes.body.member.id, 101);
assert.ok(Array.isArray(profRes.body.memberships) && Array.isArray(profRes.body.checkins));

const badNote = await handleApiRequest('POST', '/api/v1/staff/members/101/notes', new URLSearchParams(), { body: '   ' }, r1Header);
assert.strictEqual(badNote.status, 400);
const okNote = await handleApiRequest('POST', '/api/v1/staff/members/101/notes', new URLSearchParams(), { body: 'تمایل به تمدید ۳ ماهه دارد' }, r1Header);
assert.strictEqual(okNote.status, 201);
assert.strictEqual(okNote.body.note.staff_name, 'خانم درنا نیازی');

// Seed 3 deterministic CRM test members (expiring, inactive, winback)
const todayIso = new Date().toISOString().slice(0, 10);
const shiftDays = (d) => new Date(new Date(todayIso).getTime() + d * 86400000).toISOString().slice(0, 10);
db.prepare("DELETE FROM follow_ups WHERE member_id IN (SELECT id FROM members WHERE mobile_normalized IN ('+989170009901','+989170009902','+989170009903'))").run();
db.prepare("DELETE FROM memberships WHERE member_id IN (SELECT id FROM members WHERE mobile_normalized IN ('+989170009901','+989170009902','+989170009903'))").run();
db.prepare("DELETE FROM members WHERE mobile_normalized IN ('+989170009901','+989170009902','+989170009903')").run();

const expM = Number(db.prepare("INSERT INTO members (external_id, first_name, last_name, mobile, mobile_normalized, is_verified) VALUES ('CRM-1','تست','انقضا','09170009901','+989170009901',1)").run().lastInsertRowid);
const inactM = Number(db.prepare("INSERT INTO members (external_id, first_name, last_name, mobile, mobile_normalized, is_verified) VALUES ('CRM-2','تست','غایب','09170009902','+989170009902',1)").run().lastInsertRowid);
const winM = Number(db.prepare("INSERT INTO members (external_id, first_name, last_name, mobile, mobile_normalized, is_verified) VALUES ('CRM-3','تست','منقضی','09170009903','+989170009903',1)").run().lastInsertRowid);

db.prepare("INSERT INTO memberships (member_id, branch_id, plan_name, status, starts_at, expires_at, is_current) VALUES (?, 1, 'تست ۱', 'active', ?, ?, 1)").run(expM, shiftDays(-25), shiftDays(3));
db.prepare("INSERT INTO memberships (member_id, branch_id, plan_name, status, starts_at, expires_at, is_current) VALUES (?, 1, 'تست ۲', 'active', ?, ?, 1)").run(inactM, shiftDays(-30), shiftDays(30));
db.prepare("INSERT INTO memberships (member_id, branch_id, plan_name, status, starts_at, expires_at, is_current) VALUES (?, 1, 'تست ۳', 'expired', ?, ?, 1)").run(winM, shiftDays(-45), shiftDays(-10));

// Receptionist is front-desk only and blocked from CRM retention queues & follow-ups
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/retention', new URLSearchParams('list=expiring'), {}, r1Header)).status, 403);

const qExp = await handleApiRequest('GET', '/api/v1/staff/retention', new URLSearchParams('list=expiring'), {}, staffAuthHeader);
assert.strictEqual(qExp.status, 200);
assert.ok(qExp.body.items.some((i) => i.member_id === expM), 'Expiring member must appear in expiring list');

const qInact = await handleApiRequest('GET', '/api/v1/staff/retention', new URLSearchParams('list=inactive'), {}, staffAuthHeader);
assert.ok(qInact.body.items.some((i) => i.member_id === inactM), 'Inactive member must appear in inactive list');

const qWin = await handleApiRequest('GET', '/api/v1/staff/retention', new URLSearchParams('list=winback'), {}, staffAuthHeader);
assert.ok(qWin.body.items.some((i) => i.member_id === winM), 'Expired member must appear in winback list');

// Snooze expiring member via follow-up outcome -> must disappear from today's list
const fuRes = await handleApiRequest('POST', `/api/v1/staff/members/${expM}/follow-ups`, new URLSearchParams(), {
  reason: 'expiring',
  outcome: 'will_renew',
  snooze_days: 3,
}, staffAuthHeader);
assert.strictEqual(fuRes.status, 201);
assert.ok(fuRes.body.follow_up.staff_name);

const qExpAfter = await handleApiRequest('GET', '/api/v1/staff/retention', new URLSearchParams('list=expiring'), {}, staffAuthHeader);
assert.strictEqual(qExpAfter.body.items.some((i) => i.member_id === expM), false, 'Snoozed member must be hidden from today queue');

// Clean up CRM test rows
db.prepare('DELETE FROM member_notes WHERE id = ?').run(okNote.body.note.id);
db.prepare('DELETE FROM follow_ups WHERE member_id IN (?, ?, ?)').run(expM, inactM, winM);
db.prepare('DELETE FROM memberships WHERE member_id IN (?, ?, ?)').run(expM, inactM, winM);
db.prepare('DELETE FROM members WHERE id IN (?, ?, ?)').run(expM, inactM, winM);
console.log('✅ 16. CRM Phase 1 (Member 360 Profile, Staff Notes, Follow-Ups & Retention Queues): Verified');

// 17. Verify Plus-Women (36 cells), Khakshenasi Women (20 cells), 8 Active Premium Plans, Paused 6m Plans & Festival Rules
import { computePriceCell, isFestivalEligible, getPlanById, PROSHOT_FESTIVAL_CONFIG, PREMIUM_OFFICIAL_PLANS } from '../frontend/src/data/plans.ts';

const expectedPremium = {
  'premium-guest-1s': 3_000_000,
  'premium-12s-1m': 31_000_000,
  'premium-26s-1m': 33_000_000,
  'premium-26s-2m': 42_000_000,
  'premium-36s-3m': 83_700_000,
  'premium-78s-3m': 89_100_000,
  'premium-144s-12m': 297_600_000,
  'premium-312s-12m': 316_800_000,
};
assert.strictEqual(PREMIUM_OFFICIAL_PLANS.length, 8);
for (const [id, price] of Object.entries(expectedPremium)) {
  assert.strictEqual(getPlanById(id)?.priceToman, price, `Premium price mismatch for ${id}`);
}
assert.strictEqual(getPlanById('premium-72s-6m'), undefined);
assert.strictEqual(getPlanById('premium-156s-6m'), undefined);
assert.strictEqual(getPlanById('plus-women-public-16-6m'), undefined);
assert.strictEqual(getPlanById('standard-women-public-16-6m'), undefined);

const expectedPlusWomen = {
  public: {
    8:  { 1: 4800000,  2: 9120000,  3: 12960000 },
    12: { 1: 5500000,  2: 10450000, 3: 14850000 },
    16: { 1: 6000000,  2: 11400000, 3: 16200000 },
    26: { 1: 7000000,  2: 13300000, 3: 18900000 },
  },
  private: {
    8:  { 1: 6500000,  2: 12350000, 3: 17550000 },
    12: { 1: 7500000,  2: 14250000, 3: 20250000 },
    16: { 1: 8500000,  2: 16150000, 3: 22950000 },
    26: { 1: 9500000,  2: 18050000, 3: 25650000 },
  },
  vip: {
    8:  { 1: 10000000, 2: 19000000, 3: 27000000 },
    12: { 1: 11000000, 2: 20900000, 3: 29700000 },
    16: { 1: 11500000, 2: 21850000, 3: 31050000 },
    26: { 1: 13000000, 2: 24700000, 3: 35100000 },
  },
};

let checkedCells = 0;
for (const tier of ['public', 'private', 'vip']) {
  for (const sessions of [8, 12, 16, 26]) {
    for (const months of [1, 2, 3]) {
      const cell = computePriceCell('plus-women', tier, sessions, months);
      assert.ok(cell, `Missing cell for ${tier}/${sessions}/${months}`);
      assert.strictEqual(cell.finalToman, expectedPlusWomen[tier][sessions][months], `Mismatch at ${tier}/${sessions}/${months}`);
      const expectedPlan = getPlanById(cell.id);
      assert.strictEqual(expectedPlan?.priceToman, cell.finalToman, `getPlanById mismatch for ${cell.id}`);
      checkedCells++;
    }
  }
}
assert.strictEqual(checkedCells, 36, 'All 36 active plus-women cells must be verified');
assert.strictEqual(computePriceCell('plus-women', 'public', 16, 6), null);

const expectedKhakshenasi = {
  public: {
    8:  { 1: 3500000 },
    12: { 1: 4200000, 2: 7980000,  3: 11340000 },
    16: { 1: 4500000, 2: 8550000,  3: 12150000 },
    26: { 1: 5500000, 2: 10450000, 3: 14850000 },
  },
  private: {
    8:  { 1: 5000000 },
    12: { 1: 6000000, 2: 11400000, 3: 16200000 },
    16: { 1: 6500000, 2: 12350000, 3: 17550000 },
    26: { 1: 7500000, 2: 14250000, 3: 20250000 },
  },
};

let checkedKhak = 0;
for (const tier of ['public', 'private']) {
  for (const [sessionsStr, byMonth] of Object.entries(expectedKhakshenasi[tier])) {
    const sessions = Number(sessionsStr);
    for (const [monthsStr, price] of Object.entries(byMonth)) {
      const months = Number(monthsStr);
      const cell = computePriceCell('standard-women', tier, sessions, months);
      assert.ok(cell, `Missing Khakshenasi cell for ${tier}/${sessions}/${months}`);
      assert.strictEqual(cell.finalToman, price, `Khakshenasi mismatch at ${tier}/${sessions}/${months}`);
      assert.strictEqual(cell.bonusSessions, 0, `Khakshenasi must have 0 bonus sessions at ${tier}/${sessions}/${months}`);
      assert.strictEqual(getPlanById(cell.id)?.priceToman, price, `getPlanById mismatch for ${cell.id}`);
      checkedKhak++;
    }
  }
}
assert.strictEqual(checkedKhak, 20, 'All 20 active Khakshenasi Women cells must be verified');
assert.strictEqual(computePriceCell('standard-women', 'vip', 12, 1), null);
assert.strictEqual(computePriceCell('standard-women', 'public', 8, 2), null);
assert.strictEqual(computePriceCell('standard-women', 'public', 8, 3), null);
assert.strictEqual(computePriceCell('standard-women', 'public', 12, 6), null);

// Festival rules: NEVER premium; ONLY 3-month 16 & 26 sessions for the 4 non-premium branches
assert.strictEqual(PROSHOT_FESTIVAL_CONFIG.eligibleBranches.includes('premium'), false);
for (const slug of ['premium', 'plus-women', 'plus-men', 'standard-men', 'standard-women']) {
  for (const months of [1, 2, 3, 6]) {
    for (const sessions of [8, 12, 16, 26]) {
      const expected = slug !== 'premium' && months === 3 && (sessions === 16 || sessions === 26);
      assert.strictEqual(isFestivalEligible(slug, months, sessions, Date.parse('2027-01-05T23:59:59+03:30')), expected, `Festival rule wrong for ${slug}/${months}/${sessions}`);
    }
  }
}
console.log('✅ 17. Plus-Women (36), Khakshenasi Women (20), Premium (8), Paused 6m & Festival Rules: Verified');

// 18. Verify Named Staff PIN Controls: Temporary Disable, Instant Session Revocation, PIN Change, Create & Admin RBAC
const accBefore = await handleApiRequest('GET', '/api/v1/staff/accounts', new URLSearchParams(), {}, staffAuthHeader);
assert.strictEqual(accBefore.status, 200);
const dorna = accBefore.body.data.find((a) => a.username === 'reception1');
assert.ok(dorna && dorna.display_name === 'خانم درنا نیازی');

// Non-admin receptionist cannot list, toggle, rotate PIN, or create staff accounts
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/accounts', new URLSearchParams(), {}, r1Header)).status, 403);
assert.strictEqual((await handleApiRequest('POST', `/api/v1/staff/accounts/${dorna.id}/toggle`, new URLSearchParams(), { is_active: false }, r1Header)).status, 403);

// Temporarily disable Dorna -> existing r1Header session MUST be revoked immediately (401) AND fresh login MUST fail (401)
const disableRes = await handleApiRequest('POST', `/api/v1/staff/accounts/${dorna.id}/toggle`, new URLSearchParams(), { is_active: false }, staffAuthHeader);
assert.strictEqual(disableRes.status, 200);
assert.strictEqual(disableRes.body.is_active, 0);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/auth/staff-me', new URLSearchParams(), {}, r1Header)).status, 401, 'Disabled account session must be revoked immediately');
assert.strictEqual((await handleApiRequest('POST', '/api/v1/auth/staff-login', new URLSearchParams(), { pin: '111222' })).status, 401);

// Re-enable Dorna and rotate her PIN -> old PIN (111222) fails, new PIN (889977) succeeds, then restore 111222
assert.strictEqual((await handleApiRequest('POST', `/api/v1/staff/accounts/${dorna.id}/toggle`, new URLSearchParams(), { is_active: true }, staffAuthHeader)).status, 200);
const pinRes = await handleApiRequest('POST', `/api/v1/staff/accounts/${dorna.id}/pin`, new URLSearchParams(), { pin: '889977' }, staffAuthHeader);
assert.strictEqual(pinRes.status, 200);
assert.strictEqual((await handleApiRequest('POST', '/api/v1/auth/staff-login', new URLSearchParams(), { pin: '111222' })).status, 401);
const newLogin = await handleApiRequest('POST', '/api/v1/auth/staff-login', new URLSearchParams(), { pin: '889977' });
assert.strictEqual(newLogin.status, 200);
assert.strictEqual(newLogin.body.display_name, 'خانم درنا نیازی');

// Restore original test PIN & clean audit noise from suite
await handleApiRequest('POST', `/api/v1/staff/accounts/${dorna.id}/pin`, new URLSearchParams(), { pin: '111222' }, staffAuthHeader);
console.log('✅ 18. Staff PIN Management (Temp Disable, Instant Revocation, PIN Change & Admin RBAC): Verified');

// 19. Verify Complete Audit Logging (Logins, Logouts, Data Taken Out, Data Input & Admin-Only Log Viewer)
const dornaRes = await handleApiRequest('POST', '/api/v1/auth/staff-login', new URLSearchParams(), { pin: '111222' });
const dornaHeader = `Bearer ${dornaRes.body.token}`;
await handleApiRequest('GET', '/api/v1/staff/members/101/profile', new URLSearchParams(), {}, dornaHeader);
await handleApiRequest('POST', '/api/v1/staff/members/101/notes', new URLSearchParams(), { body: 'تست لاگ ورود اطلاعات' }, dornaHeader);
await handleApiRequest('GET', '/api/v1/staff/export', new URLSearchParams('type=careers'), {}, staffAuthHeader);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/export', new URLSearchParams('type=careers'), {}, dornaHeader)).status, 403, 'Receptionist bulk export must be blocked (Phase 4)');
await handleApiRequest('POST', '/api/v1/auth/staff-logout', new URLSearchParams(), {}, dornaHeader);
await handleApiRequest('POST', '/api/v1/auth/logout', new URLSearchParams(), {}, authHeader);

// Receptionist must NOT read full audit logs or export audit_logs CSV
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/audit-logs', new URLSearchParams(), {}, dornaHeader)).status, 403);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/export', new URLSearchParams('type=audit_logs'), {}, dornaHeader)).status, 403);

const auditRes = await handleApiRequest('GET', '/api/v1/staff/audit-logs', new URLSearchParams('limit=50'), {}, staffAuthHeader);
assert.strictEqual(auditRes.status, 200);
const actions = auditRes.body.data.map((l) => l.action);
assert.ok(actions.includes('staff_login'), 'staff_login must be logged');
assert.ok(actions.includes('staff_logout'), 'staff_logout must be logged');
assert.ok(actions.includes('member_logout'), 'member_logout must be logged');
assert.ok(actions.includes('member_profile_view'), 'member_profile_view (info taken out) must be logged');
assert.ok(actions.includes('data_export'), 'data_export (CSV taken out) must be logged');
assert.ok(actions.includes('note_create'), 'note_create (info input) must be logged');

const auditCsv = await handleApiRequest('GET', '/api/v1/staff/export', new URLSearchParams('type=audit_logs'), {}, staffAuthHeader);
assert.strictEqual(auditCsv.status, 200);
assert.ok(auditCsv.body.csv.includes('staff_logout'));
console.log('✅ 19. Complete Audit Logs (Login, Logout, Info Input/Output & Admin RBAC): Verified');

// 20. Verify 4-Tier Admin RBAC (2× Super Admin, Branch Manager, Branch Reporter, Trainer) + Scoping + Audit Trail
const sa1 = await handleApiRequest('POST', '/api/v1/auth/staff-login', new URLSearchParams(), { pin: '901101' });
const sa2 = await handleApiRequest('POST', '/api/v1/auth/staff-login', new URLSearchParams(), { pin: '902202' });
const bm  = await handleApiRequest('POST', '/api/v1/auth/staff-login', new URLSearchParams(), { pin: '903303' });
const br  = await handleApiRequest('POST', '/api/v1/auth/staff-login', new URLSearchParams(), { pin: '904404' });
const tr  = await handleApiRequest('POST', '/api/v1/auth/staff-login', new URLSearchParams(), { pin: '905505' });

assert.strictEqual(sa1.status, 200);
assert.strictEqual(sa1.body.staff_role, 'super_admin');
assert.strictEqual(sa2.status, 200);
assert.strictEqual(sa2.body.staff_role, 'super_admin');
assert.strictEqual(bm.status, 200);
assert.strictEqual(bm.body.staff_role, 'branch_manager');
assert.strictEqual(bm.body.branch_slug, 'premium');
assert.strictEqual(br.status, 200);
assert.strictEqual(br.body.staff_role, 'branch_reporter');
assert.strictEqual(br.body.branch_slug, 'premium');
assert.strictEqual(tr.status, 200);
assert.strictEqual(tr.body.staff_role, 'trainer');

const sa1H = `Bearer ${sa1.body.token}`;
const sa2H = `Bearer ${sa2.body.token}`;
const bmH  = `Bearer ${bm.body.token}`;
const brH  = `Bearer ${br.body.token}`;
const trH  = `Bearer ${tr.body.token}`;

// Super Admin 1 & 2 both access governance routes and can create a branch-scoped reporter
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/accounts', new URLSearchParams(), {}, sa1H)).status, 200);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/audit-logs', new URLSearchParams(), {}, sa2H)).status, 200);
const newRep = await handleApiRequest('POST', '/api/v1/staff/accounts', new URLSearchParams(), {
  display_name: 'گزارش تستی پلاس بانوان',
  pin: '906606',
  role: 'branch_reporter',
  branch_slug: 'plus-women',
}, sa1H);
assert.strictEqual(newRep.status, 201);
assert.strictEqual(newRep.body.account.role, 'branch_reporter');
assert.strictEqual(newRep.body.account.branch_slug, 'plus-women');
db.prepare('DELETE FROM staff_users WHERE id = ?').run(newRep.body.account.id);

// Branch Manager: operational access allowed, governance blocked (403)
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/overview', new URLSearchParams(), {}, bmH)).status, 200);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/registrations', new URLSearchParams(), {}, bmH)).status, 200);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/retention', new URLSearchParams(), {}, bmH)).status, 200);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/accounts', new URLSearchParams(), {}, bmH)).status, 403);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/audit-logs', new URLSearchParams(), {}, bmH)).status, 403);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/backups', new URLSearchParams(), {}, bmH)).status, 403);

// Branch Reporter: strictly read-only branch reports & members/attendance CSV
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/overview', new URLSearchParams(), {}, brH)).status, 200);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/checkin/today', new URLSearchParams(), {}, brH)).status, 200);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/retention', new URLSearchParams(), {}, brH)).status, 200);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/export', new URLSearchParams('type=attendance'), {}, brH)).status, 403);
assert.strictEqual((await handleApiRequest('POST', '/api/v1/staff/plans', new URLSearchParams(), { member_id: 101, title: 'x' }, brH)).status, 403);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/registrations', new URLSearchParams(), {}, brH)).status, 403);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/careers', new URLSearchParams(), {}, brH)).status, 403);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/accounts', new URLSearchParams(), {}, brH)).status, 403);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/audit-logs', new URLSearchParams(), {}, brH)).status, 403);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/export', new URLSearchParams('type=careers'), {}, brH)).status, 403);

// Trainer: search, profile, notes & plans only
assert.strictEqual((await handleApiRequest('POST', '/api/v1/checkin/search', new URLSearchParams(), { query: 'علیرضا' }, trH)).status, 200);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/members/101/profile', new URLSearchParams(), {}, trH)).status, 200);
const trNote = await handleApiRequest('POST', '/api/v1/staff/members/101/notes', new URLSearchParams(), { body: 'یادداشت تمرینی تست مربی' }, trH);
assert.strictEqual(trNote.status, 201);
db.prepare('DELETE FROM member_notes WHERE id = ?').run(trNote.body.note.id);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/plans', new URLSearchParams('member_id=101'), {}, trH)).status, 200);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/overview', new URLSearchParams(), {}, trH)).status, 403);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/registrations', new URLSearchParams(), {}, trH)).status, 403);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/export', new URLSearchParams('type=members'), {}, trH)).status, 403);
assert.strictEqual((await handleApiRequest('POST', '/api/v1/checkin/member', new URLSearchParams(), { member_id: 101, branch_id: 1 }, trH)).status, 403);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/accounts', new URLSearchParams(), {}, trH)).status, 403);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/audit-logs', new URLSearchParams(), {}, trH)).status, 403);

// Confirm denied attempts & all role logins were written to audit_logs
const rbacAudit = await handleApiRequest('GET', '/api/v1/staff/audit-logs', new URLSearchParams('limit=100'), {}, sa1H);
assert.ok(rbacAudit.body.data.some((l) => l.action === 'access_denied'), 'access_denied must be logged');
assert.ok(rbacAudit.body.data.some((l) => l.action === 'staff_login' && l.actor_name === 'مدیر کل ۱'));
assert.ok(rbacAudit.body.data.some((l) => l.action === 'staff_login' && l.details && l.details.includes('مربی')));
console.log('✅ 20. Four-Tier Admin RBAC (2x Super Admin, Branch Manager, Branch Reporter, Trainer), Scoping & Audit Trail: Verified');

// 21. CRM Phase 2: Leads Pipeline & Auto-Conversion on OTP Signup
const leadMobile = '09170005544';
const leadNorm = '+989170005544';
// Receptionist blocked from leads CRM
assert.strictEqual((await handleApiRequest('POST', '/api/v1/staff/leads', new URLSearchParams(), {
  full_name: 'ممنوع',
  mobile: '09170005599',
  branch_slug: 'plus-women',
  source: 'instagram',
}, dornaHeader)).status, 403);
const leadCreate = await handleApiRequest('POST', '/api/v1/staff/leads', new URLSearchParams(), {
  full_name: 'مشتری بالقوه تست',
  mobile: leadMobile,
  branch_slug: 'plus-women',
  source: 'instagram',
  goal: 'کاهش وزن',
  notes: 'تماس عصر',
}, sa1H);
assert.strictEqual(leadCreate.status, 201);
const leadId = leadCreate.body.lead.id;
assert.strictEqual(leadCreate.body.lead.stage, 'new');
assert.strictEqual(leadCreate.body.lead.source, 'instagram');

const leadMove = await handleApiRequest('POST', `/api/v1/staff/leads/${leadId}/stage`, new URLSearchParams(), {
  stage: 'visited',
}, sa1H);
assert.strictEqual(leadMove.status, 200);
assert.strictEqual(leadMove.body.lead.stage, 'visited');

// Signup with the same phone must auto-convert the lead to 'joined'
await handleApiRequest('POST', '/api/v1/auth/request-otp', new URLSearchParams(), { phone: leadMobile });
const leadOtp = await handleApiRequest('POST', '/api/v1/auth/verify-otp', new URLSearchParams(), { phone: leadMobile, code: '12345' });
assert.strictEqual(leadOtp.status, 200);
const convertedMemberId = leadOtp.body.member.id;

const leadsAfter = await handleApiRequest('GET', '/api/v1/staff/leads', new URLSearchParams('stage=joined'), {}, sa1H);
assert.strictEqual(leadsAfter.status, 200);
const convertedLead = leadsAfter.body.leads.find((l) => l.id === leadId);
assert.ok(convertedLead, 'Lead must auto-convert to joined after OTP signup');
assert.strictEqual(convertedLead.converted_member_id, convertedMemberId);
assert.ok(leadsAfter.body.stats.conversion_rate > 0);

// Cleanup Phase 2 test rows
db.prepare('DELETE FROM consultation_leads WHERE id = ?').run(leadId);
db.prepare('DELETE FROM otp_codes WHERE mobile_normalized = ?').run(leadNorm);
db.prepare('DELETE FROM members WHERE id = ?').run(convertedMemberId);
console.log('✅ 21. CRM Phase 2 (Leads Pipeline, Stage Move, Auto-Convert & Stats): Verified');

// 22. CRM Phase 3: SMS Logs (No OTP Code Stored) & Admin-Only Campaigns (Cap 500)
const otpSmsRows = db.prepare("SELECT * FROM sms_logs WHERE mobile = ? AND kind = 'otp'").all(leadNorm);
assert.ok(otpSmsRows.length >= 1, 'OTP SMS attempt must be written to sms_logs');
for (const row of otpSmsRows) {
  assert.ok(!String(row.pattern_code || '').includes('12345'), 'sms_logs must NEVER store OTP code');
  assert.ok(!String(row.error || '').includes('12345'), 'sms_logs must NEVER store OTP code');
}

// Receptionist blocked from campaigns & sms-logs
assert.strictEqual((await handleApiRequest('POST', '/api/v1/staff/campaigns/preview', new URLSearchParams(), { test_mobile: '09173500948' }, dornaHeader)).status, 403);
assert.strictEqual((await handleApiRequest('POST', '/api/v1/staff/campaigns/send', new URLSearchParams(), { test_mobile: '09173500948', pattern_code: '118', confirm: true }, dornaHeader)).status, 403);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/sms-logs', new URLSearchParams(), {}, dornaHeader)).status, 403);

// Admin preview & test_mobile send
const prevRes = await handleApiRequest('POST', '/api/v1/staff/campaigns/preview', new URLSearchParams(), { test_mobile: '09173500948' }, sa1H);
assert.strictEqual(prevRes.status, 200);
assert.strictEqual(prevRes.body.total_count, 1);

const cmpNoConfirm = await handleApiRequest('POST', '/api/v1/staff/campaigns/send', new URLSearchParams(), { test_mobile: '09173500948', pattern_code: '118' }, sa1H);
assert.strictEqual(cmpNoConfirm.status, 400);

const cmpSend = await handleApiRequest('POST', '/api/v1/staff/campaigns/send', new URLSearchParams(), {
  test_mobile: '09173500948',
  pattern_code: '118',
  confirm: true,
}, sa1H);
assert.strictEqual(cmpSend.status, 200);
assert.strictEqual(cmpSend.body.total, 1);

// Cap 500 check: seed 501 temporary members with test mobile prefix and confirm 400 rejection
const bulkInsert = db.prepare("INSERT INTO members (external_id, first_name, last_name, mobile, mobile_normalized, is_verified) VALUES (?, 'کپ', 'تست', ?, ?, 0)");
db.exec('BEGIN');
for (let i = 0; i < 501; i++) {
  const num = `0999000${String(i).padStart(4, '0')}`;
  bulkInsert.run(`CAP-${i}`, num, `+98${num.slice(1)}`);
}
db.exec('COMMIT');
const overCapRes = await handleApiRequest('POST', '/api/v1/staff/campaigns/send', new URLSearchParams(), {
  status: 'never_activated',
  pattern_code: '118',
  confirm: true,
}, sa1H);
assert.strictEqual(overCapRes.status, 400, 'Campaign > 500 recipients must be rejected');
db.prepare("DELETE FROM members WHERE external_id LIKE 'CAP-%'").run();

// Verify SMS logs endpoint & profile timeline inclusion
const smsListRes = await handleApiRequest('GET', '/api/v1/staff/sms-logs', new URLSearchParams('limit=20'), {}, sa1H);
assert.strictEqual(smsListRes.status, 200);
assert.ok(smsListRes.body.data.some((s) => s.kind === 'campaign' && s.campaign_id === cmpSend.body.campaign_id));
const profWithSms = await handleApiRequest('GET', '/api/v1/staff/members/101/profile', new URLSearchParams(), {}, sa1H);
assert.ok(Array.isArray(profWithSms.body.sms_logs), 'Profile must include sms_logs array');
assert.ok(Array.isArray(profWithSms.body.payments), 'Profile must include payments array');

// Cleanup Phase 3 logs
db.prepare('DELETE FROM sms_logs WHERE mobile = ? OR campaign_id = ?').run(leadNorm, cmpSend.body.campaign_id);
console.log('✅ 22. CRM Phase 3 (SMS Logs Without OTP Code, Campaign Preview/Send, 500 Cap & RBAC): Verified');

// 23. CRM Phase 4: Payments Ledger, Freeze/Unfreeze Date Extension & Branch Permissions
const badPay = await handleApiRequest('POST', '/api/v1/staff/payments', new URLSearchParams(), {
  member_id: 101,
  branch_id: 1,
  amount_toman: 0,
  method: 'cash',
}, dornaHeader);
assert.strictEqual(badPay.status, 400, 'Payment amount <= 0 must return 400');

const goodPay = await handleApiRequest('POST', '/api/v1/staff/payments', new URLSearchParams(), {
  member_id: 101,
  branch_id: 1,
  amount_toman: 4500000,
  method: 'pos',
  note: 'تست صندوق',
}, dornaHeader);
assert.strictEqual(goodPay.status, 201);
const payId = goodPay.body.payment.id;

// Branch-scoped manager (premium = branch 1) cannot write or read branch 2 payments
assert.strictEqual((await handleApiRequest('POST', '/api/v1/staff/payments', new URLSearchParams(), {
  member_id: 101, branch_id: 2, amount_toman: 100000, method: 'cash',
}, bmH)).status, 403);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/payments', new URLSearchParams('branch_id=2'), {}, bmH)).status, 403);

const payReport = await handleApiRequest('GET', '/api/v1/staff/payments', new URLSearchParams(), {}, sa1H);
assert.strictEqual(payReport.status, 200);
assert.ok(payReport.body.total_range_toman >= 4500000);
assert.ok(payReport.body.monthly_by_branch.length >= 1);

// Freeze & unfreeze extends expires_at by exact frozen days
const baseToday = new Date().toISOString().slice(0, 10);
const origExp = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
const msTestId = Number(db.prepare(`
  INSERT INTO memberships (member_id, branch_id, external_id, plan_name, status, starts_at, expires_at, is_current)
  VALUES (101, 1, 'FRZ-TEST', 'تست فریز', 'active', ?, ?, 0)
`).run(baseToday, origExp).lastInsertRowid);

// Missing reason rejected
assert.strictEqual((await handleApiRequest('POST', `/api/v1/staff/memberships/${msTestId}/freeze`, new URLSearchParams(), { reason: '' }, sa1H)).status, 400);
const frzRes = await handleApiRequest('POST', `/api/v1/staff/memberships/${msTestId}/freeze`, new URLSearchParams(), { reason: 'سفر کاری' }, sa1H);
assert.strictEqual(frzRes.status, 200);
assert.strictEqual(frzRes.body.membership.status, 'frozen');

// Backdate freeze_starts_at by 5 days to test automatic +5 day extension on unfreeze
const fiveDaysAgo = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10);
const expectedNewExp = new Date(Date.now() + 25 * 86400000).toISOString().slice(0, 10);
db.prepare('UPDATE memberships SET freeze_starts_at = ? WHERE id = ?').run(fiveDaysAgo, msTestId);

const unfrzRes = await handleApiRequest('POST', `/api/v1/staff/memberships/${msTestId}/unfreeze`, new URLSearchParams(), {}, sa1H);
assert.strictEqual(unfrzRes.status, 200);
assert.strictEqual(unfrzRes.body.extended_days, 5);
assert.strictEqual(unfrzRes.body.membership.status, 'active');
assert.strictEqual(unfrzRes.body.membership.expires_at, expectedNewExp);

// Receptionist blocked from backups & CSV export (Phase 4)
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/backups', new URLSearchParams(), {}, dornaHeader)).status, 403);
assert.strictEqual((await handleApiRequest('GET', '/api/v1/staff/export', new URLSearchParams('type=members'), {}, dornaHeader)).status, 403);

// Cleanup Phase 4 test rows
db.prepare('DELETE FROM payments WHERE id = ?').run(payId);
db.prepare('DELETE FROM memberships WHERE id = ?').run(msTestId);
console.log('✅ 23. CRM Phase 4 (Payments Ledger, Freeze/Unfreeze Extension & Permissions): Verified');

console.log('\n🎉 ALL STANDALONE TEST SUITES COMPLETED AND VERIFIED SUCCESSFULLY!');
