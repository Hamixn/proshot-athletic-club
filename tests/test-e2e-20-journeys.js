import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const PORT = 3199;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const API_BASE = `${BASE_URL}/api/v1`;

// Minimal valid 1x1 PNG data URL
const VALID_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

// Non-prod default PINs seeded automatically when NODE_ENV !== 'production'
const PINS = {
  superAdmin1: '901101',
  branchManager: '903303',
  branchReporter: '904404',
  trainer: '905505',
  reception1: '111222',
};

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proshot-20j-'));
const startTime = Date.now();

const serverProc = spawn(
  process.execPath,
  ['--experimental-strip-types', 'server/index.ts'],
  {
    cwd: path.resolve(import.meta.dirname, '..'),
    env: {
      ...process.env,
      PORT: String(PORT),
      NODE_ENV: 'test',
      PROSHOT_DATA_DIR: tempDataDir,
      PANELPAYAMAK_API_KEY: '', // Zero real SMS dispatched
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  }
);

let serverStderr = '';
serverProc.stderr.on('data', (chunk) => {
  serverStderr += chunk.toString();
});

async function http(method, endpoint, { token, body, headers } = {}) {
  const reqHeaders = { ...(headers || {}) };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  if (body !== undefined) reqHeaders['Content-Type'] = 'application/json';
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text };
}

async function waitForServer(timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${API_BASE}/health`);
      if (r.status === 200) return;
    } catch {
      // Retry until listening
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Server failed to start on ${API_BASE}. stderr=${serverStderr}`);
}

async function loginMember(phone) {
  const req = await http('POST', '/auth/request-otp', { body: { phone } });
  assert.strictEqual(req.status, 200, `OTP request failed for ${phone}: ${req.text}`);
  const ver = await http('POST', '/auth/verify-otp', { body: { phone, code: '12345' } });
  assert.strictEqual(ver.status, 200, `OTP verify failed for ${phone}: ${ver.text}`);
  return ver.json;
}

async function loginStaff(pin) {
  const r = await http('POST', '/auth/staff-login', { body: { pin } });
  assert.strictEqual(r.status, 200, `Staff login failed: ${r.text}`);
  return r.json;
}

function logJourney(num, label) {
  console.log(`✅ Journey ${String(num).padStart(2, '0')}/20 — ${label}`);
}

function isoPlusDays(days) {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}

try {
  await waitForServer();
  console.log(`🚀 Running 20 End-to-End HTTP Customer Journeys against ${API_BASE} (isolated temp SQLite)...\n`);

  // Authenticate core staff roles upfront
  const sa = await loginStaff(PINS.superAdmin1);
  const bm = await loginStaff(PINS.branchManager);
  const br = await loginStaff(PINS.branchReporter);
  const tr = await loginStaff(PINS.trainer);
  const rec = await loginStaff(PINS.reception1);

  // Journey 1: Public Branch & Pricing Discovery
  const branchesRes = await http('GET', '/branches');
  assert.strictEqual(branchesRes.status, 200);
  assert.strictEqual(branchesRes.json.branches.length, 5);
  const j1Member = await loginMember('09172000001');
  const catRes = await http('GET', '/me/plans-catalog', { token: j1Member.token });
  assert.strictEqual(catRes.status, 200);
  assert.strictEqual(catRes.json.plans.length, 20);
  assert.strictEqual(catRes.json.plans.filter((p) => p.id.endsWith('-6m')).length, 0);
  assert.strictEqual(catRes.json.payment_accounts.length, 5);
  const nonPremAccounts = catRes.json.payment_accounts.filter((a) => a.branchSlug !== 'premium');
  assert.ok(nonPremAccounts.every((a) => a.cardNumber && a.alternateAccounts?.length >= 1));
  logJourney(1, 'Public Branch & Pricing Discovery (5 branches, 20 plans, 0 six-month, dual bank accounts)');

  // Journey 2: New Member OTP Signup + Mandatory Onboarding + SMS Log Privacy
  assert.strictEqual(j1Member.member.needs_profile, true);
  const onboardRes = await http('POST', '/me/profile', {
    token: j1Member.token,
    body: { first_name: 'مریم', last_name: 'نوری', date_of_birth: '1374/05/12' },
  });
  assert.strictEqual(onboardRes.status, 200);
  assert.strictEqual(onboardRes.json.member.needs_profile, false);
  const smsCheck = await http('GET', '/staff/sms-logs?limit=20', { token: sa.token });
  assert.strictEqual(smsCheck.status, 200);
  const otpLog = smsCheck.json.data.find((s) => s.kind === 'otp' && s.mobile === '+989172000001');
  assert.ok(otpLog, 'OTP SMS attempt must be logged');
  assert.ok(!String(otpLog.pattern_code || '').includes('12345'));
  assert.ok(!String(otpLog.error || '').includes('12345'));
  logJourney(2, 'New Member OTP Signup, Onboarding Profile & SMS Log Privacy (No OTP Code Stored)');

  // Journey 3: Card-to-Card Online Registration (Khakshenasi 3m 16s) -> Receipt View -> Approval -> Auto Payment
  const regSubmit = await http('POST', '/me/registrations', {
    token: j1Member.token,
    body: {
      branch_slug: 'standard-women',
      plan_id: 'standard-women-public-16-3m',
      amount_toman: 12150000,
      reference_code: 'REF-J3-9901',
      receipt_image: VALID_PNG_DATA_URL,
    },
  });
  assert.strictEqual(regSubmit.status, 200);
  const regId = regSubmit.json.registration.id;
  const rcptView = await http('GET', `/staff/registrations/${regId}/receipt`, { token: rec.token });
  assert.strictEqual(rcptView.status, 200);
  assert.ok(rcptView.json.data_url.startsWith('data:image/png;base64,'));
  const approveRes = await http('POST', `/staff/registrations/${regId}/review`, {
    token: rec.token,
    body: { action: 'approve', staff_note: 'واریز تأیید شد' },
  });
  assert.strictEqual(approveRes.status, 200);
  assert.strictEqual(approveRes.json.membership.status, 'active');
  const firstExpiresAt = approveRes.json.membership.expires_at;
  const j3Pay = await http('GET', '/staff/payments', { token: sa.token });
  assert.ok(j3Pay.json.payments.some((p) => p.registration_id === regId && p.method === 'card_to_card' && p.amount_toman === 12150000));
  logJourney(3, 'Khakshenasi Online Registration -> Receipt View -> Approval -> Auto card_to_card Payment');

  // Journey 4: Paused 6-Month Plan & Forged Receipt Image Rejection
  const pausedPlan = await http('POST', '/me/registrations', {
    token: j1Member.token,
    body: { branch_slug: 'standard-women', plan_id: 'standard-women-public-16-6m', receipt_image: VALID_PNG_DATA_URL },
  });
  assert.strictEqual(pausedPlan.status, 400);
  const badImg = await http('POST', '/me/registrations', {
    token: j1Member.token,
    body: { branch_slug: 'premium', plan_id: 'premium-12s-1m', receipt_image: 'data:image/png;base64,FAKE!!' },
  });
  assert.strictEqual(badImg.status, 400);
  logJourney(4, 'Paused 6-Month Plan & Forged Receipt Image Rejected (HTTP 400)');

  // Journey 5: Registration Rejection With Staff Note Visible to Member
  const reg2 = await http('POST', '/me/registrations', {
    token: j1Member.token,
    body: { branch_slug: 'premium', plan_id: 'premium-12s-1m', receipt_image: VALID_PNG_DATA_URL },
  });
  assert.strictEqual(reg2.status, 200);
  const reg2Id = reg2.json.registration.id;
  const rejRes = await http('POST', `/staff/registrations/${reg2Id}/review`, {
    token: rec.token,
    body: { action: 'reject', staff_note: 'تصویر رسید ناخواناست' },
  });
  assert.strictEqual(rejRes.status, 200);
  const myRegs = await http('GET', '/me/registrations', { token: j1Member.token });
  const rejectedEntry = myRegs.json.registrations.find((r) => r.id === reg2Id);
  assert.strictEqual(rejectedEntry.status, 'rejected');
  assert.strictEqual(rejectedEntry.staff_note, 'تصویر رسید ناخواناست');
  logJourney(5, 'Registration Rejection With Staff Note Visible to Member');

  // Journey 6: Dynamic HMAC QR Check-In + Anti-Replay Rejection + Attendance Log
  const qrRes = await http('GET', '/me/qr', { token: j1Member.token });
  assert.strictEqual(qrRes.status, 200);
  const qrToken = qrRes.json.token;
  const scan1 = await http('POST', '/checkin/scan', {
    token: rec.token,
    body: { token: qrToken, branch_id: 5 },
  });
  assert.strictEqual(scan1.status, 200);
  assert.strictEqual(scan1.json.data.result, 'approved');
  const scanReplay = await http('POST', '/checkin/scan', {
    token: rec.token,
    body: { token: qrToken, branch_id: 5 },
  });
  assert.strictEqual(scanReplay.status, 400);
  assert.strictEqual(scanReplay.json?.data?.result, 'denied_invalid_qr');
  assert.ok(String(scanReplay.json?.data?.message || '').includes('قبلاً'));
  const myAtt = await http('GET', '/me/attendance', { token: j1Member.token });
  assert.strictEqual(myAtt.status, 200);
  assert.ok(myAtt.json.records.length >= 1);
  logJourney(6, 'Dynamic HMAC QR Check-In, Anti-Replay Protection & Member Attendance History');

  // Journey 7: Early Renewal Stacking Remaining Membership Days
  const renReg = await http('POST', '/me/registrations', {
    token: j1Member.token,
    body: {
      branch_slug: 'standard-women',
      plan_id: 'standard-women-public-12-1m',
      amount_toman: 4200000,
      receipt_image: VALID_PNG_DATA_URL,
    },
  });
  assert.strictEqual(renReg.status, 200);
  const renApprove = await http('POST', `/staff/registrations/${renReg.json.registration.id}/review`, {
    token: rec.token,
    body: { action: 'approve' },
  });
  assert.strictEqual(renApprove.status, 200);
  const stackedMem = renApprove.json.membership;
  assert.strictEqual(stackedMem.starts_at, firstExpiresAt, 'Renewal must start at prior expires_at');
  assert.ok(stackedMem.expires_at > firstExpiresAt, 'Renewal must extend expires_at forward');
  logJourney(7, 'Early Renewal Stacks Remaining Membership Days Seamlessly');

  // Journey 8: Membership Freeze (Reason Required) + Unfreeze Date Extension (+7d)
  const activeMsId = stackedMem.id;
  const noReason = await http('POST', `/staff/memberships/${activeMsId}/freeze`, {
    token: sa.token,
    body: { reason: '' },
  });
  assert.strictEqual(noReason.status, 400);
  const frz = await http('POST', `/staff/memberships/${activeMsId}/freeze`, {
    token: sa.token,
    body: { reason: 'مسافرت یک‌هفته‌ای' },
  });
  assert.strictEqual(frz.status, 200);
  assert.strictEqual(frz.json.membership.status, 'frozen');
  const tempDb = new DatabaseSync(path.join(tempDataDir, 'proshot.sqlite'));
  tempDb.prepare('UPDATE memberships SET freeze_starts_at = ? WHERE id = ?').run(isoPlusDays(-7), activeMsId);
  const beforeExpMs = new Date(`${stackedMem.expires_at.slice(0, 10)}T00:00:00Z`).getTime();
  const expectedExpIso = new Date(beforeExpMs + 7 * 86400000).toISOString().slice(0, 10);
  const unfrz = await http('POST', `/staff/memberships/${activeMsId}/unfreeze`, {
    token: sa.token,
    body: {},
  });
  assert.strictEqual(unfrz.status, 200);
  assert.strictEqual(unfrz.json.extended_days, 7);
  assert.strictEqual(unfrz.json.membership.expires_at.slice(0, 10), expectedExpIso);
  logJourney(8, 'Membership Freeze (Reason Enforced) & Unfreeze Extends Expiry by Exact Frozen Days (+7d)');

  // Provision a CRM specialist for full CRM journeys (receptionists are front-desk only)
  const crmAcctRes = await http('POST', '/staff/accounts', {
    token: sa.token,
    body: { display_name: 'کارشناس CRM', pin: '906606', role: 'crm_specialist' },
  });
  assert.strictEqual(crmAcctRes.status, 201);
  const crm = await loginStaff('906606');
  assert.strictEqual(crm.staff_role, 'crm_specialist');

  // Journey 9: Instagram Lead Pipeline (new -> contacted -> visited) -> Auto-Convert on OTP Signup
  const igPhone = '09172000009';
  assert.strictEqual((await http('POST', '/staff/leads', {
    token: rec.token,
    body: { full_name: 'تست دسترسی', mobile: '09172000099', branch_slug: 'plus-women', source: 'instagram' },
  })).status, 403);
  const leadRes = await http('POST', '/staff/leads', {
    token: crm.token,
    body: { full_name: 'سارا اینستا', mobile: igPhone, branch_slug: 'plus-women', source: 'instagram', goal: 'فرم‌دهی' },
  });
  assert.strictEqual(leadRes.status, 201);
  const igLeadId = leadRes.json.lead.id;
  assert.strictEqual((await http('POST', `/staff/leads/${igLeadId}/stage`, { token: crm.token, body: { stage: 'contacted' } })).status, 200);
  assert.strictEqual((await http('POST', `/staff/leads/${igLeadId}/stage`, { token: crm.token, body: { stage: 'visited' } })).status, 200);
  const igMember = await loginMember(igPhone);
  const joinedLeads = await http('GET', '/staff/leads?stage=joined', { token: sa.token });
  const converted = joinedLeads.json.leads.find((l) => l.id === igLeadId);
  assert.ok(converted);
  assert.strictEqual(converted.converted_member_id, igMember.member.id);
  logJourney(9, 'Instagram Lead Pipeline (new→contacted→visited) Auto-Converts to Joined on OTP Signup');

  // Journey 10: Lost Lead Tracking With lost_reason & Filtered Query
  const lostLead = await http('POST', '/staff/leads', {
    token: crm.token,
    body: { full_name: 'مشتری انصرافی', mobile: '09172000010', branch_slug: 'plus-men', source: 'phone' },
  });
  assert.strictEqual(lostLead.status, 201);
  const lostMove = await http('POST', `/staff/leads/${lostLead.json.lead.id}/stage`, {
    token: crm.token,
    body: { stage: 'lost', lost_reason: 'دوری مسافت' },
  });
  assert.strictEqual(lostMove.status, 200);
  assert.strictEqual(lostMove.json.lead.lost_reason, 'دوری مسافت');
  const lostList = await http('GET', '/staff/leads?stage=lost&branch=plus-men', { token: sa.token });
  assert.ok(lostList.json.leads.some((l) => l.id === lostLead.json.lead.id));
  logJourney(10, 'Lost Lead Tracking With Reason & Branch/Stage Filtering');

  // Journey 11: Trainer Workflow (Search, Profile, Note, Plan) + RBAC Blocks
  const trSearch = await http('POST', '/checkin/search', { token: tr.token, body: { query: 'مریم' } });
  assert.strictEqual(trSearch.status, 200);
  assert.ok(trSearch.json.members.some((m) => m.id === j1Member.member.id));
  assert.strictEqual((await http('GET', `/staff/members/${j1Member.member.id}/profile`, { token: tr.token })).status, 200);
  const trNote = await http('POST', `/staff/members/${j1Member.member.id}/notes`, {
    token: tr.token,
    body: { body: 'تمرین اصلاحی هفته اول' },
  });
  assert.strictEqual(trNote.status, 201);
  const trPlan = await http('POST', '/staff/plans', {
    token: tr.token,
    body: { member_id: j1Member.member.id, branch_id: 5, plan_type: 'workout', title: 'برنامه فیتنس دی‌ماه', valid_month: '1405/10', content: 'روز اول: پا و شکم' },
  });
  assert.ok(trPlan.status === 200 || trPlan.status === 201);
  const myPlans = await http('GET', '/me/plans', { token: j1Member.token });
  assert.ok(myPlans.json.plans.some((p) => p.title === 'برنامه فیتنس دی‌ماه'));
  assert.strictEqual((await http('GET', '/staff/payments', { token: tr.token })).status, 403);
  assert.strictEqual((await http('GET', '/staff/export?type=members', { token: tr.token })).status, 403);
  assert.strictEqual((await http('POST', '/checkin/member', { token: tr.token, body: { member_id: j1Member.member.id, branch_id: 5 } })).status, 403);
  logJourney(11, 'Trainer Workflow (Search, Profile, Note, Plan Visible to Member) + 403 on Finance/Export/Check-In');

  // Journey 12: Member Feedback Submission -> Staff Reply -> Member Sees Reply
  const fbRes = await http('POST', '/me/feedback', {
    token: j1Member.token,
    body: { branch_id: 5, category: 'facility', rating: 5, subject: 'نظافت عالی', message: 'محیط بسیار تمیز و آرام بود.' },
  });
  assert.strictEqual(fbRes.status, 200);
  const fbId = fbRes.json.feedback.id;
  const replyRes = await http('POST', `/admin/feedback/${fbId}/reply`, {
    token: crm.token,
    body: { response: 'سپاس از انرژی خوب شما' },
  });
  assert.strictEqual(replyRes.status, 200);
  const myFb = await http('GET', '/me/feedback', { token: j1Member.token });
  assert.strictEqual(myFb.json.feedback.find((f) => f.id === fbId)?.staff_response, 'سپاس از انرژی خوب شما');
  logJourney(12, 'Member Feedback Submission -> Staff Reply -> Member Views Response');

  // Journey 13: Public Career Application -> Unauth 401 -> Staff Review 200
  const carPost = await http('POST', '/careers', {
    body: {
      full_name: 'ندا مربی',
      mobile: '09172000013',
      role: 'مربی فیتنس',
      branch_slug: 'standard-women',
      work_background: '۴ سال سابقه مربیگری تخصصی بانوان',
    },
  });
  assert.strictEqual(carPost.status, 200);
  assert.strictEqual((await http('GET', '/staff/careers')).status, 401);
  const carList = await http('GET', '/staff/careers', { token: crm.token });
  assert.strictEqual(carList.status, 200);
  assert.ok(carList.json.applications.some((a) => a.full_name === 'ندا مربی'));
  logJourney(13, 'Public Career Application -> Unauth 401 -> Staff Review 200');

  // Journey 14: Daily Retention Call List -> Follow-Up Snooze Hides Member
  const expMem = await loginMember('09172000014');
  tempDb.prepare(`
    INSERT INTO memberships (member_id, branch_id, external_id, plan_name, status, starts_at, expires_at, is_current)
    VALUES (?, 1, 'EXP-J14', 'اشتراک رو به انقضا', 'active', ?, ?, 1)
  `).run(expMem.member.id, isoPlusDays(-25), isoPlusDays(3));
  const retBefore = await http('GET', '/staff/retention?list=expiring&branch_id=1', { token: crm.token });
  assert.strictEqual(retBefore.status, 200);
  assert.ok(retBefore.json.items.some((r) => r.member_id === expMem.member.id));
  const fuRes = await http('POST', `/staff/members/${expMem.member.id}/follow-ups`, {
    token: crm.token,
    body: { reason: 'expiring', outcome: 'will_renew', snooze_days: 3 },
  });
  assert.strictEqual(fuRes.status, 201);
  const retAfter = await http('GET', '/staff/retention?list=expiring&branch_id=1', { token: crm.token });
  assert.ok(!retAfter.json.items.some((r) => r.member_id === expMem.member.id), 'Snoozed member must be hidden from queue');
  logJourney(14, 'Daily Retention Queue -> Follow-Up With Snooze Removes Member From Queue');

  // Journey 15: Receptionist Walk-In POS/Cash Payments, Zero Validation & Bulk Export Block
  assert.strictEqual((await http('POST', '/staff/payments', {
    token: rec.token,
    body: { member_id: j1Member.member.id, branch_id: 5, amount_toman: 0, method: 'cash' },
  })).status, 400);
  assert.strictEqual((await http('POST', '/staff/payments', {
    token: rec.token,
    body: { member_id: j1Member.member.id, branch_id: 5, amount_toman: 2500000, method: 'pos', note: 'خرید اشتراک تک‌ماهه' },
  })).status, 201);
  assert.strictEqual((await http('POST', '/staff/payments', {
    token: rec.token,
    body: { member_id: j1Member.member.id, branch_id: 5, amount_toman: 500000, method: 'cash', note: 'بوفه' },
  })).status, 201);
  const shiftRep = await http('GET', '/staff/payments', { token: rec.token });
  assert.strictEqual(shiftRep.status, 200);
  assert.ok(shiftRep.json.today_shift_total_toman >= 15150000);
  assert.strictEqual((await http('GET', '/staff/export?type=members', { token: rec.token })).status, 403);
  logJourney(15, 'Walk-In POS/Cash Payments, Zero Validation, Shift Total & Receptionist Export 403');

  // Journey 16: Branch Manager & Branch Reporter Strict Branch Scoping (Premium = branch 1)
  assert.strictEqual((await http('GET', '/staff/payments?branch_id=1', { token: bm.token })).status, 200);
  assert.strictEqual((await http('GET', '/staff/payments?branch_id=2', { token: bm.token })).status, 403);
  assert.strictEqual((await http('POST', '/staff/payments', {
    token: bm.token, body: { member_id: j1Member.member.id, branch_id: 2, amount_toman: 100000, method: 'cash' },
  })).status, 403);
  assert.strictEqual((await http('GET', '/staff/payments?branch_id=1', { token: br.token })).status, 200);
  assert.strictEqual((await http('POST', '/staff/payments', {
    token: br.token, body: { member_id: j1Member.member.id, branch_id: 1, amount_toman: 100000, method: 'cash' },
  })).status, 403);
  assert.strictEqual((await http('GET', '/staff/registrations', { token: br.token })).status, 403);
  assert.strictEqual((await http('GET', '/staff/export?type=attendance', { token: br.token })).status, 403);
  assert.strictEqual((await http('GET', '/staff/export?type=careers', { token: br.token })).status, 403);
  logJourney(16, 'Branch Manager & Reporter Strict Scoping (Branch 2 Blocked, Reporter Read-Only)');

  // Journey 17: Super Admin Targeted SMS Campaign Preview, Confirm Guard, Safe Send & RBAC
  assert.strictEqual((await http('POST', '/staff/campaigns/preview', { token: rec.token, body: { test_mobile: '09173500948' } })).status, 403);
  const cmpPrev = await http('POST', '/staff/campaigns/preview', { token: sa.token, body: { test_mobile: '09173500948' } });
  assert.strictEqual(cmpPrev.status, 200);
  assert.strictEqual(cmpPrev.json.total_count, 1);
  assert.strictEqual((await http('POST', '/staff/campaigns/send', {
    token: sa.token, body: { test_mobile: '09173500948', pattern_code: '118' },
  })).status, 400);
  const cmpSend = await http('POST', '/staff/campaigns/send', {
    token: sa.token, body: { test_mobile: '09173500948', pattern_code: '118', confirm: true },
  });
  assert.strictEqual(cmpSend.status, 200);
  assert.strictEqual(cmpSend.json.total, 1);
  const smsAfterCmp = await http('GET', '/staff/sms-logs?limit=20', { token: sa.token });
  assert.ok(smsAfterCmp.json.data.some((s) => s.kind === 'campaign' && s.campaign_id === cmpSend.json.campaign_id));
  logJourney(17, 'Super Admin SMS Campaign Preview, Confirm Guard, Safe Send & Logs');

  // Journey 18: Super Admin Staff Governance (Create -> Login -> Disable Revokes Token -> Rotate PIN)
  const createdStaff = await http('POST', '/staff/accounts', {
    token: sa.token,
    body: { display_name: 'پذیرش موقت تست', pin: '778899', role: 'branch_reporter', branch_slug: 'plus-women' },
  });
  assert.strictEqual(createdStaff.status, 201);
  const tmpId = createdStaff.json.account.id;
  const tmpLogin = await loginStaff('778899');
  assert.strictEqual((await http('GET', '/auth/staff-me', { token: tmpLogin.token })).status, 200);
  const disableRes = await http('POST', `/staff/accounts/${tmpId}/toggle`, { token: sa.token, body: { is_active: false } });
  assert.strictEqual(disableRes.status, 200);
  assert.strictEqual((await http('GET', '/auth/staff-me', { token: tmpLogin.token })).status, 401, 'Disabled staff token must be revoked instantly');
  assert.strictEqual((await http('POST', `/staff/accounts/${tmpId}/toggle`, { token: sa.token, body: { is_active: true } })).status, 200);
  assert.strictEqual((await http('POST', `/staff/accounts/${tmpId}/pin`, { token: sa.token, body: { pin: '889900' } })).status, 200);
  const tmpRelogin = await loginStaff('889900');
  assert.strictEqual(tmpRelogin.staff_role, 'branch_reporter');
  logJourney(18, 'Staff Governance: Create, Login, Disable Instant Revocation (401), Re-Enable & PIN Rotate');

  // Journey 19: Manual SQLite Backup, Complete Audit Trail & UTF-8 BOM Audit CSV Export
  const bkCreate = await http('POST', '/staff/backups', { token: sa.token, body: {} });
  assert.strictEqual(bkCreate.status, 201);
  const bkList = await http('GET', '/staff/backups', { token: sa.token });
  assert.ok(bkList.json.data.length >= 1);
  assert.strictEqual((await http('POST', '/auth/staff-logout', { token: tr.token })).status, 200);
  const auditAll = await http('GET', '/staff/audit-logs?limit=200', { token: sa.token });
  const actions = new Set(auditAll.json.data.map((l) => l.action));
  for (const required of ['staff_login', 'staff_logout', 'access_denied', 'lead_create', 'payment_create', 'membership_freeze', 'campaign_send']) {
    assert.ok(actions.has(required), `Missing required audit action: ${required}`);
  }
  const auditCsv = await http('GET', '/staff/export?type=audit_logs', { token: sa.token });
  assert.strictEqual(auditCsv.status, 200);
  assert.ok(auditCsv.json.csv.startsWith('\uFEFF'));
  logJourney(19, 'Manual SQLite Backup, Full Audit Trail (7 key actions) & UTF-8 BOM Audit CSV Export');

  // Journey 20: HTTP Edge-Case & Security Hardening (CORS, Malformed URI, Receipt Isolation, 401 Lockdown)
  const corsRes = await fetch(`${API_BASE}/branches`, {
    method: 'OPTIONS',
    headers: { Origin: 'https://proshotgym.ir', 'Access-Control-Request-Method': 'GET' },
  });
  assert.strictEqual(corsRes.status, 204);
  assert.strictEqual(corsRes.headers.get('access-control-allow-origin'), 'https://proshotgym.ir');
  const badUri = await fetch(`${BASE_URL}/%E0%A4%A`);
  assert.strictEqual(badUri.status, 400);
  // Confirm server is still alive right after malformed URI
  assert.strictEqual((await http('GET', '/health')).status, 200);
  // Cross-member receipt isolation
  const otherReceiptStatus = (await http('GET', `/me/registrations/${regId}/receipt`, { token: igMember.token })).status;
  assert.ok(otherReceiptStatus === 403 || otherReceiptStatus === 404);
  // Unauthenticated lockdown
  for (const ep of ['/me/profile', '/staff/overview', '/staff/accounts', '/staff/audit-logs', '/staff/payments']) {
    assert.strictEqual((await http('GET', ep)).status, 401, `Expected 401 unauth for ${ep}`);
  }
  logJourney(20, 'HTTP Security Hardening (CORS 204, Malformed URI 400 No-Crash, Receipt Isolation, 401 Lockdown)');

  tempDb.close();
  const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`\n🎉 ALL 20/20 END-TO-END HTTP CUSTOMER JOURNEYS PASSED IN ${elapsedSec}s!`);
} finally {
  serverProc.kill();
  await new Promise((r) => setTimeout(r, 250));
  try {
    fs.rmSync(tempDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
  } catch {
    // Ignore transient Windows handle lock on temp dir cleanup
  }
}
