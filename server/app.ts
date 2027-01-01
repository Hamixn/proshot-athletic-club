import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  db,
  initDatabase,
  RECEIPTS_DIR,
  BACKUPS_DIR,
  hashStaffPin,
  verifyStaffPin,
  createDatabaseBackup,
  listDatabaseBackups,
} from './db.ts';
import { normalizePhone, isValidIranianMobile } from '../frontend/src/lib/phone.ts';
import { toJalali, toPersianDigits, toLatinDigits } from '../frontend/src/lib/jalali.ts';
import {
  MEMBERSHIP_PLANS,
  BRANCH_PAYMENT_ACCOUNTS,
  getPlanById,
} from '../frontend/src/data/plans.ts';
import {
  getPanelPayamakConfig,
  registerSmsLogger,
  sendOtpSms,
  sendPatternSms,
  sendWelcomeSms,
  sendRenewalReminderSms,
  sendCareersReceivedSms,
  sendPlanReadySms,
  sendBirthdaySms,
  sendInactiveMissYouSms,
  sendWinbackSms,
} from './sms.ts';

initDatabase();

registerSmsLogger((rec) => {
  try {
    const mobileNorm = normalizePhone(rec.mobile);
    let memberId = rec.memberId ?? null;
    if (!memberId && mobileNorm) {
      const m = db.prepare('SELECT id FROM members WHERE mobile_normalized = ? LIMIT 1').get(mobileNorm) as { id: number } | undefined;
      memberId = m?.id ?? null;
    }
    db.prepare(`
      INSERT INTO sms_logs (member_id, mobile, pattern_code, kind, sent, error, campaign_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      memberId,
      mobileNorm || String(rec.mobile || ''),
      String(rec.patternCode || ''),
      String(rec.kind || 'pattern'),
      rec.sent ? 1 : 0,
      rec.error ? String(rec.error).slice(0, 250) : null,
      rec.campaignId ?? null
    );
  } catch {
    // Non-blocking SMS log write
  }
});

const QR_SECRET = process.env.PROSHOT_QR_SECRET || 'proshot_standalone_hmac_secret_v1';
const SESSION_SECRET = process.env.PROSHOT_SESSION_SECRET || 'proshot_session_secret_v1';
const STAFF_PIN = process.env.PROSHOT_STAFF_PIN || '24680';

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export type StaffRole =
  | 'super_admin'
  | 'branch_manager'
  | 'crm_specialist'
  | 'branch_reporter'
  | 'trainer'
  | 'receptionist';

const VALID_STAFF_ROLES = new Set<StaffRole>([
  'super_admin',
  'branch_manager',
  'crm_specialist',
  'branch_reporter',
  'trainer',
  'receptionist',
]);

export function normalizeStaffRole(raw?: string | null): StaffRole {
  if (raw === 'admin' || raw === 'super_admin') return 'super_admin';
  if (raw && VALID_STAFF_ROLES.has(raw as StaffRole)) return raw as StaffRole;
  return 'receptionist';
}

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  super_admin: 'مدیر کل',
  branch_manager: 'مدیر شعبه',
  crm_specialist: 'کارشناس CRM',
  branch_reporter: 'گزارش شعبه جداگانه',
  trainer: 'مربی',
  receptionist: 'پذیرش',
};

export const STAFF_ALLOWED_TABS: Record<StaffRole, string[]> = {
  super_admin: ['scanner', 'lookup', 'today', 'registrations', 'retention', 'leads', 'payments', 'overview', 'plans', 'feedback', 'careers', 'campaigns', 'accounts', 'audit'],
  branch_manager: ['scanner', 'lookup', 'today', 'registrations', 'retention', 'leads', 'payments', 'overview', 'plans', 'feedback', 'careers'],
  crm_specialist: ['lookup', 'today', 'registrations', 'retention', 'leads', 'payments', 'overview', 'feedback', 'careers', 'campaigns'],
  branch_reporter: ['overview', 'today', 'retention', 'payments'],
  trainer: ['plans', 'lookup'],
  receptionist: ['scanner', 'lookup', 'today', 'registrations', 'payments', 'plans'],
};

function checkStaffPermission(
  staffRole: StaffRole,
  method: string,
  endpoint: string,
  searchParams: URLSearchParams
): string | null {
  if (endpoint === '/auth/staff-me' || endpoint === '/auth/staff-logout') return null;
  if (staffRole === 'super_admin') return null;

  // Super-Admin-only governance routes
  if (
    endpoint.startsWith('/staff/accounts') ||
    endpoint === '/staff/audit-logs' ||
    endpoint.startsWith('/staff/backups') ||
    endpoint === '/staff/cleanup-test-data' ||
    endpoint === '/staff/members/import' ||
    (endpoint === '/staff/export' && searchParams.get('type') === 'audit_logs')
  ) {
    return 'این بخش صرفاً در اختیار مدیر کل است.';
  }

  // SMS campaigns & logs: Super Admin + CRM specialist only
  if (endpoint.startsWith('/staff/campaigns') || endpoint === '/staff/sms-logs') {
    return staffRole === 'crm_specialist'
      ? null
      : 'مدیریت پیامک گروهی و گزارش پیامک‌ها صرفاً در اختیار مدیر کل و کارشناس CRM است.';
  }

  // CSV export: strictly Super Admin, Branch Manager, and CRM Specialist
  if (endpoint === '/staff/export') {
    return staffRole === 'branch_manager' || staffRole === 'crm_specialist'
      ? null
      : 'دریافت خروجی اکسل صرفاً در اختیار مدیر کل، مدیر شعبه و کارشناس CRM است.';
  }

  if (staffRole === 'branch_reporter') {
    const isReadOnlyAllowed =
      method === 'GET' &&
      (endpoint === '/staff/overview' ||
        endpoint === '/checkin/today' ||
        endpoint === '/staff/retention' ||
        endpoint === '/staff/payments');
    return isReadOnlyAllowed ? null : 'حساب گزارش شعبه فقط دسترسی خواندنی به گزارش و آمار شعبه دارد.';
  }

  if (staffRole === 'trainer') {
    const isTrainerAllowed =
      endpoint.startsWith('/staff/plans') ||
      endpoint === '/checkin/search' ||
      (method === 'GET' && /^\/staff\/members\/\d+\/profile$/.test(endpoint)) ||
      (method === 'POST' && /^\/staff\/members\/\d+\/notes$/.test(endpoint));
    return isTrainerAllowed ? null : 'دسترسی مربیان محدود به ثبت برنامه، جستجوی شاگردان و یادداشت تمرینی است.';
  }

  if (staffRole === 'receptionist') {
    const isFrontDeskAllowed =
      endpoint.startsWith('/checkin/') ||
      endpoint.startsWith('/staff/registrations') ||
      endpoint.startsWith('/staff/payments') ||
      endpoint.startsWith('/staff/plans') ||
      (method === 'GET' && /^\/staff\/members\/\d+\/profile$/.test(endpoint)) ||
      (method === 'POST' && /^\/staff\/members\/\d+\/notes$/.test(endpoint));
    return isFrontDeskAllowed ? null : 'این بخش CRM صرفاً در اختیار مدیران و کارشناس CRM است.';
  }

  // branch_manager & crm_specialist have full CRM/operational access (branch-scoped when assigned a branch_slug)
  return null;
}

export interface SessionPayload {
  id: number;
  role: 'member' | 'staff';
  staffName?: string;
  staffRole?: StaffRole;
  staffBranchSlug?: string | null;
  sessionVersion?: number;
}

export function signSessionToken(
  subjectId: number,
  role: 'member' | 'staff' = 'member',
  staffMeta?: {
    staffName?: string;
    staffRole?: StaffRole;
    staffBranchSlug?: string | null;
    sessionVersion?: number;
  }
): string {
  const payload = JSON.stringify({
    mid: subjectId,
    role,
    ...(staffMeta?.staffName ? { sname: staffMeta.staffName } : {}),
    ...(staffMeta?.staffRole ? { srole: staffMeta.staffRole } : {}),
    ...(staffMeta?.staffBranchSlug ? { sbranch: staffMeta.staffBranchSlug } : {}),
    ...(typeof staffMeta?.sessionVersion === 'number' ? { sv: staffMeta.sessionVersion } : {}),
    iat: Math.floor(Date.now() / 1000),
  });
  const b64 = Buffer.from(payload).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

export function verifySessionToken(token?: string | null): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [b64, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(b64).digest('base64url');
  if (!safeEqual(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    // Enforce 24h expiration (86400 seconds)
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof parsed.iat === 'number' && nowSec - parsed.iat > 86400) {
      return null;
    }
    if (typeof parsed.mid !== 'number') return null;
    const role: 'member' | 'staff' = parsed.role === 'staff' ? 'staff' : 'member';
    return {
      id: parsed.mid,
      role,
      ...(typeof parsed.sname === 'string' ? { staffName: parsed.sname } : {}),
      ...(typeof parsed.srole === 'string' ? { staffRole: normalizeStaffRole(parsed.srole) } : {}),
      ...(typeof parsed.sbranch === 'string' ? { staffBranchSlug: parsed.sbranch } : {}),
      ...(typeof parsed.sv === 'number' ? { sessionVersion: parsed.sv } : {}),
    };
  } catch {
    return null;
  }
}

export type AuditCategory = 'auth' | 'export' | 'input' | 'admin';

export interface AuditInput {
  userId?: number | null;
  actorName?: string | null;
  category: AuditCategory;
  action: string;
  entityType?: string | null;
  entityId?: number | null;
  branchId?: number | null;
  details?: string | null;
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  staff_login: 'ورود به پنل پرسنل',
  staff_login_failed: 'تلاش ناموفق ورود پرسنل',
  staff_logout: 'خروج از پنل پرسنل',
  member_login: 'ورود عضو (OTP)',
  member_logout: 'خروج عضو',
  member_profile_update: 'تکمیل/ویرایش پروفایل عضو',
  checkin_qr: 'ثبت ورود با QR',
  checkin_manual: 'ثبت ورود دستی عضو',
  checkin_override: 'ثبت ورود اضطراری (Override)',
  member_search: 'جستجوی فهرست اعضا',
  member_profile_view: 'مشاهده پرونده ۳۶۰ عضو',
  plan_create: 'ثبت برنامه تمرینی/غذایی',
  plan_delete: 'حذف برنامه تمرینی/غذایی',
  feedback_submit: 'ثبت نظر/پیشنهاد عضو',
  feedback_reply: 'پاسخ مدیریت به نظر عضو',
  lead_submit: 'ثبت درخواست مشاوره',
  lead_create: 'ثبت سرنخ جدید در پنل',
  lead_stage_update: 'تغییر مرحله سرنخ فروش',
  leads_list_view: 'مشاهده لیست سرنخ‌ها',
  campaign_send: 'ارسال کمپین پیامکی گروهی',
  payment_create: 'ثبت پرداخت در صندوق',
  membership_freeze: 'فریز موقت اشتراک',
  membership_unfreeze: 'رفع فریز و تمدید اعتبار اشتراک',
  career_submit: 'ثبت درخواست استخدام',
  careers_list_view: 'مشاهده لیست متقاضیان استخدام',
  data_export: 'خروجی اکسل (CSV)',
  registration_submit: 'ارسال رسید ثبت‌نام آنلاین',
  receipt_view: 'مشاهده تصویر رسید واریز',
  registration_approve: 'تأیید ثبت‌نام و فعال‌سازی اشتراک',
  registration_reject: 'رد درخواست ثبت‌نام آنلاین',
  members_bulk_import: 'ورود دسته‌جمعی اعضا',
  note_create: 'ثبت یادداشت پرسنلی روی پرونده',
  followup_create: 'ثبت نتیجه تماس پیگیری',
  staff_account_create: 'ایجاد حساب پرسنل جدید',
  staff_account_enable: 'فعال‌سازی مجدد حساب پرسنل',
  staff_account_disable: 'غیرفعال‌سازی موقت حساب پرسنل',
  staff_pin_change: 'تغییر کد ورود پرسنل',
  db_backup_manual: 'تهیه بکاپ دستی دیتابیس',
  db_backup_download: 'دانلود فایل دیتابیس بکاپ',
  access_denied: 'تلاش دسترسی غیرمجاز به بخش محدود',
};

export function logAudit(entry: AuditInput): void {
  try {
    db.prepare(`
      INSERT INTO audit_logs (user_id, actor_name, category, action, entity_type, entity_id, branch_id, details)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      entry.userId ?? null,
      entry.actorName || null,
      entry.category,
      entry.action,
      entry.entityType ?? null,
      entry.entityId ?? null,
      entry.branchId ?? null,
      entry.details ? String(entry.details).slice(0, 500) : null
    );
  } catch {
    // Non-blocking audit logging
  }
}

export function generateQrToken(memberId: number): { token: string; expires_at: number; ttl: number } {
  const ttl = 30;
  const expires_at = Math.floor(Date.now() / 1000) + ttl;
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = JSON.stringify({ mid: memberId, nonce, exp: expires_at });
  const sig = crypto.createHmac('sha256', QR_SECRET).update(payload).digest('hex');
  const token = Buffer.from(payload).toString('base64') + '.' + sig;

  db.prepare(`
    INSERT INTO qr_nonces (member_id, nonce, token, expires_at)
    VALUES (?, ?, ?, ?)
  `).run(memberId, nonce, token, expires_at);

  return { token, expires_at, ttl };
}

export function sanitizeJalaliDob(raw?: string | null): string | null {
  if (!raw) return null;
  const normalized = toLatinDigits(String(raw)).trim().replace(/-/g, '/');
  const m = normalized.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1300 || year > 1398) return null;
  if (month < 1 || month > 12) return null;
  const maxDay = month <= 6 ? 31 : 30;
  if (day < 1 || day > maxDay) return null;
  return `${year}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`;
}

function formatMember(row: any) {
  if (!row) return null;
  const firstName = String(row.first_name || '').trim();
  const lastName = String(row.last_name || '').trim();
  const fullName = `${firstName} ${lastName}`.trim();
  const homeBranch = row.home_branch_id
    ? (db.prepare('SELECT id, name, slug FROM branches WHERE id = ?').get(row.home_branch_id) as any) || null
    : null;
  const dob = row.date_of_birth ? String(row.date_of_birth).trim() : null;
  const needsProfile = !firstName || !lastName || fullName === 'کاربر پروشات' || !dob;

  return {
    id: row.id,
    external_id: row.external_id,
    first_name: firstName,
    last_name: lastName,
    full_name: fullName,
    mobile: row.mobile,
    mobile_normalized: row.mobile_normalized,
    national_code: row.national_code,
    gender: row.gender,
    date_of_birth: dob,
    date_of_birth_jalali: dob ? toPersianDigits(dob) : null,
    home_branch_id: row.home_branch_id || null,
    home_branch: homeBranch,
    welcome_sent_at: row.welcome_sent_at || null,
    needs_profile: needsProfile,
    is_verified: !!row.is_verified,
    created_at: row.created_at,
  };
}

async function maybeSendFirstTimeWelcome(memberRow: any): Promise<boolean> {
  if (!memberRow || memberRow.welcome_sent_at) return false;
  const name = `${String(memberRow.first_name || '').trim()} ${String(memberRow.last_name || '').trim()}`.trim() || 'ورزشکار';
  const membershipRow = db.prepare('SELECT * FROM memberships WHERE member_id = ? AND is_current = 1').get(memberRow.id) as any;
  const activeMembership = formatMembership(membershipRow);
  const homeBranch = memberRow.home_branch_id
    ? (db.prepare('SELECT name FROM branches WHERE id = ?').get(memberRow.home_branch_id) as { name?: string } | undefined)
    : undefined;
  const branch = activeMembership?.branch?.name || homeBranch?.name || 'پرتال آنلاین';
  const date = activeMembership?.is_active ? activeMembership.expires_at_jalali : 'نامحدود (حساب کاربری)';

  try {
    const res = await sendWelcomeSms(memberRow.mobile_normalized, { name, branch, date });
    if (res.sent || res.skipped) {
      db.prepare(`UPDATE members SET welcome_sent_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`).run(memberRow.id);
      memberRow.welcome_sent_at = new Date().toISOString();
      return true;
    }
  } catch {
    // Do not block login or profile completion if SMS dispatch fails
  }
  return false;
}

function formatMembership(row: any) {
  if (!row) return null;
  const branch = db.prepare('SELECT id, name, slug, gender_policy FROM branches WHERE id = ?').get(row.branch_id) as any;
  const now = new Date();
  const exp = new Date(row.expires_at);
  const diffDays = Math.max(0, Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
  const isActive = row.status === 'active' && diffDays > 0;

  return {
    id: row.id,
    member_id: row.member_id,
    branch_id: row.branch_id,
    external_id: row.external_id,
    plan_name: row.plan_name,
    status: row.status,
    is_active: isActive,
    starts_at: row.starts_at,
    expires_at: row.expires_at,
    starts_at_jalali: toPersianDigits(toJalali(row.starts_at)),
    expires_at_jalali: toPersianDigits(toJalali(row.expires_at)),
    days_remaining: diffDays,
    days_remaining_persian: toPersianDigits(diffDays),
    branch: branch || null,
  };
}

function saveReceiptDataUrl(dataUrl: string): { filename: string; mime: string } | null {
  const m = String(dataUrl || '').match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/);
  if (!m) return null;
  const rawMime = m[1] === 'image/jpg' ? 'image/jpeg' : m[1];
  const buffer = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
  if (buffer.length < 64 || buffer.length > 2_621_440) return null;

  // Verify magic bytes match declared image format
  const isJpeg = rawMime === 'image/jpeg' && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    rawMime === 'image/png' &&
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isWebp =
    rawMime === 'image/webp' &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  if (!isJpeg && !isPng && !isWebp) return null;

  const ext = rawMime === 'image/png' ? 'png' : rawMime === 'image/webp' ? 'webp' : 'jpg';
  const filename = `rcpt_${Date.now()}_${crypto.randomBytes(8).toString('hex')}.${ext}`;
  const fullPath = path.resolve(RECEIPTS_DIR, filename);
  if (!fullPath.startsWith(RECEIPTS_DIR + path.sep)) return null;
  fs.writeFileSync(fullPath, buffer);
  return { filename, mime: rawMime };
}

function readReceiptAsDataUrl(filename: string, mime: string): string | null {
  const safeName = path.basename(String(filename || ''));
  if (!safeName) return null;
  const fullPath = path.resolve(RECEIPTS_DIR, safeName);
  if (!fullPath.startsWith(RECEIPTS_DIR + path.sep) || !fs.existsSync(fullPath)) return null;
  const data = fs.readFileSync(fullPath);
  return `data:${mime || 'image/jpeg'};base64,${data.toString('base64')}`;
}

function formatRegistration(row: any) {
  if (!row) return null;
  const amount = typeof row.amount_toman === 'number' && row.amount_toman > 0 ? row.amount_toman : null;
  const createdDate = String(row.created_at || new Date().toISOString()).slice(0, 10);
  const reviewedDate = row.reviewed_at ? String(row.reviewed_at).slice(0, 10) : null;
  const memberName =
    row.first_name !== undefined || row.last_name !== undefined
      ? `${String(row.first_name || '').trim()} ${String(row.last_name || '').trim()}`.trim()
      : undefined;

  return {
    id: row.id,
    member_id: row.member_id,
    branch_id: row.branch_id,
    branch_slug: row.branch_slug,
    branch_name: row.branch_name || row.branch_slug,
    plan_id: row.plan_id,
    plan_title: row.plan_title,
    duration_days: row.duration_days,
    amount_toman: amount,
    amount_toman_persian: amount ? toPersianDigits(amount.toLocaleString('en-US')) : null,
    reference_code: row.reference_code || null,
    notes: row.notes || null,
    status: row.status,
    staff_note: row.staff_note || null,
    reviewed_by: row.reviewed_by || null,
    reviewed_at: row.reviewed_at || null,
    reviewed_at_jalali: reviewedDate ? toPersianDigits(toJalali(reviewedDate)) : null,
    created_at: row.created_at,
    created_at_jalali: toPersianDigits(toJalali(createdDate)),
    has_receipt: Boolean(row.receipt_filename),
    ...(memberName !== undefined ? { member_name: memberName || `عضو #${row.member_id}` } : {}),
    ...(row.mobile !== undefined ? { member_mobile: row.mobile || '' } : {}),
    ...(row.date_of_birth !== undefined
      ? { member_dob_jalali: row.date_of_birth ? toPersianDigits(row.date_of_birth) : null }
      : {}),
  };
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function csvCell(val: unknown): string {
  let s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

const rateLimitStore = new Map<string, number[]>();

function pruneRateLimit(key: string, windowMs: number, now: number): number[] {
  const existing = rateLimitStore.get(key) || [];
  const fresh = existing.filter((ts) => now - ts < windowMs);
  if (fresh.length === 0) rateLimitStore.delete(key);
  else rateLimitStore.set(key, fresh);
  return fresh;
}

function isRateLimited(bucket: string, clientKey: string, maxAttempts: number, windowMs: number): boolean {
  const now = Date.now();
  return pruneRateLimit(`${bucket}:${clientKey}`, windowMs, now).length >= maxAttempts;
}

function recordRateLimitHit(bucket: string, clientKey: string, windowMs: number): void {
  const now = Date.now();
  const key = `${bucket}:${clientKey}`;
  const fresh = pruneRateLimit(key, windowMs, now);
  fresh.push(now);
  rateLimitStore.set(key, fresh);
}

function clearRateLimit(bucket: string, clientKey: string): void {
  rateLimitStore.delete(`${bucket}:${clientKey}`);
}

export function verifyActiveSuperAdmin(
  authHeader?: string
): { ok: true; session: SessionPayload } | { ok: false; status: 401 | 403; message: string } {
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const session = verifySessionToken(bearer);
  if (!session) {
    return { ok: false, status: 401, message: 'لطفاً ابتدا وارد حساب کاربری خود شوید.' };
  }
  if (session.role !== 'staff') {
    return { ok: false, status: 403, message: 'دسترسی غیرمجاز به فایل پشتیبان.' };
  }
  let effectiveRole: StaffRole = 'super_admin';
  if (session.id > 0) {
    const liveStaff = db.prepare(
      'SELECT is_active, session_version, role FROM staff_users WHERE id = ?'
    ).get(session.id) as { is_active: number; session_version: number; role: string } | undefined;
    if (!liveStaff || !liveStaff.is_active || (session.sessionVersion ?? 1) !== liveStaff.session_version) {
      return { ok: false, status: 401, message: 'کد ورود شما غیرفعال یا تغییر داده شده است. لطفاً مجدداً وارد شوید.' };
    }
    effectiveRole = normalizeStaffRole(liveStaff.role);
  } else {
    effectiveRole = normalizeStaffRole(session.staffRole || 'super_admin');
  }
  if (effectiveRole !== 'super_admin') {
    logAudit({
      userId: session.id,
      actorName: session.staffName || 'پرسنل پذیرش',
      category: 'admin',
      action: 'access_denied',
      entityType: 'database',
      details: 'تلاش غیرمجاز برای دانلود فایل پشتیبان دیتابیس',
    });
    return { ok: false, status: 403, message: 'دانلود فایل پشتیبان صرفاً در اختیار مدیر کل است.' };
  }
  return { ok: true, session };
}

function daysBetweenIso(startIso: string, endIso: string): number {
  const [sy, sm, sd] = String(startIso).slice(0, 10).split('-').map(Number);
  const [ey, em, ed] = String(endIso).slice(0, 10).split('-').map(Number);
  const s = Date.UTC(sy, sm - 1, sd);
  const e = Date.UTC(ey, em - 1, ed);
  return Math.max(0, Math.round((e - s) / (1000 * 60 * 60 * 24)));
}

function markLeadsConvertedByMobile(mobileNormalized: string, memberId: number): void {
  if (!mobileNormalized || !memberId) return;
  try {
    db.prepare(`
      UPDATE consultation_leads
      SET stage = 'joined',
          status = 'joined',
          converted_member_id = COALESCE(converted_member_id, ?),
          updated_at = datetime('now')
      WHERE mobile = ?
        AND stage != 'joined'
    `).run(memberId, mobileNormalized);
  } catch {
    // Non-blocking lead conversion sync
  }
}

interface CampaignFilterInput {
  branch_id?: number | string | null;
  status?: string | null;
  inactive_days_min?: number | string | null;
  expired_days_max?: number | string | null;
  test_mobile?: string | null;
}

function queryCampaignRecipients(filters: CampaignFilterInput): Array<{ id: number | null; first_name: string; last_name: string; mobile: string; mobile_normalized: string }> {
  const testMobileRaw = String(filters?.test_mobile || '').trim();
  if (testMobileRaw) {
    if (!isValidIranianMobile(testMobileRaw)) return [];
    const norm = normalizePhone(testMobileRaw);
    const existing = db.prepare('SELECT id, first_name, last_name, mobile, mobile_normalized FROM members WHERE mobile_normalized = ? LIMIT 1').get(norm) as any;
    if (existing) return [existing];
    return [{ id: null, first_name: 'ورزشکار', last_name: '', mobile: formatLocalMobileSimple(norm), mobile_normalized: norm }];
  }

  const branchId = Number(filters?.branch_id || 0) || null;
  const status = String(filters?.status || 'all').trim();
  const inactiveDaysMin = Number(filters?.inactive_days_min || 0) || 0;
  const expiredDaysMax = Number(filters?.expired_days_max || 0) || 0;
  const todayIso = new Date().toISOString().slice(0, 10);

  const clauses: string[] = ["m.mobile_normalized IS NOT NULL", "m.mobile_normalized != ''"];
  const params: any[] = [];

  if (branchId) {
    clauses.push('(m.home_branch_id = ? OR EXISTS (SELECT 1 FROM memberships ms WHERE ms.member_id = m.id AND ms.is_current = 1 AND ms.branch_id = ?))');
    params.push(branchId, branchId);
  }

  if (status === 'active') {
    clauses.push("EXISTS (SELECT 1 FROM memberships ms WHERE ms.member_id = m.id AND ms.is_current = 1 AND ms.status = 'active' AND ms.expires_at >= ?)");
    params.push(todayIso);
  } else if (status === 'expired') {
    if (expiredDaysMax > 0) {
      const fromIso = addDaysIso(todayIso, -expiredDaysMax);
      clauses.push("EXISTS (SELECT 1 FROM memberships ms WHERE ms.member_id = m.id AND ms.is_current = 1 AND ms.expires_at < ? AND ms.expires_at >= ?)");
      params.push(todayIso, fromIso);
    } else {
      clauses.push("EXISTS (SELECT 1 FROM memberships ms WHERE ms.member_id = m.id AND ms.is_current = 1 AND ms.expires_at < ?)");
      params.push(todayIso);
    }
  } else if (status === 'never_activated') {
    clauses.push('NOT EXISTS (SELECT 1 FROM memberships ms WHERE ms.member_id = m.id)');
  }

  if (inactiveDaysMin > 0) {
    const cutoffIso = addDaysIso(todayIso, -inactiveDaysMin);
    clauses.push("NOT EXISTS (SELECT 1 FROM attendance a WHERE a.member_id = m.id AND a.check_date >= ?)");
    params.push(cutoffIso);
  }

  const sql = `
    SELECT m.id, m.first_name, m.last_name, m.mobile, m.mobile_normalized
    FROM members m
    WHERE ${clauses.join(' AND ')}
    ORDER BY m.id DESC
    LIMIT 600
  `;
  return db.prepare(sql).all(...params) as any[];
}

function formatLocalMobileSimple(norm: string): string {
  return norm.startsWith('+98') && norm.length === 13 ? `0${norm.slice(3)}` : norm;
}

export async function runDailyReminders(): Promise<{
  renewalSent: number;
  birthdaySent: number;
  inactiveSent: number;
  winbackSent: number;
}> {
  let renewalSent = 0;
  let birthdaySent = 0;
  let inactiveSent = 0;
  let winbackSent = 0;
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const in3DaysIso = addDaysIso(todayIso, 3);

  const expiringRows = db.prepare(`
    SELECT ms.id as membership_id, ms.member_id, ms.expires_at, m.first_name, m.last_name, m.mobile_normalized
    FROM memberships ms
    JOIN members m ON m.id = ms.member_id
    WHERE ms.is_current = 1
      AND ms.status = 'active'
      AND ms.renewal_reminded_at IS NULL
      AND ms.expires_at >= ?
      AND ms.expires_at <= ?
    LIMIT 100
  `).all(todayIso, in3DaysIso) as any[];

  for (const row of expiringRows) {
    const exp = new Date(row.expires_at);
    const days = Math.max(1, Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
    const name = `${String(row.first_name || '').trim()} ${String(row.last_name || '').trim()}`.trim() || 'ورزشکار';
    try {
      const res = await sendRenewalReminderSms(row.mobile_normalized, {
        name,
        days: toPersianDigits(days),
      }, row.member_id);
      if (res.sent || res.skipped) {
        db.prepare(`UPDATE memberships SET renewal_reminded_at = datetime('now') WHERE id = ?`).run(row.membership_id);
        if (res.sent) renewalSent++;
      }
    } catch {
      // Continue processing remaining reminders
    }
  }

  if ((process.env.PANELPAYAMAK_BIRTHDAY_PATTERN_CODE || '').trim()) {
    const todayJalali = toJalali(todayIso); // YYYY/MM/DD
    const [jYearStr, jMonth, jDay] = todayJalali.split('/');
    const jYear = Number(jYearStr);
    const mmdd = `/${jMonth}/${jDay}`;
    const bdayRows = db.prepare(`
      SELECT id, first_name, last_name, mobile_normalized
      FROM members
      WHERE date_of_birth LIKE ?
        AND (last_birthday_sms_year IS NULL OR last_birthday_sms_year < ?)
      LIMIT 100
    `).all(`%${mmdd}`, jYear) as any[];

    for (const row of bdayRows) {
      const name = `${String(row.first_name || '').trim()} ${String(row.last_name || '').trim()}`.trim() || 'ورزشکار';
      try {
        const res = await sendBirthdaySms(row.mobile_normalized, name, row.id);
        if (res.sent || res.skipped) {
          db.prepare('UPDATE members SET last_birthday_sms_year = ? WHERE id = ?').run(jYear, row.id);
          if (res.sent) birthdaySent++;
        }
      } catch {
        // Continue processing remaining birthday SMS
      }
    }
  }

  const thirtyDaysAgoIso = addDaysIso(todayIso, -30);

  if ((process.env.PANELPAYAMAK_INACTIVE_PATTERN_CODE || '').trim()) {
    const inactiveCutoffIso = addDaysIso(todayIso, -21);
    const inactiveRows = db.prepare(`
      SELECT m.id, m.first_name, m.last_name, m.mobile_normalized
      FROM members m
      JOIN memberships ms ON ms.member_id = m.id AND ms.is_current = 1
      WHERE ms.status = 'active'
        AND ms.expires_at >= ?
        AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.member_id = m.id AND a.check_date > ?)
        AND NOT EXISTS (SELECT 1 FROM sms_logs s WHERE s.member_id = m.id AND s.kind = 'inactive_reminder' AND substr(s.created_at, 1, 10) >= ?)
      LIMIT 100
    `).all(todayIso, inactiveCutoffIso, thirtyDaysAgoIso) as any[];
    for (const row of inactiveRows) {
      const name = `${String(row.first_name || '').trim()} ${String(row.last_name || '').trim()}`.trim() || 'ورزشکار';
      try {
        const res = await sendInactiveMissYouSms(row.mobile_normalized, name, row.id);
        if (res.sent) inactiveSent++;
      } catch {
        // Continue
      }
    }
  }

  if ((process.env.PANELPAYAMAK_WINBACK_PATTERN_CODE || '').trim()) {
    const tenDaysAgoIso = addDaysIso(todayIso, -10);
    const winbackRows = db.prepare(`
      SELECT m.id, m.first_name, m.last_name, m.mobile_normalized
      FROM members m
      JOIN memberships ms ON ms.member_id = m.id AND ms.is_current = 1
      WHERE ms.expires_at = ?
        AND NOT EXISTS (SELECT 1 FROM sms_logs s WHERE s.member_id = m.id AND s.kind = 'winback_reminder' AND substr(s.created_at, 1, 10) >= ?)
      LIMIT 100
    `).all(tenDaysAgoIso, thirtyDaysAgoIso) as any[];
    for (const row of winbackRows) {
      const name = `${String(row.first_name || '').trim()} ${String(row.last_name || '').trim()}`.trim() || 'ورزشکار';
      try {
        const res = await sendWinbackSms(row.mobile_normalized, name, row.id);
        if (res.sent) winbackSent++;
      } catch {
        // Continue
      }
    }
  }

  return { renewalSent, birthdaySent, inactiveSent, winbackSent };
}

export interface ApiResponse {
  status: number;
  body: any;
}

export async function handleApiRequest(
  method: string,
  pathname: string,
  searchParams: URLSearchParams,
  body: any,
  authHeader?: string,
  clientIp?: string
): Promise<ApiResponse> {
  const endpoint = pathname.replace(/^\/api\/v1/, '') || '/';
  const rateKey = (clientIp || 'unknown').trim() || 'unknown';
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const session = verifySessionToken(bearer);
  const currentMemberId = session?.id ?? null;

  // Public health diagnostic endpoint (zero secrets exposed)
  if (endpoint === '/health' && method === 'GET') {
    db.prepare('SELECT 1 as ok').get();
    const smsCfg = getPanelPayamakConfig();
    return {
      status: 200,
      body: {
        success: true,
        status: 'ok',
        db: true,
        sms_configured: Boolean(smsCfg.apiKey),
        sms_pattern_code: smsCfg.patternCode || null,
        sms_sender: smsCfg.sender,
        uptime_sec: Math.floor(process.uptime()),
      },
    };
  }

  // Require authentication for member-specific endpoints
  if (endpoint.startsWith('/me')) {
    if (!session) {
      return { status: 401, body: { success: false, message: 'لطفاً ابتدا وارد حساب کاربری خود شوید.' } };
    }
  }

  // Require staff-role authentication for staff, admin, and turnstile check-in endpoints
  let effectiveStaffRole: StaffRole = 'receptionist';
  let scopedBranchId: number | null = null;
  if (
    endpoint.startsWith('/admin') ||
    endpoint.startsWith('/staff') ||
    endpoint.startsWith('/checkin') ||
    endpoint === '/auth/staff-me' ||
    endpoint === '/auth/staff-logout'
  ) {
    if (!session) {
      return { status: 401, body: { success: false, message: 'دسترسی غیرمجاز. لطفاً وارد سیستم پرسنلی شوید.' } };
    }
    if (session.role !== 'staff') {
      return { status: 403, body: { success: false, message: 'این بخش صرفاً ویژه پرسنل پذیرش باشگاه است.' } };
    }
    // Enforce immediate session revocation when a staff account is disabled or its PIN is rotated
    if (session.id > 0) {
      const liveStaff = db.prepare('SELECT is_active, session_version, role, branch_slug FROM staff_users WHERE id = ?').get(session.id) as
        | { is_active: number; session_version: number; role: string; branch_slug: string | null }
        | undefined;
      if (!liveStaff || !liveStaff.is_active || (session.sessionVersion ?? 1) !== liveStaff.session_version) {
        return { status: 401, body: { success: false, message: 'نشست شما لغو شده یا کد ورود تغییر کرده است. لطفاً دوباره وارد شوید.' } };
      }
      effectiveStaffRole = normalizeStaffRole(liveStaff.role);
      if (liveStaff.branch_slug && effectiveStaffRole !== 'super_admin') {
        const bRow = db.prepare('SELECT id FROM branches WHERE slug = ?').get(liveStaff.branch_slug) as { id: number } | undefined;
        scopedBranchId = bRow?.id ?? null;
      }
    } else {
      effectiveStaffRole = normalizeStaffRole(session.staffRole || 'super_admin');
    }

    const deniedMsg = checkStaffPermission(effectiveStaffRole, method, endpoint, searchParams);
    if (deniedMsg) {
      logAudit({
        userId: session.id,
        actorName: session.staffName || STAFF_ROLE_LABELS[effectiveStaffRole],
        category: 'admin',
        action: 'access_denied',
        entityType: 'rbac',
        details: `${STAFF_ROLE_LABELS[effectiveStaffRole]} ← ${method} ${endpoint}`,
      });
      return { status: 403, body: { success: false, message: deniedMsg } };
    }
  }

  // ── 1. Auth Endpoints ──
  if (endpoint === '/auth/staff-login' && method === 'POST') {
    const WINDOW_MS = 15 * 60 * 1000;
    if (isRateLimited('staff_login', rateKey, 10, WINDOW_MS)) {
      logAudit({
        actorName: 'ناشناس',
        category: 'auth',
        action: 'access_denied',
        entityType: 'staff_user',
        details: `تلاش بیش از حد ورود پرسنل (${rateKey})`,
      });
      return { status: 429, body: { success: false, message: 'تعداد تلاش‌های ناموفق بیش از حد مجاز است. لطفاً ۱۵ دقیقه دیگر تلاش کنید.' } };
    }
    const pin = toLatinDigits(String(body?.pin || '')).trim();
    const username = String(body?.username || '').trim().toLowerCase();
    if (!pin) {
      recordRateLimitHit('staff_login', rateKey, WINDOW_MS);
      return { status: 401, body: { success: false, message: 'کد امنیتی پرسنل پذیرش نامعتبر است.' } };
    }

    // Master manager PIN (backward-compatible emergency Super Admin PIN)
    if (!username && safeEqual(pin, STAFF_PIN)) {
      clearRateLimit('staff_login', rateKey);
      const staffToken = signSessionToken(0, 'staff', { staffName: 'مدیر کل', staffRole: 'super_admin' });
      logAudit({ userId: 0, actorName: 'مدیر کل', category: 'auth', action: 'staff_login', entityType: 'staff_user', details: 'ورود با کد مدیر کل اصلی' });
      return {
        status: 200,
        body: {
          success: true,
          token: staffToken,
          role: 'staff',
          staff_role: 'super_admin',
          staff_role_label: STAFF_ROLE_LABELS.super_admin,
          branch_slug: null,
          branch_id: null,
          allowed_tabs: STAFF_ALLOWED_TABS.super_admin,
          display_name: 'مدیر کل',
          message: 'ورود مدیر کل به کنسول پرسنلی انجام شد.',
        },
      };
    }

    // Individual staff accounts across all 4 tiers (super_admin, branch_manager, branch_reporter, trainer, receptionist)
    const candidates = (
      username
        ? db.prepare('SELECT id, username, display_name, pin_hash, branch_slug, role, session_version FROM staff_users WHERE username = ? AND is_active = 1').all(username)
        : db.prepare('SELECT id, username, display_name, pin_hash, branch_slug, role, session_version FROM staff_users WHERE is_active = 1').all()
    ) as Array<{ id: number; username: string; display_name: string; pin_hash: string; branch_slug: string | null; role: string; session_version: number }>;

    const matched = candidates.find((u) => verifyStaffPin(pin, u.pin_hash));
    if (!matched) {
      recordRateLimitHit('staff_login', rateKey, WINDOW_MS);
      logAudit({
        actorName: username || 'ناشناس',
        category: 'auth',
        action: 'staff_login_failed',
        entityType: 'staff_user',
        details: username ? `تلاش ناموفق با شناسه ${username}` : 'کد ورود اشتباه یا حساب غیرفعال',
      });
      return { status: 401, body: { success: false, message: 'کد امنیتی پرسنل پذیرش نامعتبر است.' } };
    }

    clearRateLimit('staff_login', rateKey);

    db.prepare(`UPDATE staff_users SET last_login_at = datetime('now') WHERE id = ?`).run(matched.id);
    const staffRole: StaffRole = normalizeStaffRole(matched.role);
    const matchedBranch = matched.branch_slug
      ? (db.prepare('SELECT id, name FROM branches WHERE slug = ?').get(matched.branch_slug) as { id: number; name: string } | undefined)
      : undefined;
    logAudit({
      userId: matched.id,
      actorName: matched.display_name,
      category: 'auth',
      action: 'staff_login',
      entityType: 'staff_user',
      entityId: matched.id,
      branchId: matchedBranch?.id ?? null,
      details: `نقش: ${STAFF_ROLE_LABELS[staffRole]} · شناسه: ${matched.username}${matchedBranch ? ` · شعبه: ${matchedBranch.name}` : ''}`,
    });
    const staffToken = signSessionToken(matched.id, 'staff', {
      staffName: matched.display_name,
      staffRole,
      staffBranchSlug: matched.branch_slug,
      sessionVersion: matched.session_version ?? 1,
    });
    return {
      status: 200,
      body: {
        success: true,
        token: staffToken,
        role: 'staff',
        staff_role: staffRole,
        staff_role_label: STAFF_ROLE_LABELS[staffRole],
        branch_slug: matched.branch_slug || null,
        branch_id: matchedBranch?.id ?? null,
        allowed_tabs: STAFF_ALLOWED_TABS[staffRole],
        username: matched.username,
        display_name: matched.display_name,
        message: `ورود ${matched.display_name} (${STAFF_ROLE_LABELS[staffRole]}) با موفقیت انجام شد.`,
      },
    };
  }

  if (endpoint === '/auth/staff-logout' && method === 'POST') {
    if (session && session.role === 'staff') {
      logAudit({
        userId: session.id,
        actorName: session.staffName || 'پرسنل پذیرش',
        category: 'auth',
        action: 'staff_logout',
        entityType: 'staff_user',
        entityId: session.id,
        branchId: scopedBranchId,
        details: `نقش: ${STAFF_ROLE_LABELS[effectiveStaffRole]}`,
      });
    }
    return { status: 200, body: { success: true, message: 'خروج با موفقیت ثبت شد.' } };
  }

  if (endpoint === '/auth/staff-me' && method === 'GET') {
    return {
      status: 200,
      body: {
        success: true,
        authenticated: true,
        role: 'staff',
        id: session?.id ?? 0,
        staff_role: effectiveStaffRole,
        staff_role_label: STAFF_ROLE_LABELS[effectiveStaffRole],
        branch_slug: session?.staffBranchSlug || null,
        branch_id: scopedBranchId,
        allowed_tabs: STAFF_ALLOWED_TABS[effectiveStaffRole],
        display_name: session?.staffName || 'پرسنل پذیرش',
      },
    };
  }

  if (endpoint === '/auth/request-otp' && method === 'POST') {
    const rawPhone = String(body?.phone || '');
    if (!isValidIranianMobile(rawPhone)) {
      return { status: 400, body: { success: false, message: 'شماره موبایل واردشده معتبر نیست.' } };
    }
    const normalized = normalizePhone(rawPhone);
    const nowSec = Math.floor(Date.now() / 1000);

    // Rate-limit: enforce 60-second cooldown & max 5 OTPs per phone per rolling hour
    const latestOtp = db.prepare(`
      SELECT expires_at FROM otp_codes
      WHERE mobile_normalized = ?
      ORDER BY id DESC LIMIT 1
    `).get(normalized) as any;
    if (latestOtp?.expires_at) {
      const issuedAt = Number(latestOtp.expires_at) - 180;
      const elapsed = nowSec - issuedAt;
      if (elapsed >= 0 && elapsed < 60) {
        const waitSec = 60 - elapsed;
        return {
          status: 429,
          body: {
            success: false,
            retry_after: waitSec,
            message: `لطفاً ${toPersianDigits(waitSec)} ثانیه دیگر مجدداً درخواست کد دهید.`,
          },
        };
      }
    }
    const recentCountRow = db.prepare(`
      SELECT COUNT(*) as cnt FROM otp_codes
      WHERE mobile_normalized = ? AND expires_at > ?
    `).get(normalized, nowSec - 3420) as { cnt: number };
    if (recentCountRow.cnt >= 5) {
      return {
        status: 429,
        body: {
          success: false,
          message: 'تعداد درخواست‌های کد تأیید شما به سقف مجاز ساعتی رسیده است. لطفاً ساعتی دیگر تلاش کنید.',
        },
      };
    }

    const isDevOrTest = process.env.NODE_ENV !== 'production' || process.env.OTP_DEV_MODE === 'true';
    const code = (isDevOrTest && process.env.FIXED_TEST_OTP)
      ? process.env.FIXED_TEST_OTP
      : (isDevOrTest ? '12345' : String(Math.floor(10000 + Math.random() * 90000)));
    const expiresAt = nowSec + 180;

    db.prepare(`
      INSERT INTO otp_codes (mobile_normalized, code, expires_at)
      VALUES (?, ?, ?)
    `).run(normalized, code, expiresAt);

    // Dispatch real SMS via PanelPayamak when PANELPAYAMAK_API_KEY is configured
    const smsResult = await sendOtpSms(normalized, code);
    if (!smsResult.skipped && !smsResult.sent) {
      return {
        status: 502,
        body: {
          success: false,
          message: 'ارسال پیامک کد تأیید با خطا مواجه شد. لطفاً لحظاتی دیگر مجدداً تلاش کنید.',
        },
      };
    }

    // Ensure a basic unsubscribed member profile exists (never auto-grant free active VIP memberships)
    const existing = db.prepare('SELECT id FROM members WHERE mobile_normalized = ?').get(normalized) as any;
    if (!existing) {
      const cleanLocal = toLatinDigits(rawPhone).replace(/^\+98/, '0').replace(/\s+/g, '');
      const suffix = cleanLocal.replace(/^0/, '') || String(Math.floor(100000 + Math.random() * 900000));
      db.prepare(`
        INSERT INTO members (external_id, first_name, last_name, mobile, mobile_normalized, gender, is_verified)
        VALUES (?, '', '', ?, ?, NULL, 0)
      `).run(`GYM-${suffix}`, cleanLocal, normalized);
    }

    return {
      status: 200,
      body: { success: true, message: 'کد ۵ رقمی تأیید ارسال شد.' },
    };
  }

  if (endpoint === '/auth/verify-otp' && method === 'POST') {
    const rawPhone = String(body?.phone || '');
    const code = toLatinDigits(String(body?.code || '')).trim();
    const normalized = normalizePhone(rawPhone);

    if (!isValidIranianMobile(rawPhone) || code.length !== 5) {
      return { status: 400, body: { success: false, message: 'شماره موبایل یا کد ۵ رقمی معتبر نیست.' } };
    }

    const otpRow = db.prepare(`
      SELECT * FROM otp_codes
      WHERE mobile_normalized = ? AND verified_at IS NULL
      ORDER BY id DESC LIMIT 1
    `).get(normalized) as any;

    const nowSec = Math.floor(Date.now() / 1000);
    if (!otpRow) {
      return { status: 400, body: { success: false, message: 'ابتدا درخواست کد تأیید دهید.' } };
    }
    if (otpRow.expires_at && otpRow.expires_at < nowSec) {
      return { status: 400, body: { success: false, message: 'کد تأیید منقضی گردیده است. لطفاً کد جدید دریافت کنید.' } };
    }
    if (otpRow.attempts && otpRow.attempts >= 5) {
      return { status: 429, body: { success: false, message: 'تعداد دفعات تلاش بیش از حد مجاز است. لطفاً کد جدید دریافت فرمایید.' } };
    }
    db.prepare(`UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?`).run(otpRow.id);

    if (!safeEqual(String(otpRow.code), code)) {
      return { status: 400, body: { success: false, message: 'کد وارد شده صحیح نیست.' } };
    }
    db.prepare(`UPDATE otp_codes SET verified_at = datetime('now') WHERE id = ?`).run(otpRow.id);

    const memberRow = db.prepare('SELECT * FROM members WHERE mobile_normalized = ?').get(normalized) as any;
    if (!memberRow) {
      return { status: 404, body: { success: false, message: 'حساب کاربری برای این شماره یافت نشد.' } };
    }

    if (!memberRow.is_verified) {
      db.prepare('UPDATE members SET is_verified = 1 WHERE id = ?').run(memberRow.id);
      memberRow.is_verified = 1;
    }

    markLeadsConvertedByMobile(memberRow.mobile_normalized, memberRow.id);

    const formattedBefore = formatMember(memberRow);
    const welcomeSent =
      formattedBefore && !formattedBefore.needs_profile && !memberRow.welcome_sent_at
        ? await maybeSendFirstTimeWelcome(memberRow)
        : false;

    const sessionToken = signSessionToken(memberRow.id, 'member');
    const memberLabel = `${String(memberRow.first_name || '').trim()} ${String(memberRow.last_name || '').trim()}`.trim() || memberRow.mobile;
    logAudit({
      userId: memberRow.id,
      actorName: memberLabel,
      category: 'auth',
      action: 'member_login',
      entityType: 'member',
      entityId: memberRow.id,
      details: `موبایل: ${memberRow.mobile}`,
    });
    return {
      status: 200,
      body: {
        success: true,
        token: sessionToken,
        nonce: sessionToken,
        member: formatMember(memberRow),
        welcome_sent: welcomeSent,
        message: 'ورود موفقیت‌آمیز بود',
      },
    };
  }

  if (endpoint === '/auth/logout' && method === 'POST') {
    if (session && session.role === 'member') {
      const m = db.prepare('SELECT first_name, last_name, mobile FROM members WHERE id = ?').get(session.id) as any;
      const mName = m ? (`${m.first_name || ''} ${m.last_name || ''}`.trim() || m.mobile) : `عضو #${session.id}`;
      logAudit({ userId: session.id, actorName: mName, category: 'auth', action: 'member_logout', entityType: 'member', entityId: session.id });
    }
    return { status: 200, body: { success: true } };
  }

  // ── 2. Member Profile & Branch Switch ──
  if (endpoint === '/me' && method === 'GET') {
    const memberRow = db.prepare('SELECT * FROM members WHERE id = ?').get(currentMemberId) as any;
    return { status: 200, body: { success: true, member: formatMember(memberRow) } };
  }

  if (endpoint === '/me/profile' && method === 'POST') {
    const firstName = String(body?.first_name || '').trim();
    const lastName = String(body?.last_name || '').trim();
    const dob = sanitizeJalaliDob(body?.date_of_birth);

    if (firstName.length < 2 || lastName.length < 2) {
      return {
        status: 400,
        body: { success: false, message: 'لطفاً نام و نام خانوادگی خود را کامل وارد کنید.' },
      };
    }
    if (!dob) {
      return {
        status: 400,
        body: { success: false, message: 'لطفاً تاریخ تولد شمسی معتبر انتخاب کنید.' },
      };
    }

    db.prepare(`
      UPDATE members
      SET first_name = ?, last_name = ?, date_of_birth = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(firstName, lastName, dob, currentMemberId);

    const memberRow = db.prepare('SELECT * FROM members WHERE id = ?').get(currentMemberId) as any;
    const welcomeSent = memberRow && !memberRow.welcome_sent_at
      ? await maybeSendFirstTimeWelcome(memberRow)
      : false;
    logAudit({
      userId: currentMemberId,
      actorName: `${firstName} ${lastName}`.trim(),
      category: 'input',
      action: 'member_profile_update',
      entityType: 'member',
      entityId: currentMemberId,
      details: `تاریخ تولد: ${dob}`,
    });

    return {
      status: 200,
      body: {
        success: true,
        member: formatMember(memberRow),
        welcome_sent: welcomeSent,
        message: 'اطلاعات کاربری شما با موفقیت ثبت شد.',
      },
    };
  }

  if (endpoint === '/me/switch-branch' && method === 'POST') {
    if (process.env.NODE_ENV === 'production') {
      return {
        status: 403,
        body: { success: false, message: 'تغییر شعبه اشتراک تنها توسط پذیرش باشگاه انجام می‌شود.' },
      };
    }
    const slug = String(body?.slug || 'premium');
    const branch = db.prepare('SELECT * FROM branches WHERE slug = ?').get(slug) as any;
    if (branch) {
      const planName =
        branch.slug === 'premium'
          ? 'اشتراک ۳ ماهه شعبه پریمیوم (سروناز)'
          : `اشتراک ۳ ماهه شعبه ${branch.name}`;
      db.prepare(`
        UPDATE memberships
        SET branch_id = ?, plan_name = ?, updated_at = datetime('now')
        WHERE member_id = ? AND is_current = 1
      `).run(branch.id, planName, currentMemberId);
    }
    const row = db.prepare('SELECT * FROM memberships WHERE member_id = ? AND is_current = 1').get(currentMemberId) as any;
    return { status: 200, body: { success: true, membership: formatMembership(row) } };
  }

  if (endpoint === '/me/membership' && method === 'GET') {
    const row = db.prepare('SELECT * FROM memberships WHERE member_id = ? AND is_current = 1').get(currentMemberId) as any;
    const formatted = formatMembership(row);
    return {
      status: 200,
      body: {
        success: true,
        has_active: !!formatted?.is_active,
        membership: formatted,
      },
    };
  }

  if (endpoint === '/me/qr' && method === 'GET') {
    const qrData = generateQrToken(currentMemberId!);
    return {
      status: 200,
      body: {
        success: true,
        ...qrData,
      },
    };
  }

  if (endpoint === '/me/attendance' && method === 'GET') {
    const rows = db.prepare(`
      SELECT a.*, b.name as branch_name, b.slug as branch_slug
      FROM attendance a
      LEFT JOIN branches b ON b.id = a.branch_id
      WHERE a.member_id = ?
      ORDER BY a.checked_in_at DESC
      LIMIT 30
    `).all(currentMemberId) as any[];

    const records = rows.map((r) => {
      const timePart = (r.checked_in_at.split(' ')[1] || '18:00').slice(0, 5);
      return {
        id: r.id,
        member_id: r.member_id,
        branch_id: r.branch_id,
        checked_in_at: r.checked_in_at,
        check_date: r.check_date,
        date_jalali: toPersianDigits(toJalali(r.check_date)),
        time: toPersianDigits(timePart),
        method: r.method,
        result: r.result,
        branch: { id: r.branch_id, name: r.branch_name, slug: r.branch_slug },
      };
    });

    return { status: 200, body: { success: true, records } };
  }

  // ── 3. Branches ──
  if (endpoint === '/branches' && method === 'GET') {
    const rows = db.prepare('SELECT * FROM branches WHERE is_active = 1 ORDER BY id ASC').all() as any[];
    const branches = rows.map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      address: b.address,
      phone: b.phone,
      gender_policy: b.gender_policy,
      is_active: !!b.is_active,
    }));
    return { status: 200, body: { success: true, branches } };
  }

  // ── 4. Staff Check-in & Turnstile Verification ──
  if (endpoint === '/checkin/scan' && method === 'POST') {
    const token = String(body?.token || '').trim();
    const branchId = Number(body?.branch_id || 1);

    const parts = token.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return {
        status: 400,
        body: {
          success: false,
          message: 'فرمت بارکد نامعتبر است.',
          data: { result: 'denied_invalid_qr', message: 'فرمت بارکد معتبر نیست.' },
        },
      };
    }

    const [b64, sig] = parts;
    let parsed: any;
    try {
      const rawPayload = Buffer.from(b64, 'base64').toString('utf8');
      const expectedSig = crypto.createHmac('sha256', QR_SECRET).update(rawPayload).digest('hex');
      if (!safeEqual(sig, expectedSig)) {
        return {
          status: 400,
          body: {
            success: false,
            message: 'امضای امنیتی بارکد نامعتبر است.',
            data: { result: 'denied_invalid_qr', message: 'بارکد معتبر نیست یا دستکاری شده است.' },
          },
        };
      }
      parsed = JSON.parse(rawPayload);
    } catch {
      return {
        status: 400,
        body: {
          success: false,
          message: 'ساختار بارکد قابل خواندن نیست.',
          data: { result: 'denied_invalid_qr', message: 'ساختار بارکد نامعتبر است.' },
        },
      };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed?.exp || Number(parsed.exp) < nowSec) {
      return {
        status: 400,
        body: {
          success: false,
          message: 'بارکد منقضی شده است (بیش از ۳۰ ثانیه).',
          data: { result: 'denied_invalid_qr', message: 'بارکد منقضی شده است.' },
        },
      };
    }

    const nonceRow = parsed?.nonce
      ? (db.prepare('SELECT * FROM qr_nonces WHERE nonce = ?').get(String(parsed.nonce)) as any)
      : null;

    if (!nonceRow) {
      return {
        status: 400,
        body: {
          success: false,
          message: 'شناسه امنیتی بارکد در سامانه ثبت نشده است.',
          data: { result: 'denied_invalid_qr', message: 'بارکد نامعتبر است.' },
        },
      };
    }

    if (nonceRow.used_at) {
      return {
        status: 400,
        body: {
          success: false,
          message: 'این بارکد قبلاً استفاده شده است.',
          data: { result: 'denied_invalid_qr', message: 'بارکد یک‌بارمصرف قبلاً اسکن شده است.' },
        },
      };
    }

    const memberId = Number(parsed.mid);
    const memberRow = db.prepare('SELECT * FROM members WHERE id = ?').get(memberId) as any;
    if (!memberRow) {
      return {
        status: 404,
        body: {
          success: false,
          message: 'عضو مرتبط با این بارکد یافت نشد.',
          data: { result: 'denied_invalid_qr', message: 'پرونده عضو یافت نشد.' },
        },
      };
    }

    // Consume single-use nonce before evaluating membership/policy
    db.prepare(`UPDATE qr_nonces SET used_at = datetime('now') WHERE id = ?`).run(nonceRow.id);

    const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const todayDate = nowIso.slice(0, 10);
    const membershipRow = db.prepare('SELECT * FROM memberships WHERE member_id = ? AND is_current = 1').get(memberId) as any;
    const formattedMembership = formatMembership(membershipRow);
    const branchRow = db.prepare('SELECT * FROM branches WHERE id = ?').get(branchId) as any;

    if (!formattedMembership || !formattedMembership.is_active) {
      db.prepare(`
        INSERT INTO attendance (member_id, branch_id, membership_id, checked_in_at, check_date, method, result)
        VALUES (?, ?, ?, ?, ?, 'qr', 'denied_expired')
      `).run(memberId, branchId, membershipRow?.id ?? null, nowIso, todayDate);

      return {
        status: 400,
        body: {
          success: false,
          message: 'اشتراک این عضو منقضی شده یا فعال نیست.',
          data: {
            result: 'denied_expired',
            message: 'اشتراک عضو منقضی شده یا فعال نیست.',
            member: formatMember(memberRow),
            membership: formattedMembership,
          },
        },
      };
    }

    if (
      branchRow &&
      ((branchRow.gender_policy === 'men' && memberRow.gender === 'female') ||
        (branchRow.gender_policy === 'women' && memberRow.gender === 'male'))
    ) {
      db.prepare(`
        INSERT INTO attendance (member_id, branch_id, membership_id, checked_in_at, check_date, method, result)
        VALUES (?, ?, ?, ?, ?, 'qr', 'denied_gender')
      `).run(memberId, branchId, membershipRow.id, nowIso, todayDate);

      return {
        status: 400,
        body: {
          success: false,
          message: 'شعبه انتخابی با جنسیت ثبت‌شده عضو همخوانی ندارد.',
          data: {
            result: 'denied_gender',
            message: 'عدم تطابق جنسیت با ضوابط شعبه انتخابی.',
            member: formatMember(memberRow),
            membership: formattedMembership,
          },
        },
      };
    }

    const info = db.prepare(`
      INSERT INTO attendance (member_id, branch_id, membership_id, checked_in_at, check_date, method, result)
      VALUES (?, ?, ?, ?, ?, 'qr', 'approved')
    `).run(memberId, branchId, membershipRow.id, nowIso, todayDate);
    logAudit({
      userId: session?.id ?? 0,
      actorName: session?.staffName || 'پرسنل پذیرش',
      category: 'input',
      action: 'checkin_qr',
      entityType: 'member',
      entityId: memberId,
      branchId,
      details: `ثبت ورود QR عضو #${memberId}`,
    });

    return {
      status: 200,
      body: {
        success: true,
        data: {
          result: 'approved',
          message: 'ورود با موفقیت ثبت شد. تمرین خوبی داشته باشید!',
          attendance_id: Number(info.lastInsertRowid),
          member: formatMember(memberRow),
          membership: formattedMembership,
        },
      },
    };
  }

  if (endpoint === '/checkin/search' && (method === 'GET' || method === 'POST')) {
    const q = String(
      method === 'POST'
        ? (body?.query ?? body?.q ?? '')
        : (searchParams.get('q') || searchParams.get('query') || '')
    ).trim();
    const qLatin = toLatinDigits(q);
    const qNorm = qLatin.startsWith('09') ? `+98${qLatin.slice(1)}` : qLatin;
    const likeQ = `%${q}%`;
    const likeLatin = `%${qLatin}%`;
    const likeNorm = `%${qNorm}%`;
    const rows = (
      scopedBranchId
        ? db.prepare(`
            SELECT m.* FROM members m
            WHERE (m.first_name LIKE ?
               OR m.last_name LIKE ?
               OR (m.first_name || ' ' || m.last_name) LIKE ?
               OR m.mobile LIKE ?
               OR m.mobile_normalized LIKE ?
               OR m.external_id LIKE ?)
              AND (m.home_branch_id = ? OR EXISTS (SELECT 1 FROM memberships ms WHERE ms.member_id = m.id AND ms.is_current = 1 AND ms.branch_id = ?))
            LIMIT 20
          `).all(likeQ, likeQ, likeQ, likeLatin, likeNorm, likeLatin, scopedBranchId, scopedBranchId)
        : db.prepare(`
            SELECT * FROM members
            WHERE first_name LIKE ?
               OR last_name LIKE ?
               OR (first_name || ' ' || last_name) LIKE ?
               OR mobile LIKE ?
               OR mobile_normalized LIKE ?
               OR external_id LIKE ?
            LIMIT 20
          `).all(likeQ, likeQ, likeQ, likeLatin, likeNorm, likeLatin)
    ) as any[];

    if (q) {
      logAudit({
        userId: session?.id ?? 0,
        actorName: session?.staffName || 'پرسنل پذیرش',
        category: 'export',
        action: 'member_search',
        entityType: 'member',
        details: `عبارت: «${q.slice(0, 60)}» (${rows.length} نتیجه)`,
      });
    }

    return {
      status: 200,
      body: {
        success: true,
        members: rows.map(formatMember),
      },
    };
  }

  if (endpoint === '/checkin/member' && method === 'POST') {
    const memberId = Number(body?.member_id);
    const branchId = Number(body?.branch_id || 1);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      return { status: 400, body: { success: false, message: 'شناسه عضو معتبر نیست.' } };
    }
    const memberRow = db.prepare('SELECT * FROM members WHERE id = ?').get(memberId) as any;
    if (!memberRow) {
      return { status: 404, body: { success: false, message: 'عضو مورد نظر یافت نشد.' } };
    }

    const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const todayDate = nowIso.slice(0, 10);
    const membershipRow = db.prepare('SELECT * FROM memberships WHERE member_id = ? AND is_current = 1').get(memberId) as any;
    const formattedMembership = formatMembership(membershipRow);

    if (!formattedMembership || !formattedMembership.is_active) {
      db.prepare(`
        INSERT INTO attendance (member_id, branch_id, membership_id, checked_in_at, check_date, method, result)
        VALUES (?, ?, ?, ?, ?, 'search', 'denied_expired')
      `).run(memberId, branchId, membershipRow?.id ?? null, nowIso, todayDate);

      return {
        status: 400,
        body: {
          success: false,
          message: 'اشتراک عضو منقضی شده یا فعال نیست.',
          data: {
            result: 'denied_expired',
            message: 'اشتراک عضو منقضی شده یا فعال نیست.',
            member: formatMember(memberRow),
            membership: formattedMembership,
          },
        },
      };
    }

    const info = db.prepare(`
      INSERT INTO attendance (member_id, branch_id, membership_id, checked_in_at, check_date, method, result)
      VALUES (?, ?, ?, ?, ?, 'search', 'approved')
    `).run(memberId, branchId, membershipRow.id, nowIso, todayDate);
    logAudit({
      userId: session?.id ?? 0,
      actorName: session?.staffName || 'پرسنل پذیرش',
      category: 'input',
      action: 'checkin_manual',
      entityType: 'member',
      entityId: memberId,
      branchId,
      details: `ثبت ورود دستی عضو #${memberId}`,
    });

    return {
      status: 200,
      body: {
        success: true,
        data: {
          result: 'approved',
          message: 'ورود دستی با موفقیت ثبت گردید.',
          attendance_id: Number(info.lastInsertRowid),
          member: formatMember(memberRow),
          membership: formattedMembership,
        },
      },
    };
  }

  if (endpoint === '/checkin/override' && method === 'POST') {
    const memberId = Number(body?.member_id);
    const branchId = Number(body?.branch_id || 1);
    const reason = String(body?.reason || '').trim() || 'تأیید پذیرش';
    if (!Number.isInteger(memberId) || memberId <= 0) {
      return { status: 400, body: { success: false, message: 'شناسه عضو معتبر نیست.' } };
    }
    const memberRow = db.prepare('SELECT * FROM members WHERE id = ?').get(memberId) as any;
    if (!memberRow) {
      return { status: 404, body: { success: false, message: 'عضو مورد نظر یافت نشد.' } };
    }
    const membershipRow = db.prepare('SELECT * FROM memberships WHERE member_id = ? AND is_current = 1').get(memberId) as any;
    const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const todayDate = nowIso.slice(0, 10);

    const info = db.prepare(`
      INSERT INTO attendance (member_id, branch_id, membership_id, checked_in_at, check_date, method, result, override_reason)
      VALUES (?, ?, ?, ?, ?, 'manual', 'override', ?)
    `).run(memberId, branchId, membershipRow?.id ?? null, nowIso, todayDate, reason);
    logAudit({
      userId: session?.id ?? 0,
      actorName: session?.staffName || 'پرسنل پذیرش',
      category: 'input',
      action: 'checkin_override',
      entityType: 'member',
      entityId: memberId,
      branchId,
      details: `دلیل: ${reason}`,
    });

    return {
      status: 200,
      body: {
        success: true,
        data: {
          result: 'override',
          message: 'ورود دستی با تأیید پذیرش (Override) ثبت گردید.',
          attendance_id: Number(info.lastInsertRowid),
          member: formatMember(memberRow),
        },
      },
    };
  }

  if (endpoint === '/checkin/today' && method === 'GET') {
    const branchId = scopedBranchId ?? Number(searchParams.get('branch_id') || 1);
    const targetDate = searchParams.get('date') || new Date().toISOString().slice(0, 10);
    const rows = db.prepare(`
      SELECT a.*, b.name as branch_name, b.slug as branch_slug, m.first_name, m.last_name, m.mobile
      FROM attendance a
      LEFT JOIN branches b ON b.id = a.branch_id
      LEFT JOIN members m ON m.id = a.member_id
      WHERE a.branch_id = ? AND a.check_date = ?
      ORDER BY a.checked_in_at DESC
      LIMIT 50
    `).all(branchId, targetDate) as any[];

    const records = rows.map((r) => {
      const timePart = (r.checked_in_at.split(' ')[1] || '18:00').slice(0, 5);
      const fullName = `${r.first_name || ''} ${r.last_name || ''}`.trim() || `عضو #${r.member_id}`;
      return {
        id: r.id,
        member_id: r.member_id,
        member_name: fullName,
        member: {
          id: r.member_id,
          full_name: fullName,
          mobile: r.mobile || '',
        },
        branch_id: r.branch_id,
        checked_in_at: r.checked_in_at,
        check_date: r.check_date,
        date_jalali: toPersianDigits(toJalali(r.check_date)),
        time: toPersianDigits(timePart),
        method: r.method,
        result: r.result,
        branch: { id: r.branch_id, name: r.branch_name, slug: r.branch_slug },
      };
    });

    return { status: 200, body: { success: true, records } };
  }

  // ── 5. Exercise & Diet Plans ──
  if (endpoint === '/me/plans' && method === 'GET') {
    const rows = db.prepare('SELECT * FROM member_plans WHERE member_id = ? ORDER BY id DESC').all(currentMemberId) as any[];
    const plans = rows.map((p) => ({
      ...p,
      created_at_jalali: toPersianDigits(toJalali((p.created_at || '2026-11-01').slice(0, 10))),
    }));
    return { status: 200, body: { success: true, plans } };
  }

  if (endpoint.startsWith('/staff/plans')) {
    if (method === 'GET') {
      const rows = db.prepare('SELECT * FROM member_plans ORDER BY id DESC').all() as any[];
      const plans = rows.map((p) => ({
        ...p,
        created_at_jalali: toPersianDigits(toJalali((p.created_at || '2026-11-01').slice(0, 10))),
      }));
      return { status: 200, body: { success: true, plans } };
    }

    if (method === 'POST') {
      const memberId = Number(body?.member_id || 101);
      const branchId = Number(body?.branch_id || 1);
      const planType = String(body?.plan_type || 'workout');
      const title = String(body?.title || 'برنامه ورزشی جدید');
      const validMonth = String(body?.valid_month || 'آبان ۱۴۰۵');
      const content = String(body?.content || '');
      const fileUrl = String(body?.file_url || '');
      const fileName = String(body?.file_name || '');
      const fileSize = String(body?.file_size || '');

      const info = db.prepare(`
        INSERT INTO member_plans (member_id, branch_id, trainer_id, plan_type, title, valid_month, content, file_url, file_name, file_size)
        VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?)
      `).run(memberId, branchId, planType, title, validMonth, content, fileUrl, fileName, fileSize);
      logAudit({
        userId: session?.id ?? 0,
        actorName: session?.staffName || 'پرسنل پذیرش',
        category: 'input',
        action: 'plan_create',
        entityType: 'member',
        entityId: memberId,
        branchId,
        details: `${planType}: ${title}`,
      });

      const created = db.prepare('SELECT * FROM member_plans WHERE id = ?').get(Number(info.lastInsertRowid)) as any;
      const targetMember = db.prepare('SELECT first_name, last_name, mobile_normalized FROM members WHERE id = ?').get(memberId) as any;
      if (targetMember?.mobile_normalized) {
        const memberName = `${String(targetMember.first_name || '').trim()} ${String(targetMember.last_name || '').trim()}`.trim() || 'ورزشکار';
        try {
          await sendPlanReadySms(targetMember.mobile_normalized, memberName);
        } catch {
          // Non-blocking SMS dispatch
        }
      }
      return {
        status: 200,
        body: {
          success: true,
          message: 'برنامه ماهانه با موفقیت ثبت شد.',
          plan: {
            ...created,
            created_at_jalali: toPersianDigits(toJalali((created.created_at || '2026-11-01').slice(0, 10))),
          },
        },
      };
    }

    if (method === 'DELETE') {
      const match = endpoint.match(/\/staff\/plans\/(\d+)/);
      if (match) {
        db.prepare('DELETE FROM member_plans WHERE id = ?').run(Number(match[1]));
        logAudit({
          userId: session?.id ?? 0,
          actorName: session?.staffName || 'پرسنل پذیرش',
          category: 'input',
          action: 'plan_delete',
          entityType: 'member_plan',
          entityId: Number(match[1]),
        });
      }
      return { status: 200, body: { success: true, message: 'برنامه با موفقیت حذف گردید.' } };
    }
  }

  // ── 6. Member Feedback & Management Replies ──
  if (endpoint === '/me/feedback') {
    if (method === 'GET') {
      const rows = db.prepare(`
        SELECT f.*, m.first_name, m.last_name, m.mobile
        FROM feedback f
        LEFT JOIN members m ON m.id = f.member_id
        WHERE f.member_id = ?
        ORDER BY f.id DESC
      `).all(currentMemberId) as any[];

      const feedback = rows.map((f) => ({
        ...f,
        created_at_jalali: toPersianDigits(toJalali((f.created_at || '2026-11-01').slice(0, 10))),
        responded_at_jalali: f.responded_at ? toPersianDigits(toJalali(f.responded_at.slice(0, 10))) : null,
        member_name: `${f.first_name || ''} ${f.last_name || ''}`.trim(),
        member_mobile: f.mobile,
      }));
      return { status: 200, body: { success: true, feedback } };
    }

    if (method === 'POST') {
      const category = String(body?.category || 'general');
      const rating = Math.min(5, Math.max(1, Number(body?.rating || 5)));
      const subject = String(body?.subject || '');
      const message = String(body?.message || '');
      const branchId = Number(body?.branch_id || 1);

      const info = db.prepare(`
        INSERT INTO feedback (member_id, branch_id, category, rating, subject, message, status)
        VALUES (?, ?, ?, ?, ?, ?, 'pending')
      `).run(currentMemberId, branchId, category, rating, subject, message);
      logAudit({
        userId: currentMemberId,
        actorName: `عضو #${currentMemberId}`,
        category: 'input',
        action: 'feedback_submit',
        entityType: 'feedback',
        entityId: Number(info.lastInsertRowid),
        branchId,
        details: subject,
      });

      const f = db.prepare('SELECT * FROM feedback WHERE id = ?').get(Number(info.lastInsertRowid)) as any;
      return {
        status: 200,
        body: {
          success: true,
          message: 'نظر و بازخورد شما با تشکر ثبت گردید.',
          feedback: {
            ...f,
            created_at_jalali: toPersianDigits(toJalali((f.created_at || '2026-11-01').slice(0, 10))),
          },
        },
      };
    }
  }

  if (endpoint.startsWith('/admin/feedback')) {
    if (endpoint.includes('/reply') && method === 'POST') {
      const match = endpoint.match(/\/admin\/feedback\/(\d+)\/reply/);
      const id = match ? Number(match[1]) : 0;
      const responseText = String(body?.response || '');

      db.prepare(`
        UPDATE feedback
        SET staff_response = ?, status = 'responded', responded_by = 1, responded_at = datetime('now')
        WHERE id = ?
      `).run(responseText, id);
      logAudit({
        userId: session?.id ?? 0,
        actorName: session?.staffName || 'پرسنل پذیرش',
        category: 'input',
        action: 'feedback_reply',
        entityType: 'feedback',
        entityId: id,
        details: responseText.slice(0, 120),
      });

      const updated = db.prepare('SELECT * FROM feedback WHERE id = ?').get(id) as any;
      return {
        status: 200,
        body: {
          success: true,
          message: 'پاسخ مدیریت با موفقیت ثبت شد.',
          feedback: {
            ...updated,
            created_at_jalali: toPersianDigits(toJalali((updated?.created_at || '2026-11-01').slice(0, 10))),
            responded_at_jalali: toPersianDigits(toJalali(new Date().toISOString().slice(0, 10))),
          },
        },
      };
    }

    const rows = db.prepare(`
      SELECT f.*, m.first_name, m.last_name, m.mobile
      FROM feedback f
      LEFT JOIN members m ON m.id = f.member_id
      ORDER BY f.id DESC
    `).all() as any[];

    const feedback = rows.map((f) => ({
      ...f,
      created_at_jalali: toPersianDigits(toJalali((f.created_at || '2026-11-01').slice(0, 10))),
      responded_at_jalali: f.responded_at ? toPersianDigits(toJalali(f.responded_at.slice(0, 10))) : null,
      member_name: `${f.first_name || ''} ${f.last_name || ''}`.trim() || 'عضو پروشات',
      member_mobile: f.mobile || '',
    }));

    return { status: 200, body: { success: true, feedback } };
  }

  // ── 7. Consultation & Club Tour Leads ──
  if (endpoint === '/leads' && method === 'POST') {
    const WINDOW_MS = 15 * 60 * 1000;
    if (isRateLimited('public_leads', rateKey, 5, WINDOW_MS)) {
      return { status: 429, body: { success: false, message: 'تعداد درخواست‌های ارسالی بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.' } };
    }
    const fullName = String(body?.full_name || '').trim().slice(0, 100);
    const rawMobile = String(body?.mobile || '').trim();
    const branchSlug = String(body?.branch_slug || 'premium').slice(0, 50);
    const goal = String(body?.goal || 'تناسب اندام و بدنسازی').slice(0, 120);
    const notes = String(body?.notes || '').slice(0, 500);

    if (!fullName || !isValidIranianMobile(rawMobile)) {
      return {
        status: 400,
        body: { success: false, message: 'لطفاً نام و شماره موبایل معتبر وارد نمایید.' },
      };
    }
    recordRateLimitHit('public_leads', rateKey, WINDOW_MS);

    const info = db.prepare(`
      INSERT INTO consultation_leads (full_name, mobile, branch_slug, goal, notes)
      VALUES (?, ?, ?, ?, ?)
    `).run(fullName, normalizePhone(rawMobile), branchSlug, goal, notes);
    logAudit({
      actorName: fullName,
      category: 'input',
      action: 'lead_submit',
      entityType: 'consultation_lead',
      entityId: Number(info.lastInsertRowid),
      details: `${branchSlug} · ${goal}`,
    });

    return {
      status: 200,
      body: {
        success: true,
        lead_id: Number(info.lastInsertRowid),
        message: 'درخواست مشاوره و بازدید شما ثبت شد. کارشناسان شعبه به‌زودی با شما تماس می‌گیرند.',
      },
    };
  }

  const LEAD_STAGES = new Set(['new', 'contacted', 'visited', 'joined', 'lost']);
  const LEAD_SOURCES = new Set(['phone', 'instagram', 'walk_in', 'website', 'referral']);

  if (endpoint === '/staff/leads' && method === 'GET') {
    const stageFilter = String(searchParams.get('stage') || '').trim();
    const branchParam = String(searchParams.get('branch') || '').trim();
    const sourceFilter = String(searchParams.get('source') || '').trim();
    const scopedBranchRow = scopedBranchId
      ? (db.prepare('SELECT slug FROM branches WHERE id = ?').get(scopedBranchId) as { slug: string } | undefined)
      : undefined;
    const effectiveBranchSlug = scopedBranchRow?.slug || (branchParam && branchParam !== 'all' ? branchParam : '');

    const clauses: string[] = [];
    const params: any[] = [];
    if (stageFilter && stageFilter !== 'all' && LEAD_STAGES.has(stageFilter)) {
      clauses.push('l.stage = ?');
      params.push(stageFilter);
    }
    if (effectiveBranchSlug) {
      clauses.push('l.branch_slug = ?');
      params.push(effectiveBranchSlug);
    }
    if (sourceFilter && sourceFilter !== 'all' && LEAD_SOURCES.has(sourceFilter)) {
      clauses.push('l.source = ?');
      params.push(sourceFilter);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rawLeads = db.prepare(`
      SELECT l.*, b.name as branch_name
      FROM consultation_leads l
      LEFT JOIN branches b ON b.slug = l.branch_slug
      ${whereSql}
      ORDER BY l.id DESC
      LIMIT 200
    `).all(...params) as any[];

    const leads = rawLeads.map((l) => ({
      ...l,
      stage: l.stage || l.status || 'new',
      source: l.source || 'website',
      branch_name: l.branch_name || l.branch_slug,
      created_at_jalali: toPersianDigits(toJalali(String(l.created_at || '').slice(0, 10))),
      next_follow_up_jalali: l.next_follow_up_at ? toPersianDigits(toJalali(l.next_follow_up_at)) : null,
    }));

    const statsScopeSql = effectiveBranchSlug ? 'WHERE branch_slug = ?' : '';
    const statsParams = effectiveBranchSlug ? [effectiveBranchSlug] : [];
    const allForStats = db.prepare(`SELECT stage, branch_slug, assigned_staff_name FROM consultation_leads ${statsScopeSql}`).all(...statsParams) as any[];
    const byStage: Record<string, number> = { new: 0, contacted: 0, visited: 0, joined: 0, lost: 0 };
    const byBranchMap = new Map<string, { branch_slug: string; total: number; joined: number }>();
    const byStaffMap = new Map<string, { staff_name: string; total: number; joined: number }>();
    for (const r of allForStats) {
      const st = LEAD_STAGES.has(r.stage) ? r.stage : 'new';
      byStage[st] = (byStage[st] || 0) + 1;
      const bKey = String(r.branch_slug || 'unknown');
      const bItem = byBranchMap.get(bKey) || { branch_slug: bKey, total: 0, joined: 0 };
      bItem.total++;
      if (st === 'joined') bItem.joined++;
      byBranchMap.set(bKey, bItem);

      const sKey = String(r.assigned_staff_name || 'ثبت از سایت');
      const sItem = byStaffMap.get(sKey) || { staff_name: sKey, total: 0, joined: 0 };
      sItem.total++;
      if (st === 'joined') sItem.joined++;
      byStaffMap.set(sKey, sItem);
    }
    const branchNameLookup = new Map<string, string>(
      (db.prepare('SELECT slug, name FROM branches').all() as Array<{ slug: string; name: string }>).map((b) => [b.slug, b.name])
    );
    const total = allForStats.length;
    const joined = byStage.joined || 0;
    return {
      status: 200,
      body: {
        success: true,
        leads,
        stats: {
          total,
          joined,
          conversion_rate: total > 0 ? Math.round((joined / total) * 100) : 0,
          by_stage: byStage,
          by_branch: Array.from(byBranchMap.values()).map((x) => ({
            ...x,
            branch_name: branchNameLookup.get(x.branch_slug) || x.branch_slug,
            conversion_rate: x.total > 0 ? Math.round((x.joined / x.total) * 100) : 0,
          })),
          by_staff: Array.from(byStaffMap.values()).map((x) => ({
            ...x,
            conversion_rate: x.total > 0 ? Math.round((x.joined / x.total) * 100) : 0,
          })),
        },
      },
    };
  }

  if (endpoint === '/staff/leads' && method === 'POST') {
    const fullName = String(body?.full_name || '').trim();
    const rawMobile = String(body?.mobile || '').trim();
    const rawBranchSlug = String(body?.branch_slug || '').trim();
    const source = LEAD_SOURCES.has(String(body?.source || '')) ? String(body.source) : 'phone';
    const goal = String(body?.goal || 'تناسب اندام و بدنسازی').trim().slice(0, 120);
    const notes = String(body?.notes || '').trim().slice(0, 500) || null;
    const nextFollowUpAt = /^\d{4}-\d{2}-\d{2}$/.test(String(body?.next_follow_up_at || ''))
      ? String(body.next_follow_up_at)
      : null;

    if (fullName.length < 2 || !isValidIranianMobile(rawMobile)) {
      return { status: 400, body: { success: false, message: 'لطفاً نام و شماره موبایل معتبر وارد کنید.' } };
    }

    const scopedBranchRow = scopedBranchId
      ? (db.prepare('SELECT slug, id FROM branches WHERE id = ?').get(scopedBranchId) as { slug: string; id: number } | undefined)
      : undefined;
    const branchSlug = scopedBranchRow?.slug || rawBranchSlug || 'premium';
    const branchRow = db.prepare('SELECT id, slug, name FROM branches WHERE slug = ?').get(branchSlug) as { id: number; slug: string; name: string } | undefined;
    if (!branchRow) {
      return { status: 400, body: { success: false, message: 'شعبه انتخاب‌شده معتبر نیست.' } };
    }

    const mobileNorm = normalizePhone(rawMobile);
    const existingMember = db.prepare('SELECT id FROM members WHERE mobile_normalized = ? LIMIT 1').get(mobileNorm) as { id: number } | undefined;
    const info = db.prepare(`
      INSERT INTO consultation_leads (
        full_name, mobile, branch_slug, goal, notes, status, source, stage,
        next_follow_up_at, assigned_staff_id, assigned_staff_name, converted_member_id, updated_at
      )
      VALUES (?, ?, ?, ?, ?, 'new', ?, 'new', ?, ?, ?, ?, datetime('now'))
    `).run(
      fullName,
      mobileNorm,
      branchRow.slug,
      goal,
      notes,
      source,
      nextFollowUpAt,
      session?.id ?? 0,
      session?.staffName || 'پرسنل پذیرش',
      existingMember?.id ?? null
    );
    const newId = Number(info.lastInsertRowid);
    logAudit({
      userId: session?.id ?? 0,
      actorName: session?.staffName || 'پرسنل پذیرش',
      category: 'input',
      action: 'lead_create',
      entityType: 'consultation_lead',
      entityId: newId,
      branchId: branchRow.id,
      details: `${fullName} · ${source} · ${branchRow.slug}`,
    });
    const created = db.prepare('SELECT l.*, b.name as branch_name FROM consultation_leads l LEFT JOIN branches b ON b.slug = l.branch_slug WHERE l.id = ?').get(newId) as any;
    return {
      status: 201,
      body: {
        success: true,
        lead: {
          ...created,
          created_at_jalali: toPersianDigits(toJalali(String(created.created_at || '').slice(0, 10))),
          next_follow_up_jalali: created.next_follow_up_at ? toPersianDigits(toJalali(created.next_follow_up_at)) : null,
        },
        message: 'سرنخ فروش جدید ثبت شد.',
      },
    };
  }

  const leadStageMatch = endpoint.match(/^\/staff\/leads\/(\d+)\/stage$/);
  if (leadStageMatch && method === 'POST') {
    const leadId = Number(leadStageMatch[1]);
    const stage = String(body?.stage || '').trim();
    if (!LEAD_STAGES.has(stage)) {
      return { status: 400, body: { success: false, message: 'مرحله انتخاب‌شده معتبر نیست.' } };
    }
    const existing = db.prepare('SELECT * FROM consultation_leads WHERE id = ?').get(leadId) as any;
    if (!existing) {
      return { status: 404, body: { success: false, message: 'سرنخ مورد نظر یافت نشد.' } };
    }
    if (scopedBranchId) {
      const bRow = db.prepare('SELECT id FROM branches WHERE slug = ?').get(existing.branch_slug) as { id: number } | undefined;
      if (!bRow || bRow.id !== scopedBranchId) {
        return { status: 403, body: { success: false, message: 'شما مجاز به ویرایش سرنخ شعبه دیگر نیستید.' } };
      }
    }
    const nextFollowUpAt =
      body?.next_follow_up_at !== undefined
        ? (/^\d{4}-\d{2}-\d{2}$/.test(String(body.next_follow_up_at || '')) ? String(body.next_follow_up_at) : null)
        : existing.next_follow_up_at;
    const lostReason = stage === 'lost' ? String(body?.lost_reason || existing.lost_reason || '').trim().slice(0, 200) || null : null;
    const notes = body?.notes !== undefined ? String(body.notes || '').trim().slice(0, 500) || null : existing.notes;

    db.prepare(`
      UPDATE consultation_leads
      SET stage = ?, status = ?, next_follow_up_at = ?, lost_reason = ?, notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(stage, stage, nextFollowUpAt, lostReason, notes, leadId);

    const bRow = db.prepare('SELECT id FROM branches WHERE slug = ?').get(existing.branch_slug) as { id: number } | undefined;
    logAudit({
      userId: session?.id ?? 0,
      actorName: session?.staffName || 'پرسنل پذیرش',
      category: 'input',
      action: 'lead_stage_update',
      entityType: 'consultation_lead',
      entityId: leadId,
      branchId: bRow?.id ?? null,
      details: `${existing.stage || 'new'} → ${stage}${lostReason ? ` (${lostReason})` : ''}`,
    });

    const updated = db.prepare('SELECT l.*, b.name as branch_name FROM consultation_leads l LEFT JOIN branches b ON b.slug = l.branch_slug WHERE l.id = ?').get(leadId) as any;
    return {
      status: 200,
      body: {
        success: true,
        lead: {
          ...updated,
          created_at_jalali: toPersianDigits(toJalali(String(updated.created_at || '').slice(0, 10))),
          next_follow_up_jalali: updated.next_follow_up_at ? toPersianDigits(toJalali(updated.next_follow_up_at)) : null,
        },
        message: 'وضعیت سرنخ به‌روزرسانی شد.',
      },
    };
  }

  // ── 7b. CRM Phase 3: Targeted SMS Campaigns & SMS Logs (Super Admin only) ──
  if (endpoint === '/staff/sms-logs' && method === 'GET') {
    const limit = Math.min(200, Math.max(1, Number(searchParams.get('limit') || 50)));
    const rows = db.prepare(`
      SELECT s.*, m.first_name, m.last_name
      FROM sms_logs s
      LEFT JOIN members m ON m.id = s.member_id
      ORDER BY s.id DESC
      LIMIT ?
    `).all(limit) as any[];
    return {
      status: 200,
      body: {
        success: true,
        data: rows.map((r) => ({
          id: r.id,
          member_id: r.member_id,
          member_name: `${r.first_name || ''} ${r.last_name || ''}`.trim() || null,
          mobile: r.mobile,
          pattern_code: r.pattern_code,
          kind: r.kind,
          sent: Boolean(r.sent),
          error: r.error || null,
          campaign_id: r.campaign_id || null,
          created_at: r.created_at,
          created_at_jalali: toPersianDigits(toJalali(String(r.created_at || '').slice(0, 10))),
        })),
      },
    };
  }

  if (endpoint === '/staff/campaigns/preview' && method === 'POST') {
    const recipients = queryCampaignRecipients(body || {});
    return {
      status: 200,
      body: {
        success: true,
        total_count: recipients.length,
        cap: 500,
        over_cap: recipients.length > 500,
        sample: recipients.slice(0, 20).map((m) => ({
          id: m.id,
          name: `${m.first_name || ''} ${m.last_name || ''}`.trim() || 'ورزشکار',
          mobile: m.mobile,
        })),
      },
    };
  }

  if (endpoint === '/staff/campaigns/send' && method === 'POST') {
    const patternCode = toLatinDigits(String(body?.pattern_code || '')).trim();
    if (!/^\d{1,10}$/.test(patternCode)) {
      return { status: 400, body: { success: false, message: 'لطفاً کد پترن پیامک معتبر و تأییدشده وارد کنید.' } };
    }
    if (body?.confirm !== true) {
      return { status: 400, body: { success: false, message: 'تأیید نهایی قبل از ارسال کمپین الزامی است.' } };
    }
    const recipients = queryCampaignRecipients(body || {});
    if (recipients.length === 0) {
      return { status: 400, body: { success: false, message: 'هیچ مخاطبی با این فیلتر یافت نشد.' } };
    }
    if (recipients.length > 500) {
      return { status: 400, body: { success: false, message: 'حداکثر سقف مجاز هر کمپین ۵۰۰ مخاطب است. فیلتر را محدودتر کنید.' } };
    }
    const campaignId = `cmp-${Date.now()}`;
    const hasApiKey = Boolean(getPanelPayamakConfig().apiKey);
    let sent = 0;
    let failed = 0;
    let skipped = 0;
    for (let i = 0; i < recipients.length; i++) {
      const m = recipients[i];
      const name = `${m.first_name || ''} ${m.last_name || ''}`.trim() || 'ورزشکار';
      const res = await sendPatternSms(m.mobile_normalized, patternCode, { name }, {
        kind: 'campaign',
        memberId: m.id,
        campaignId,
      });
      if (res.sent) sent++;
      else if (res.skipped) skipped++;
      else failed++;
      if (hasApiKey && i < recipients.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
    }
    logAudit({
      userId: session?.id ?? 0,
      actorName: session?.staffName || 'مدیر کل',
      category: 'admin',
      action: 'campaign_send',
      entityType: 'sms_campaign',
      details: `کمپین ${campaignId} · پترن ${patternCode} · کل: ${recipients.length} (ارسال: ${sent}، رد: ${skipped}، خطا: ${failed})`,
    });
    return {
      status: 200,
      body: {
        success: true,
        campaign_id: campaignId,
        total: recipients.length,
        sent,
        failed,
        skipped,
        message: hasApiKey
          ? `کمپین اجرا شد: ${toPersianDigits(sent)} ارسال موفق، ${toPersianDigits(failed)} خطا.`
          : `ارسال پیامک شبیه‌سازی و در لاگ ثبت شد (کلید API تنظیم نشده است).`,
      },
    };
  }

  // ── 7c. CRM Phase 4: Payments Ledger & Membership Freeze/Unfreeze ──
  const PAYMENT_METHODS = new Set(['cash', 'pos', 'card_to_card']);

  if (endpoint === '/staff/payments' && method === 'POST') {
    const memberId = Number(body?.member_id || 0);
    const amountToman = Math.round(Number(toLatinDigits(String(body?.amount_toman ?? '')).replace(/[^\d.-]/g, '')));
    const methodName = String(body?.method || 'pos').trim();
    const membershipId = Number(body?.membership_id || 0) || null;
    const note = String(body?.note || '').trim().slice(0, 300) || null;

    if (!memberId) {
      return { status: 400, body: { success: false, message: 'شناسه عضو نامعتبر است.' } };
    }
    const memberRow = db.prepare('SELECT id, first_name, last_name, home_branch_id FROM members WHERE id = ?').get(memberId) as any;
    if (!memberRow) {
      return { status: 404, body: { success: false, message: 'عضو مورد نظر یافت نشد.' } };
    }
    if (!Number.isFinite(amountToman) || amountToman <= 0) {
      return { status: 400, body: { success: false, message: 'مبلغ پرداخت باید عددی مثبت به تومان باشد.' } };
    }
    if (!PAYMENT_METHODS.has(methodName)) {
      return { status: 400, body: { success: false, message: 'روش پرداخت معتبر نیست.' } };
    }

    const reqBranchId = Number(body?.branch_id || 0) || memberRow.home_branch_id || 1;
    if (scopedBranchId && reqBranchId !== scopedBranchId) {
      return { status: 403, body: { success: false, message: 'شما مجاز به ثبت پرداخت برای شعبه دیگر نیستید.' } };
    }
    const branchId = scopedBranchId ?? reqBranchId;
    const branchRow = db.prepare('SELECT id, name FROM branches WHERE id = ?').get(branchId) as { id: number; name: string } | undefined;
    if (!branchRow) {
      return { status: 400, body: { success: false, message: 'شعبه انتخاب‌شده معتبر نیست.' } };
    }

    const info = db.prepare(`
      INSERT INTO payments (member_id, branch_id, membership_id, amount_toman, method, staff_id, staff_name, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(memberId, branchId, membershipId, amountToman, methodName, session?.id ?? 0, session?.staffName || 'پرسنل پذیرش', note);
    const payId = Number(info.lastInsertRowid);
    logAudit({
      userId: session?.id ?? 0,
      actorName: session?.staffName || 'پرسنل پذیرش',
      category: 'input',
      action: 'payment_create',
      entityType: 'payment',
      entityId: payId,
      branchId,
      details: `عضو #${memberId} · ${amountToman.toLocaleString('en-US')} تومان (${methodName})`,
    });
    const created = db.prepare(`
      SELECT p.*, b.name as branch_name, m.first_name, m.last_name
      FROM payments p
      LEFT JOIN branches b ON b.id = p.branch_id
      LEFT JOIN members m ON m.id = p.member_id
      WHERE p.id = ?
    `).get(payId) as any;
    return {
      status: 201,
      body: {
        success: true,
        payment: {
          ...created,
          member_name: `${created.first_name || ''} ${created.last_name || ''}`.trim() || `عضو #${created.member_id}`,
          created_at_jalali: toPersianDigits(toJalali(String(created.created_at || '').slice(0, 10))),
        },
        message: 'پرداخت با موفقیت در صندوق ثبت شد.',
      },
    };
  }

  if (endpoint === '/staff/payments' && method === 'GET') {
    const todayIso = new Date().toISOString().slice(0, 10);
    const fromIso = /^\d{4}-\d{2}-\d{2}$/.test(String(searchParams.get('from') || ''))
      ? String(searchParams.get('from'))
      : addDaysIso(todayIso, -30);
    const toIso = /^\d{4}-\d{2}-\d{2}$/.test(String(searchParams.get('to') || ''))
      ? String(searchParams.get('to'))
      : todayIso;
    const reqBranchId = Number(searchParams.get('branch_id') || 0) || null;
    if (scopedBranchId && reqBranchId && reqBranchId !== scopedBranchId) {
      return { status: 403, body: { success: false, message: 'شما مجاز به مشاهده گزارش پرداخت شعبه دیگر نیستید.' } };
    }
    const effectiveBranchId = scopedBranchId ?? reqBranchId;

    const clauses = ['substr(p.created_at, 1, 10) >= ?', 'substr(p.created_at, 1, 10) <= ?'];
    const params: any[] = [fromIso, toIso];
    if (effectiveBranchId) {
      clauses.push('p.branch_id = ?');
      params.push(effectiveBranchId);
    }

    const rawRows = db.prepare(`
      SELECT p.*, b.name as branch_name, m.first_name, m.last_name
      FROM payments p
      LEFT JOIN branches b ON b.id = p.branch_id
      LEFT JOIN members m ON m.id = p.member_id
      WHERE ${clauses.join(' AND ')}
      ORDER BY p.id DESC
      LIMIT 200
    `).all(...params) as any[];

    const byMethod: Record<string, number> = { cash: 0, pos: 0, card_to_card: 0 };
    let totalRangeToman = 0;
    for (const r of rawRows) {
      const amt = Number(r.amount_toman) || 0;
      totalRangeToman += amt;
      if (byMethod[r.method] !== undefined) byMethod[r.method] += amt;
    }

    const shiftRow = db.prepare(`
      SELECT COALESCE(SUM(amount_toman), 0) as total
      FROM payments
      WHERE substr(created_at, 1, 10) = ? AND staff_id = ?
      ${effectiveBranchId ? 'AND branch_id = ?' : ''}
    `).get(...(effectiveBranchId ? [todayIso, session?.id ?? 0, effectiveBranchId] : [todayIso, session?.id ?? 0])) as { total: number };

    const todayRow = db.prepare(`
      SELECT COALESCE(SUM(amount_toman), 0) as total
      FROM payments
      WHERE substr(created_at, 1, 10) = ?
      ${effectiveBranchId ? 'AND branch_id = ?' : ''}
    `).get(...(effectiveBranchId ? [todayIso, effectiveBranchId] : [todayIso])) as { total: number };

    const monthlyByBranch =
      effectiveStaffRole === 'super_admin' || effectiveStaffRole === 'branch_manager' || effectiveStaffRole === 'crm_specialist' || effectiveStaffRole === 'branch_reporter'
        ? (db.prepare(`
            SELECT p.branch_id, b.name as branch_name, COUNT(*) as count, COALESCE(SUM(p.amount_toman), 0) as total_toman
            FROM payments p
            LEFT JOIN branches b ON b.id = p.branch_id
            WHERE substr(p.created_at, 1, 10) >= ? AND substr(p.created_at, 1, 10) <= ?
            ${effectiveBranchId ? 'AND p.branch_id = ?' : ''}
            GROUP BY p.branch_id, b.name
            ORDER BY total_toman DESC
          `).all(...(effectiveBranchId ? [fromIso, toIso, effectiveBranchId] : [fromIso, toIso])) as any[])
        : [];

    return {
      status: 200,
      body: {
        success: true,
        payments: rawRows.map((r) => ({
          ...r,
          member_name: `${r.first_name || ''} ${r.last_name || ''}`.trim() || `عضو #${r.member_id}`,
          branch_name: r.branch_name || `شعبه #${r.branch_id}`,
          created_at_jalali: toPersianDigits(toJalali(String(r.created_at || '').slice(0, 10))),
        })),
        today_shift_total_toman: shiftRow.total,
        today_total_toman: todayRow.total,
        total_range_toman: totalRangeToman,
        by_method: byMethod,
        monthly_by_branch: monthlyByBranch,
      },
    };
  }

  const freezeMatch = endpoint.match(/^\/staff\/memberships\/(\d+)\/(freeze|unfreeze)$/);
  if (freezeMatch && method === 'POST') {
    const msId = Number(freezeMatch[1]);
    const op = freezeMatch[2];
    const ms = db.prepare('SELECT * FROM memberships WHERE id = ?').get(msId) as any;
    if (!ms) {
      return { status: 404, body: { success: false, message: 'اشتراک مورد نظر یافت نشد.' } };
    }
    if (scopedBranchId && ms.branch_id !== scopedBranchId) {
      return { status: 403, body: { success: false, message: 'شما مجاز به تغییر اشتراک شعبه دیگر نیستید.' } };
    }
    const todayIso = new Date().toISOString().slice(0, 10);

    if (op === 'freeze') {
      const reason = String(body?.reason || '').trim().slice(0, 250);
      if (reason.length < 2) {
        return { status: 400, body: { success: false, message: 'ذکر دلیل فریز اشتراک الزامی است.' } };
      }
      if (ms.status !== 'active') {
        return { status: 409, body: { success: false, message: 'فقط اشتراک فعال قابل فریز شدن است.' } };
      }
      db.prepare(`
        UPDATE memberships
        SET status = 'frozen', freeze_starts_at = ?, freeze_ends_at = NULL, freeze_reason = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(todayIso, reason, msId);
      logAudit({
        userId: session?.id ?? 0,
        actorName: session?.staffName || 'پرسنل پذیرش',
        category: 'input',
        action: 'membership_freeze',
        entityType: 'membership',
        entityId: msId,
        branchId: ms.branch_id,
        details: `عضو #${ms.member_id} · دلیل: ${reason}`,
      });
      const updated = db.prepare('SELECT * FROM memberships WHERE id = ?').get(msId) as any;
      return { status: 200, body: { success: true, membership: formatMembership(updated), message: 'اشتراک با موفقیت فریز شد.' } };
    } else {
      if (ms.status !== 'frozen') {
        return { status: 409, body: { success: false, message: 'این اشتراک در وضعیت فریز نیست.' } };
      }
      const frozenDays = ms.freeze_starts_at ? daysBetweenIso(String(ms.freeze_starts_at), todayIso) : 0;
      const newExpiresAt = addDaysIso(String(ms.expires_at).slice(0, 10), frozenDays);
      db.prepare(`
        UPDATE memberships
        SET status = 'active', freeze_ends_at = ?, expires_at = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(todayIso, newExpiresAt, msId);
      logAudit({
        userId: session?.id ?? 0,
        actorName: session?.staffName || 'پرسنل پذیرش',
        category: 'input',
        action: 'membership_unfreeze',
        entityType: 'membership',
        entityId: msId,
        branchId: ms.branch_id,
        details: `عضو #${ms.member_id} · تمدید خودکار ${frozenDays} روز تا ${newExpiresAt}`,
      });
      const updated = db.prepare('SELECT * FROM memberships WHERE id = ?').get(msId) as any;
      return {
        status: 200,
        body: {
          success: true,
          membership: formatMembership(updated),
          extended_days: frozenDays,
          message: `فریز برداشته شد و ${toPersianDigits(frozenDays)} روز به اعتبار اشتراک اضافه گردید.`,
        },
      };
    }
  }

  // ── 8. Careers & Recruitment Applications ──
  if (endpoint === '/careers' && method === 'POST') {
    const WINDOW_MS = 15 * 60 * 1000;
    if (isRateLimited('public_careers', rateKey, 5, WINDOW_MS)) {
      return { status: 429, body: { success: false, message: 'تعداد درخواست‌های ارسالی بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.' } };
    }
    const fullName = String(body?.full_name || '').trim().slice(0, 100);
    const rawMobile = String(body?.mobile || '').trim();
    const role = String(body?.role || 'مربی فیتنس و بدنسازی').slice(0, 100);
    const branchSlug = String(body?.branch_slug || 'all').slice(0, 50);
    const workBackground = String(body?.work_background || '').trim().slice(0, 2000);
    const certifications = String(body?.certifications || '').trim().slice(0, 500);

    if (!fullName || !isValidIranianMobile(rawMobile) || !workBackground) {
      return {
        status: 400,
        body: { success: false, message: 'لطفاً نام، شماره موبایل و سوابق کاری را به‌طور کامل وارد فرمایید.' },
      };
    }
    recordRateLimitHit('public_careers', rateKey, WINDOW_MS);

    const info = db.prepare(`
      INSERT INTO career_applications (full_name, mobile, role, branch_slug, work_background, certifications)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(fullName, normalizePhone(rawMobile), role, branchSlug, workBackground, certifications);
    logAudit({
      actorName: fullName,
      category: 'input',
      action: 'career_submit',
      entityType: 'career_application',
      entityId: Number(info.lastInsertRowid),
      details: `${role} (${branchSlug})`,
    });

    try {
      await sendCareersReceivedSms(normalizePhone(rawMobile), fullName);
    } catch {
      // Non-blocking SMS dispatch
    }

    return {
      status: 200,
      body: {
        success: true,
        application_id: Number(info.lastInsertRowid),
        message: 'درخواست همکاری شما با موفقیت ثبت شد. مدیریت منابع انسانی پس از بررسی سوابق با شما تماس خواهد گرفت.',
      },
    };
  }

  if (endpoint === '/staff/careers' && method === 'GET') {
    const applications = db.prepare('SELECT * FROM career_applications ORDER BY id DESC LIMIT 100').all();
    logAudit({
      userId: session?.id ?? 0,
      actorName: session?.staffName || 'پرسنل پذیرش',
      category: 'export',
      action: 'careers_list_view',
      entityType: 'career_application',
      details: `${applications.length} مورد`,
    });
    return { status: 200, body: { success: true, applications } };
  }

  // ── 11. Staff Overview, Expiring-Soon Follow-Up, CSV Export & Test Cleanup ──
  if (endpoint === '/staff/overview' && method === 'GET') {
    const todayIso = new Date().toISOString().slice(0, 10);
    const in7DaysIso = addDaysIso(todayIso, 7);
    const requestedBranchId = Number(searchParams.get('branch_id') || 0) || null;
    const effectiveBranchId = scopedBranchId ?? requestedBranchId;
    const scopedBranchRow = effectiveBranchId
      ? (db.prepare('SELECT id, name FROM branches WHERE id = ?').get(effectiveBranchId) as { id: number; name: string } | undefined)
      : undefined;

    const totalMembers = effectiveBranchId
      ? (db.prepare(`
          SELECT COUNT(*) as cnt FROM members
          WHERE home_branch_id = ? OR id IN (SELECT member_id FROM memberships WHERE branch_id = ?)
        `).get(effectiveBranchId, effectiveBranchId) as { cnt: number }).cnt
      : (db.prepare('SELECT COUNT(*) as cnt FROM members').get() as { cnt: number }).cnt;
    const activeMemberships = effectiveBranchId
      ? (db.prepare(`
          SELECT COUNT(*) as cnt FROM memberships WHERE is_current = 1 AND status = 'active' AND expires_at >= ? AND branch_id = ?
        `).get(todayIso, effectiveBranchId) as { cnt: number }).cnt
      : (db.prepare(`
          SELECT COUNT(*) as cnt FROM memberships WHERE is_current = 1 AND status = 'active' AND expires_at >= ?
        `).get(todayIso) as { cnt: number }).cnt;
    const pendingRegistrations = effectiveBranchId
      ? (db.prepare(`
          SELECT COUNT(*) as cnt FROM membership_registrations WHERE status = 'pending' AND branch_id = ?
        `).get(effectiveBranchId) as { cnt: number }).cnt
      : (db.prepare(`
          SELECT COUNT(*) as cnt FROM membership_registrations WHERE status = 'pending'
        `).get() as { cnt: number }).cnt;
    const todayCheckins = effectiveBranchId
      ? (db.prepare(`
          SELECT COUNT(*) as cnt FROM attendance WHERE check_date = ? AND branch_id = ?
        `).get(todayIso, effectiveBranchId) as { cnt: number }).cnt
      : (db.prepare(`
          SELECT COUNT(*) as cnt FROM attendance WHERE check_date = ?
        `).get(todayIso) as { cnt: number }).cnt;
    const careersCount = (db.prepare('SELECT COUNT(*) as cnt FROM career_applications').get() as { cnt: number }).cnt;

    const expiringRows = (
      effectiveBranchId
        ? db.prepare(`
            SELECT ms.id, ms.member_id, ms.plan_name, ms.expires_at, b.name as branch_name,
                   m.first_name, m.last_name, m.mobile
            FROM memberships ms
            JOIN members m ON m.id = ms.member_id
            LEFT JOIN branches b ON b.id = ms.branch_id
            WHERE ms.is_current = 1
              AND ms.status = 'active'
              AND ms.expires_at >= ?
              AND ms.expires_at <= ?
              AND ms.branch_id = ?
            ORDER BY ms.expires_at ASC
            LIMIT 50
          `).all(todayIso, in7DaysIso, effectiveBranchId)
        : db.prepare(`
            SELECT ms.id, ms.member_id, ms.plan_name, ms.expires_at, b.name as branch_name,
                   m.first_name, m.last_name, m.mobile
            FROM memberships ms
            JOIN members m ON m.id = ms.member_id
            LEFT JOIN branches b ON b.id = ms.branch_id
            WHERE ms.is_current = 1
              AND ms.status = 'active'
              AND ms.expires_at >= ?
              AND ms.expires_at <= ?
            ORDER BY ms.expires_at ASC
            LIMIT 50
          `).all(todayIso, in7DaysIso)
    ) as any[];

    const nowMs = Date.now();
    const expiringSoon = expiringRows.map((r) => {
      const daysLeft = Math.max(0, Math.ceil((new Date(r.expires_at).getTime() - nowMs) / (1000 * 60 * 60 * 24)));
      return {
        id: r.id,
        member_id: r.member_id,
        full_name: `${String(r.first_name || '').trim()} ${String(r.last_name || '').trim()}`.trim() || `عضو #${r.member_id}`,
        mobile: r.mobile || '',
        branch_name: r.branch_name || '',
        plan_name: r.plan_name || '',
        expires_at_jalali: toPersianDigits(toJalali(r.expires_at)),
        days_remaining: daysLeft,
        days_remaining_persian: toPersianDigits(daysLeft),
      };
    });

    return {
      status: 200,
      body: {
        success: true,
        scoped_branch_id: scopedBranchRow?.id ?? null,
        scoped_branch_name: scopedBranchRow?.name ?? null,
        stats: {
          total_members: totalMembers,
          active_memberships: activeMemberships,
          pending_registrations: pendingRegistrations,
          today_checkins: todayCheckins,
          careers_count: careersCount,
        },
        expiring_soon: expiringSoon,
      },
    };
  }

  if (endpoint === '/staff/export' && method === 'GET') {
    const exportType = String(searchParams.get('type') || '').trim();
    const todayIso = new Date().toISOString().slice(0, 10);

    if (exportType === 'members') {
      const rows = (
        scopedBranchId
          ? db.prepare(`
              SELECT m.id, m.first_name, m.last_name, m.mobile, m.date_of_birth, m.gender,
                     b.name as home_branch_name, m.created_at
              FROM members m
              LEFT JOIN branches b ON b.id = m.home_branch_id
              WHERE m.home_branch_id = ? OR EXISTS (SELECT 1 FROM memberships ms WHERE ms.member_id = m.id AND ms.branch_id = ?)
              ORDER BY m.id DESC
            `).all(scopedBranchId, scopedBranchId)
          : db.prepare(`
              SELECT m.id, m.first_name, m.last_name, m.mobile, m.date_of_birth, m.gender,
                     b.name as home_branch_name, m.created_at
              FROM members m
              LEFT JOIN branches b ON b.id = m.home_branch_id
              ORDER BY m.id DESC
            `).all()
      ) as any[];
      const lines = [
        ['id', 'first_name', 'last_name', 'mobile', 'date_of_birth', 'gender', 'home_branch', 'created_at'].join(','),
        ...rows.map((r) => [r.id, r.first_name, r.last_name, r.mobile, r.date_of_birth || '', r.gender || '', r.home_branch_name || '', r.created_at].map(csvCell).join(',')),
      ];
      logAudit({
        userId: session?.id ?? 0,
        actorName: session?.staffName || 'پرسنل پذیرش',
        category: 'export',
        action: 'data_export',
        entityType: 'members',
        branchId: scopedBranchId,
        details: `خروجی اکسل اعضا (${rows.length} رکورد)`,
      });
      return {
        status: 200,
        body: { success: true, filename: `proshot-members-${todayIso}.csv`, csv: '\uFEFF' + lines.join('\r\n'), count: rows.length },
      };
    }

    if (exportType === 'attendance') {
      const rows = (
        scopedBranchId
          ? db.prepare(`
              SELECT a.id, a.check_date, a.checked_in_at, a.method, a.result,
                     b.name as branch_name, m.first_name, m.last_name, m.mobile
              FROM attendance a
              LEFT JOIN branches b ON b.id = a.branch_id
              LEFT JOIN members m ON m.id = a.member_id
              WHERE a.branch_id = ?
              ORDER BY a.id DESC
              LIMIT 2000
            `).all(scopedBranchId)
          : db.prepare(`
              SELECT a.id, a.check_date, a.checked_in_at, a.method, a.result,
                     b.name as branch_name, m.first_name, m.last_name, m.mobile
              FROM attendance a
              LEFT JOIN branches b ON b.id = a.branch_id
              LEFT JOIN members m ON m.id = a.member_id
              ORDER BY a.id DESC
              LIMIT 2000
            `).all()
      ) as any[];
      const lines = [
        ['id', 'check_date', 'checked_in_at', 'branch', 'member_name', 'mobile', 'method', 'result'].join(','),
        ...rows.map((r) => [
          r.id, r.check_date, r.checked_in_at, r.branch_name || '',
          `${r.first_name || ''} ${r.last_name || ''}`.trim(), r.mobile || '', r.method, r.result,
        ].map(csvCell).join(',')),
      ];
      logAudit({
        userId: session?.id ?? 0,
        actorName: session?.staffName || 'پرسنل پذیرش',
        category: 'export',
        action: 'data_export',
        entityType: 'attendance',
        branchId: scopedBranchId,
        details: `خروجی اکسل ترددها (${rows.length} رکورد)`,
      });
      return {
        status: 200,
        body: { success: true, filename: `proshot-attendance-${todayIso}.csv`, csv: '\uFEFF' + lines.join('\r\n'), count: rows.length },
      };
    }

    if (exportType === 'careers') {
      const rows = db.prepare('SELECT * FROM career_applications ORDER BY id DESC').all() as any[];
      const lines = [
        ['id', 'full_name', 'mobile', 'role', 'branch_slug', 'work_background', 'certifications', 'created_at'].join(','),
        ...rows.map((r) => [r.id, r.full_name, r.mobile, r.role, r.branch_slug, r.work_background, r.certifications || '', r.created_at].map(csvCell).join(',')),
      ];
      logAudit({
        userId: session?.id ?? 0,
        actorName: session?.staffName || 'پرسنل پذیرش',
        category: 'export',
        action: 'data_export',
        entityType: 'careers',
        details: `خروجی اکسل استخدام (${rows.length} رکورد)`,
      });
      return {
        status: 200,
        body: { success: true, filename: `proshot-careers-${todayIso}.csv`, csv: '\uFEFF' + lines.join('\r\n'), count: rows.length },
      };
    }

    if (exportType === 'audit_logs') {
      if (effectiveStaffRole !== 'super_admin') {
        return { status: 403, body: { success: false, message: 'خروجی گزارش فعالیت‌ها فقط برای مدیر کل مجاز است.' } };
      }
      const rows = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 2000').all() as any[];
      const lines = [
        ['id', 'created_at', 'actor_name', 'user_id', 'category', 'action', 'entity_type', 'entity_id', 'details'].join(','),
        ...rows.map((r) => [
          r.id, r.created_at, r.actor_name || '', r.user_id ?? '', r.category || '', r.action,
          r.entity_type || '', r.entity_id ?? '', r.details || '',
        ].map(csvCell).join(',')),
      ];
      return {
        status: 200,
        body: { success: true, filename: `proshot-audit-logs-${todayIso}.csv`, csv: '\uFEFF' + lines.join('\r\n'), count: rows.length },
      };
    }

    return { status: 400, body: { success: false, message: 'نوع خروجی انتخاب‌شده معتبر نیست.' } };
  }

  if (endpoint === '/staff/cleanup-test-data' && method === 'POST') {
    if (body?.confirm !== 'DELETE_TEST_ARTIFACTS') {
      return { status: 400, body: { success: false, message: 'تأییدیه حذف داده‌های تست الزامی است.' } };
    }
    const deletedCareers = Number(db.prepare(`DELETE FROM career_applications WHERE full_name LIKE '%تست%'`).run().changes);
    const demoMember = db.prepare(`SELECT id FROM members WHERE id = 101 AND mobile_normalized = '+989121111111'`).get() as { id: number } | undefined;
    let deletedDemoMember = 0;
    let deletedMemberships = 0;
    let deletedAttendance = 0;
    let deletedPlans = 0;
    let deletedFeedback = 0;
    if (demoMember) {
      deletedMemberships = Number(db.prepare('DELETE FROM memberships WHERE member_id = ?').run(demoMember.id).changes);
      deletedAttendance = Number(db.prepare('DELETE FROM attendance WHERE member_id = ?').run(demoMember.id).changes);
      deletedPlans = Number(db.prepare('DELETE FROM member_plans WHERE member_id = ?').run(demoMember.id).changes);
      deletedFeedback = Number(db.prepare('DELETE FROM feedback WHERE member_id = ?').run(demoMember.id).changes);
      db.prepare('DELETE FROM qr_nonces WHERE member_id = ?').run(demoMember.id);
      db.prepare(`DELETE FROM otp_codes WHERE mobile_normalized = '+989121111111'`).run();
      deletedDemoMember = Number(db.prepare('DELETE FROM members WHERE id = ?').run(demoMember.id).changes);
    }
    return {
      status: 200,
      body: {
        success: true,
        deleted: {
          test_careers: deletedCareers,
          demo_member: deletedDemoMember,
          memberships: deletedMemberships,
          attendance: deletedAttendance,
          plans: deletedPlans,
          feedback: deletedFeedback,
        },
      },
    };
  }

  // ── 10. Online Membership Registration & Card-to-Card Receipt Flow ──
  if (endpoint === '/me/plans-catalog' && method === 'GET') {
    return {
      status: 200,
      body: {
        success: true,
        plans: MEMBERSHIP_PLANS,
        payment_accounts: BRANCH_PAYMENT_ACCOUNTS,
      },
    };
  }

  if (endpoint === '/me/registrations' && method === 'GET') {
    const rows = db.prepare(`
      SELECT r.*, b.name as branch_name
      FROM membership_registrations r
      LEFT JOIN branches b ON b.id = r.branch_id
      WHERE r.member_id = ?
      ORDER BY r.id DESC
      LIMIT 50
    `).all(currentMemberId) as any[];
    return {
      status: 200,
      body: { success: true, registrations: rows.map(formatRegistration) },
    };
  }

  if (endpoint === '/me/registrations' && method === 'POST') {
    const branchSlug = String(body?.branch_slug || '').trim();
    const planId = String(body?.plan_id || '').trim();
    const branch = db.prepare('SELECT id, name, slug FROM branches WHERE slug = ? AND is_active = 1').get(branchSlug) as any;
    if (!branch) {
      return { status: 400, body: { success: false, message: 'شعبه انتخاب‌شده معتبر نیست.' } };
    }
    const plan = getPlanById(planId);
    if (!plan || plan.branchSlug !== branchSlug) {
      return { status: 400, body: { success: false, message: 'طرح اشتراک انتخاب‌شده برای این شعبه معتبر نیست.' } };
    }

    const pendingRow = db.prepare(`
      SELECT COUNT(*) as cnt FROM membership_registrations
      WHERE member_id = ? AND status = 'pending'
    `).get(currentMemberId) as { cnt: number };
    if (pendingRow.cnt >= 3) {
      return {
        status: 429,
        body: {
          success: false,
          message: 'شما حداکثر ۳ درخواست در انتظار بررسی دارید. لطفاً تا بررسی پذیرش شکیبا باشید.',
        },
      };
    }

    const receiptImage = String(body?.receipt_image || '');
    const savedReceipt = saveReceiptDataUrl(receiptImage);
    if (!savedReceipt) {
      return {
        status: 400,
        body: {
          success: false,
          message: 'تصویر رسید معتبر نیست. لطفاً فایل JPG، PNG یا WebP با حجم کمتر از ۲.۵ مگابایت ارسال کنید.',
        },
      };
    }

    let amountToman: number | null = plan.priceToman;
    if (amountToman === null && body?.amount_toman !== undefined && body?.amount_toman !== null && body?.amount_toman !== '') {
      const cleaned = Number(toLatinDigits(String(body.amount_toman)).replace(/[^\d]/g, ''));
      if (Number.isFinite(cleaned) && cleaned > 0 && cleaned <= 1_000_000_000) {
        amountToman = Math.round(cleaned);
      }
    }
    const referenceCode = toLatinDigits(String(body?.reference_code || '')).trim().slice(0, 40) || null;
    const notes = String(body?.notes || '').trim().slice(0, 300) || null;

    const info = db.prepare(`
      INSERT INTO membership_registrations (
        member_id, branch_id, branch_slug, plan_id, plan_title, duration_days,
        amount_toman, reference_code, receipt_filename, receipt_mime, notes, status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
    `).run(
      currentMemberId,
      branch.id,
      branch.slug,
      plan.id,
      plan.title,
      plan.durationDays,
      amountToman,
      referenceCode,
      savedReceipt.filename,
      savedReceipt.mime,
      notes
    );

    const created = db.prepare(`
      SELECT r.*, b.name as branch_name
      FROM membership_registrations r
      LEFT JOIN branches b ON b.id = r.branch_id
      WHERE r.id = ?
    `).get(Number(info.lastInsertRowid)) as any;

    const regMember = db.prepare('SELECT mobile_normalized FROM members WHERE id = ?').get(currentMemberId) as { mobile_normalized: string } | undefined;
    if (regMember?.mobile_normalized) {
      markLeadsConvertedByMobile(regMember.mobile_normalized, currentMemberId);
    }

    logAudit({
      userId: currentMemberId,
      actorName: `عضو #${currentMemberId}`,
      category: 'input',
      action: 'registration_submit',
      entityType: 'membership_registration',
      entityId: Number(info.lastInsertRowid),
      branchId: branch.id,
      details: `${plan.title} (${branch.slug})`,
    });

    return {
      status: 200,
      body: {
        success: true,
        registration: formatRegistration(created),
        message: 'رسید شما با موفقیت ثبت شد. پس از تأیید پذیرش شعبه، اشتراک شما فعال خواهد شد.',
      },
    };
  }

  const meReceiptMatch = endpoint.match(/^\/me\/registrations\/(\d+)\/receipt$/);
  if (meReceiptMatch && method === 'GET') {
    const regId = Number(meReceiptMatch[1]);
    const row = db.prepare(`
      SELECT id, member_id, receipt_filename, receipt_mime
      FROM membership_registrations
      WHERE id = ? AND member_id = ?
    `).get(regId, currentMemberId) as any;
    if (!row) {
      return { status: 404, body: { success: false, message: 'رسید مورد نظر یافت نشد.' } };
    }
    const dataUrl = readReceiptAsDataUrl(row.receipt_filename, row.receipt_mime);
    if (!dataUrl) {
      return { status: 404, body: { success: false, message: 'فایل تصویر رسید در دسترس نیست.' } };
    }
    logAudit({
      userId: session?.id ?? 0,
      actorName: session?.staffName || 'پرسنل پذیرش',
      category: 'export',
      action: 'receipt_view',
      entityType: 'membership_registration',
      entityId: regId,
      details: `مشاهده تصویر رسید ثبت‌نام #${regId}`,
    });
    return { status: 200, body: { success: true, mime_type: row.receipt_mime, data_url: dataUrl } };
  }

  if (endpoint === '/staff/registrations' && method === 'GET') {
    const statusFilter = String(searchParams.get('status') || 'all').trim();
    const branchIdFilter = scopedBranchId ?? Number(searchParams.get('branch_id') || 0);
    const clauses: string[] = [];
    const params: any[] = [];

    if (['pending', 'approved', 'rejected'].includes(statusFilter)) {
      clauses.push('r.status = ?');
      params.push(statusFilter);
    }
    if (Number.isInteger(branchIdFilter) && branchIdFilter > 0) {
      clauses.push('r.branch_id = ?');
      params.push(branchIdFilter);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db.prepare(`
      SELECT r.*, b.name as branch_name, m.first_name, m.last_name, m.mobile, m.date_of_birth
      FROM membership_registrations r
      LEFT JOIN branches b ON b.id = r.branch_id
      LEFT JOIN members m ON m.id = r.member_id
      ${whereSql}
      ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.id DESC
      LIMIT 100
    `).all(...params) as any[];

    const pendingCountRow = db.prepare(`
      SELECT COUNT(*) as cnt FROM membership_registrations WHERE status = 'pending'
    `).get() as { cnt: number };

    return {
      status: 200,
      body: {
        success: true,
        registrations: rows.map(formatRegistration),
        pending_count: pendingCountRow.cnt,
      },
    };
  }

  const staffReceiptMatch = endpoint.match(/^\/staff\/registrations\/(\d+)\/receipt$/);
  if (staffReceiptMatch && method === 'GET') {
    const regId = Number(staffReceiptMatch[1]);
    const row = db.prepare(`
      SELECT id, branch_id, receipt_filename, receipt_mime FROM membership_registrations WHERE id = ?
    `).get(regId) as any;
    if (!row) {
      return { status: 404, body: { success: false, message: 'رسید مورد نظر یافت نشد.' } };
    }
    if (scopedBranchId && row.branch_id !== scopedBranchId) {
      logAudit({
        userId: session?.id ?? 0,
        actorName: session?.staffName || 'پرسنل پذیرش',
        category: 'admin',
        action: 'access_denied',
        entityType: 'membership_registration',
        entityId: regId,
        branchId: scopedBranchId,
        details: 'تلاش برای مشاهده رسید ثبت‌نام شعبه دیگر',
      });
      return { status: 403, body: { success: false, message: 'شما مجاز به مشاهده رسید شعبه دیگر نیستید.' } };
    }
    const dataUrl = readReceiptAsDataUrl(row.receipt_filename, row.receipt_mime);
    if (!dataUrl) {
      return { status: 404, body: { success: false, message: 'فایل تصویر رسید در دسترس نیست.' } };
    }
    logAudit({
      userId: session?.id ?? 0,
      actorName: session?.staffName || 'پرسنل پذیرش',
      category: 'export',
      action: 'receipt_view',
      entityType: 'membership_registration',
      entityId: regId,
      details: `مشاهده تصویر رسید ثبت‌نام #${regId}`,
    });
    return { status: 200, body: { success: true, mime_type: row.receipt_mime, data_url: dataUrl } };
  }

  const staffReviewMatch = endpoint.match(/^\/staff\/registrations\/(\d+)\/review$/);
  if (staffReviewMatch && method === 'POST') {
    const regId = Number(staffReviewMatch[1]);
    const action = String(body?.action || '').trim();
    const staffNote = String(body?.staff_note || '').trim().slice(0, 300) || null;

    if (action !== 'approve' && action !== 'reject') {
      return { status: 400, body: { success: false, message: 'عملیات بررسی معتبر نیست.' } };
    }

    const reg = db.prepare(`
      SELECT r.*, b.name as branch_name
      FROM membership_registrations r
      LEFT JOIN branches b ON b.id = r.branch_id
      WHERE r.id = ?
    `).get(regId) as any;

    if (!reg) {
      return { status: 404, body: { success: false, message: 'درخواست ثبت‌نام یافت نشد.' } };
    }
    if (scopedBranchId && reg.branch_id !== scopedBranchId) {
      logAudit({
        userId: session?.id ?? 0,
        actorName: session?.staffName || 'پرسنل پذیرش',
        category: 'admin',
        action: 'access_denied',
        entityType: 'membership_registration',
        entityId: regId,
        branchId: scopedBranchId,
        details: 'تلاش برای بررسی ثبت‌نام شعبه دیگر',
      });
      return { status: 403, body: { success: false, message: 'شما مجاز به بررسی ثبت‌نام شعبه دیگر نیستید.' } };
    }
    if (reg.status !== 'pending') {
      return { status: 409, body: { success: false, message: 'این درخواست قبلاً بررسی شده است.' } };
    }

    if (action === 'reject') {
      db.prepare(`
        UPDATE membership_registrations
        SET status = 'rejected', staff_note = ?, reviewed_by = 1, reviewed_at = datetime('now'), updated_at = datetime('now')
        WHERE id = ?
      `).run(staffNote, regId);
      logAudit({
        userId: session?.id ?? 0,
        actorName: session?.staffName || 'پرسنل پذیرش',
        category: 'input',
        action: 'registration_reject',
        entityType: 'membership_registration',
        entityId: regId,
        branchId: reg.branch_id,
        details: staffNote || 'بدون توضیح',
      });
      const updated = db.prepare(`
        SELECT r.*, b.name as branch_name, m.first_name, m.last_name, m.mobile, m.date_of_birth
        FROM membership_registrations r
        LEFT JOIN branches b ON b.id = r.branch_id
        LEFT JOIN members m ON m.id = r.member_id
        WHERE r.id = ?
      `).get(regId) as any;
      return {
        status: 200,
        body: {
          success: true,
          registration: formatRegistration(updated),
          message: 'درخواست رد شد و یادداشت پذیرش برای عضو نمایش داده می‌شود.',
        },
      };
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    let newMembershipRow: any = null;

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE membership_registrations
        SET status = 'approved', staff_note = ?, reviewed_by = 1, reviewed_at = datetime('now'), updated_at = datetime('now')
        WHERE id = ?
      `).run(staffNote, regId);

      const currentMem = db.prepare(`
        SELECT * FROM memberships WHERE member_id = ? AND is_current = 1
      `).get(reg.member_id) as any;

      const startsAt =
        currentMem &&
        currentMem.branch_id === reg.branch_id &&
        currentMem.status === 'active' &&
        String(currentMem.expires_at) > todayIso
          ? String(currentMem.expires_at).slice(0, 10)
          : todayIso;
      const expiresAt = addDaysIso(startsAt, Number(reg.duration_days));

      db.prepare('UPDATE memberships SET is_current = 0, updated_at = datetime(\'now\') WHERE member_id = ? AND is_current = 1').run(reg.member_id);

      const planLabel = `${reg.plan_title} — ${reg.branch_name || reg.branch_slug}`;
      const memInfo = db.prepare(`
        INSERT INTO memberships (member_id, branch_id, external_id, plan_name, status, starts_at, expires_at, is_current)
        VALUES (?, ?, ?, ?, 'active', ?, ?, 1)
      `).run(reg.member_id, reg.branch_id, `REG-${reg.id}`, planLabel, startsAt, expiresAt);

      db.prepare(`
        UPDATE members SET home_branch_id = COALESCE(home_branch_id, ?), updated_at = datetime('now') WHERE id = ?
      `).run(reg.branch_id, reg.member_id);

      if (Number(reg.amount_toman) > 0) {
        db.prepare(`
          INSERT INTO payments (member_id, branch_id, membership_id, registration_id, amount_toman, method, staff_id, staff_name, note)
          VALUES (?, ?, ?, ?, ?, 'card_to_card', ?, ?, ?)
        `).run(
          reg.member_id,
          reg.branch_id,
          Number(memInfo.lastInsertRowid),
          reg.id,
          Math.round(Number(reg.amount_toman)),
          session?.id ?? 0,
          session?.staffName || 'پرسنل پذیرش',
          `تأیید خودکار ثبت‌نام آنلاین #${reg.id}`
        );
      }

      newMembershipRow = db.prepare('SELECT * FROM memberships WHERE id = ?').get(Number(memInfo.lastInsertRowid));
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const memberRow = db.prepare('SELECT * FROM members WHERE id = ?').get(reg.member_id) as any;
    if (memberRow?.mobile_normalized) {
      markLeadsConvertedByMobile(memberRow.mobile_normalized, reg.member_id);
    }
    const formattedMem = formatMembership(newMembershipRow);
    let smsSent = false;
    if (memberRow && formattedMem) {
      try {
        const memberName = `${String(memberRow.first_name || '').trim()} ${String(memberRow.last_name || '').trim()}`.trim() || 'ورزشکار';
        const smsRes = await sendWelcomeSms(memberRow.mobile_normalized, {
          name: memberName,
          branch: reg.branch_name || 'پروشات',
          date: formattedMem.expires_at_jalali,
        }, memberRow.id);
        smsSent = smsRes.sent;
      } catch {
        // Non-blocking SMS dispatch
      }
    }

    const updated = db.prepare(`
      SELECT r.*, b.name as branch_name, m.first_name, m.last_name, m.mobile, m.date_of_birth
      FROM membership_registrations r
      LEFT JOIN branches b ON b.id = r.branch_id
      LEFT JOIN members m ON m.id = r.member_id
      WHERE r.id = ?
    `).get(regId) as any;

    logAudit({
      userId: session?.id ?? 0,
      actorName: session?.staffName || 'پرسنل پذیرش',
      category: 'input',
      action: 'registration_approve',
      entityType: 'membership_registration',
      entityId: regId,
      branchId: reg.branch_id,
      details: `تأیید ثبت‌نام ${reg.plan_title} برای عضو #${reg.member_id}`,
    });

    return {
      status: 200,
      body: {
        success: true,
        registration: formatRegistration(updated),
        membership: formattedMem,
        sms_sent: smsSent,
        message: 'درخواست تأیید و اشتراک عضو با موفقیت فعال شد.',
      },
    };
  }

  // ── 9. Staff Bulk Member Import (PanelPayamak / CRM sync) ──
  if (endpoint === '/staff/members/import' && method === 'POST') {
    const items = Array.isArray(body?.members) ? body.members : null;
    if (!items || items.length === 0) {
      return { status: 400, body: { success: false, message: 'فهرست اعضا برای ورود خالی است.' } };
    }
    if (items.length > 1000) {
      return { status: 400, body: { success: false, message: 'حداکثر ۱۰۰۰ رکورد در هر مرحله مجاز است.' } };
    }

    const branchRows = db.prepare('SELECT id, slug FROM branches').all() as Array<{ id: number; slug: string }>;
    const branchIdBySlug = new Map(branchRows.map((b) => [b.slug, b.id]));

    const selectByMobile = db.prepare('SELECT * FROM members WHERE mobile_normalized = ?');
    const insertMember = db.prepare(`
      INSERT INTO members (external_id, first_name, last_name, mobile, mobile_normalized, gender, date_of_birth, home_branch_id, is_verified)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
    `);
    const updateMember = db.prepare(`
      UPDATE members
      SET first_name = ?, last_name = ?, date_of_birth = ?, gender = ?, home_branch_id = ?, updated_at = datetime('now')
      WHERE id = ?
    `);

    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    db.exec('BEGIN');
    try {
      for (const item of items) {
        const rawMobile = toLatinDigits(String(item?.mobile || '')).replace(/[\s\-()+.]/g, '');
        const localMobile = rawMobile.startsWith('98') && rawMobile.length === 12
          ? '0' + rawMobile.slice(2)
          : rawMobile;
        if (!isValidIranianMobile(localMobile)) {
          skipped++;
          continue;
        }
        const normalized = normalizePhone(localMobile);
        const firstName = String(item?.first_name || '').trim();
        const lastName = String(item?.last_name || '').trim();
        const dob = sanitizeJalaliDob(item?.date_of_birth);
        const gender = item?.gender === 'male' || item?.gender === 'female' ? item.gender : null;
        const homeBranchId = item?.branch_slug ? (branchIdBySlug.get(String(item.branch_slug)) ?? null) : null;

        const existing = selectByMobile.get(normalized) as any;
        if (!existing) {
          const extId = `PS-${localMobile.replace(/^0/, '')}`;
          insertMember.run(extId, firstName, lastName, localMobile, normalized, gender, dob, homeBranchId);
          inserted++;
        } else {
          // Only backfill empty/placeholder fields — never overwrite populated profile data or welcome_sent_at
          const existingFirst = String(existing.first_name || '').trim();
          const existingLast = String(existing.last_name || '').trim();
          const isPlaceholder = existingFirst === 'کاربر' && existingLast === 'پروشات';
          const nextFirst = (!existingFirst || isPlaceholder) && firstName ? firstName : existingFirst;
          const nextLast = (!existingLast || isPlaceholder) && lastName ? lastName : existingLast;
          const nextDob = !existing.date_of_birth && dob ? dob : existing.date_of_birth;
          const nextGender = !existing.gender && gender ? gender : existing.gender;
          const nextBranchId = !existing.home_branch_id && homeBranchId ? homeBranchId : existing.home_branch_id;

          if (
            nextFirst !== existingFirst ||
            nextLast !== existingLast ||
            nextDob !== existing.date_of_birth ||
            nextGender !== existing.gender ||
            nextBranchId !== existing.home_branch_id
          ) {
            updateMember.run(nextFirst, nextLast, nextDob, nextGender, nextBranchId, existing.id);
            updated++;
          } else {
            skipped++;
          }
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const totalRow = db.prepare('SELECT COUNT(*) as cnt FROM members').get() as { cnt: number };
    logAudit({
      userId: session?.id ?? 0,
      actorName: session?.staffName || 'پرسنل پذیرش',
      category: 'input',
      action: 'members_bulk_import',
      entityType: 'member',
      details: `جدید: ${inserted}، بروزرسانی: ${updated}، رد شده: ${skipped}`,
    });
    return {
      status: 200,
      body: {
        success: true,
        inserted,
        updated,
        skipped,
        total_members: totalRow.cnt,
      },
    };
  }

  // ── CRM Phase 1: Member 360° Profile, Notes, Follow-Ups & Retention Call Lists ──
  const memberProfileMatch = endpoint.match(/^\/staff\/members\/(\d+)\/profile$/);
  if (memberProfileMatch && method === 'GET') {
    const memberId = Number(memberProfileMatch[1]);
    const memberRow = db.prepare('SELECT * FROM members WHERE id = ?').get(memberId) as any;
    if (!memberRow) {
      return { status: 404, body: { success: false, message: 'عضو مورد نظر یافت نشد.' } };
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const thirtyDaysAgoIso = addDaysIso(todayIso, -30);

    const memberships = (db.prepare(`
      SELECT ms.*, b.name as branch_name, b.slug as branch_slug
      FROM memberships ms
      LEFT JOIN branches b ON b.id = ms.branch_id
      WHERE ms.member_id = ?
      ORDER BY ms.is_current DESC, ms.expires_at DESC
      LIMIT 15
    `).all(memberId) as any[]).map((ms) => ({
      id: ms.id,
      branch_id: ms.branch_id,
      branch_name: ms.branch_name || '',
      plan_name: ms.plan_name || '',
      status: ms.status,
      is_current: Boolean(ms.is_current),
      starts_at: ms.starts_at,
      expires_at: ms.expires_at,
      freeze_starts_at: ms.freeze_starts_at || null,
      freeze_ends_at: ms.freeze_ends_at || null,
      freeze_reason: ms.freeze_reason || null,
      starts_at_jalali: toPersianDigits(toJalali(ms.starts_at)),
      expires_at_jalali: toPersianDigits(toJalali(ms.expires_at)),
    }));

    const checkins = (db.prepare(`
      SELECT a.id, a.checked_in_at, a.check_date, a.method, a.result, b.name as branch_name
      FROM attendance a
      LEFT JOIN branches b ON b.id = a.branch_id
      WHERE a.member_id = ?
      ORDER BY a.checked_in_at DESC
      LIMIT 30
    `).all(memberId) as any[]).map((a) => ({
      id: a.id,
      check_date: a.check_date,
      date_jalali: toPersianDigits(toJalali(a.check_date)),
      time: String(a.checked_in_at || '').slice(11, 16),
      method: a.method,
      result: a.result,
      branch_name: a.branch_name || '',
    }));

    const visits30dRow = db.prepare(`
      SELECT COUNT(*) as cnt FROM attendance WHERE member_id = ? AND check_date >= ? AND result = 'approved'
    `).get(memberId, thirtyDaysAgoIso) as { cnt: number };

    const lastVisitDate = checkins[0]?.check_date || null;
    const daysSinceLastVisit = lastVisitDate
      ? Math.max(0, Math.floor((new Date(todayIso).getTime() - new Date(lastVisitDate).getTime()) / (1000 * 60 * 60 * 24)))
      : null;

    const registrations = (db.prepare(`
      SELECT r.*, b.name as branch_name
      FROM membership_registrations r
      LEFT JOIN branches b ON b.id = r.branch_id
      WHERE r.member_id = ?
      ORDER BY r.id DESC
      LIMIT 10
    `).all(memberId) as any[]).map((r) => formatRegistration(r));

    const plans = (db.prepare(`
      SELECT id, plan_type, title, valid_month, created_at
      FROM member_plans
      WHERE member_id = ?
      ORDER BY id DESC
      LIMIT 10
    `).all(memberId) as any[]).map((p) => ({
      ...p,
      created_at_jalali: toPersianDigits(toJalali(String(p.created_at || '').slice(0, 10))),
    }));

    const notes = (db.prepare(`
      SELECT id, member_id, staff_id, staff_name, body, created_at
      FROM member_notes
      WHERE member_id = ?
      ORDER BY id DESC
      LIMIT 30
    `).all(memberId) as any[]).map((n) => ({
      ...n,
      created_at_jalali: toPersianDigits(toJalali(String(n.created_at || '').slice(0, 10))),
    }));

    const followUps = (db.prepare(`
      SELECT id, member_id, reason, outcome, next_follow_up_at, staff_id, staff_name, created_at
      FROM follow_ups
      WHERE member_id = ?
      ORDER BY id DESC
      LIMIT 30
    `).all(memberId) as any[]).map((f) => ({
      ...f,
      created_at_jalali: toPersianDigits(toJalali(String(f.created_at || '').slice(0, 10))),
      next_follow_up_jalali: f.next_follow_up_at ? toPersianDigits(toJalali(f.next_follow_up_at)) : null,
    }));

    const payments = (db.prepare(`
      SELECT p.*, b.name as branch_name
      FROM payments p
      LEFT JOIN branches b ON b.id = p.branch_id
      WHERE p.member_id = ?
      ORDER BY p.id DESC
      LIMIT 15
    `).all(memberId) as any[]).map((p) => ({
      ...p,
      branch_name: p.branch_name || `شعبه #${p.branch_id}`,
      created_at_jalali: toPersianDigits(toJalali(String(p.created_at || '').slice(0, 10))),
    }));

    const smsLogs = (db.prepare(`
      SELECT id, pattern_code, kind, sent, error, campaign_id, created_at
      FROM sms_logs
      WHERE member_id = ? OR mobile = ?
      ORDER BY id DESC
      LIMIT 15
    `).all(memberId, memberRow.mobile_normalized) as any[]).map((s) => ({
      ...s,
      sent: Boolean(s.sent),
      created_at_jalali: toPersianDigits(toJalali(String(s.created_at || '').slice(0, 10))),
    }));

    logAudit({
      userId: session?.id ?? 0,
      actorName: session?.staffName || 'پرسنل پذیرش',
      category: 'export',
      action: 'member_profile_view',
      entityType: 'member',
      entityId: memberId,
      details: `مشاهده پرونده عضو #${memberId}`,
    });

    return {
      status: 200,
      body: {
        success: true,
        member: formatMember(memberRow),
        stats: {
          days_since_last_visit: daysSinceLastVisit,
          visits_30d: visits30dRow.cnt,
          last_visit_jalali: lastVisitDate ? toPersianDigits(toJalali(lastVisitDate)) : null,
        },
        memberships,
        checkins,
        registrations,
        plans,
        notes,
        follow_ups: followUps,
        payments,
        sms_logs: smsLogs,
      },
    };
  }

  const memberNotesMatch = endpoint.match(/^\/staff\/members\/(\d+)\/notes$/);
  if (memberNotesMatch && method === 'POST') {
    const memberId = Number(memberNotesMatch[1]);
    const memberExists = db.prepare('SELECT id FROM members WHERE id = ?').get(memberId);
    if (!memberExists) {
      return { status: 404, body: { success: false, message: 'عضو مورد نظر یافت نشد.' } };
    }
    const noteBody = String(body?.body || '').trim();
    if (!noteBody || noteBody.length > 1000) {
      return { status: 400, body: { success: false, message: 'متن یادداشت باید بین ۱ تا ۱۰۰۰ کاراکتر باشد.' } };
    }
    const staffId = session?.id ?? 0;
    const staffName = session?.staffName || 'پرسنل پذیرش';
    const info = db.prepare(`
      INSERT INTO member_notes (member_id, staff_id, staff_name, body)
      VALUES (?, ?, ?, ?)
    `).run(memberId, staffId, staffName, noteBody);
    logAudit({
      userId: staffId,
      actorName: staffName,
      category: 'input',
      action: 'note_create',
      entityType: 'member',
      entityId: memberId,
      details: noteBody.slice(0, 140),
    });
    const created = db.prepare('SELECT * FROM member_notes WHERE id = ?').get(Number(info.lastInsertRowid)) as any;
    return {
      status: 201,
      body: {
        success: true,
        note: {
          ...created,
          created_at_jalali: toPersianDigits(toJalali(String(created.created_at || '').slice(0, 10))),
        },
        message: 'یادداشت ثبت شد.',
      },
    };
  }

  const memberFollowUpsMatch = endpoint.match(/^\/staff\/members\/(\d+)\/follow-ups$/);
  if (memberFollowUpsMatch && method === 'POST') {
    const memberId = Number(memberFollowUpsMatch[1]);
    const memberExists = db.prepare('SELECT id FROM members WHERE id = ?').get(memberId);
    if (!memberExists) {
      return { status: 404, body: { success: false, message: 'عضو مورد نظر یافت نشد.' } };
    }
    const allowedReasons = new Set(['expiring', 'inactive', 'winback', 'manual']);
    const allowedOutcomes = new Set(['called', 'will_renew', 'no_answer', 'not_interested', 'renewed']);
    const reason = allowedReasons.has(String(body?.reason || '')) ? String(body.reason) : 'manual';
    const outcome = String(body?.outcome || '').trim();
    if (!allowedOutcomes.has(outcome)) {
      return { status: 400, body: { success: false, message: 'نتیجه تماس انتخاب‌شده معتبر نیست.' } };
    }
    let nextDate: string | null = null;
    if (body?.next_follow_up_at) {
      const rawNext = toLatinDigits(String(body.next_follow_up_at)).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rawNext)) {
        return { status: 400, body: { success: false, message: 'فرمت تاریخ پیگیری بعدی نامعتبر است (YYYY-MM-DD).' } };
      }
      nextDate = rawNext;
    } else if (body?.snooze_days) {
      const days = Math.min(90, Math.max(1, Math.floor(Number(body.snooze_days) || 0)));
      if (days > 0) {
        nextDate = addDaysIso(new Date().toISOString().slice(0, 10), days);
      }
    }

    const staffId = session?.id ?? 0;
    const staffName = session?.staffName || 'پرسنل پذیرش';
    const info = db.prepare(`
      INSERT INTO follow_ups (member_id, reason, outcome, next_follow_up_at, staff_id, staff_name)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(memberId, reason, outcome, nextDate, staffId, staffName);
    logAudit({
      userId: staffId,
      actorName: staffName,
      category: 'input',
      action: 'followup_create',
      entityType: 'member',
      entityId: memberId,
      details: `علت: ${reason} · نتیجه: ${outcome}${nextDate ? ` · پیگیری: ${nextDate}` : ''}`,
    });
    const created = db.prepare('SELECT * FROM follow_ups WHERE id = ?').get(Number(info.lastInsertRowid)) as any;
    return {
      status: 201,
      body: {
        success: true,
        follow_up: {
          ...created,
          created_at_jalali: toPersianDigits(toJalali(String(created.created_at || '').slice(0, 10))),
          next_follow_up_jalali: created.next_follow_up_at ? toPersianDigits(toJalali(created.next_follow_up_at)) : null,
        },
        message: 'نتیجه پیگیری ثبت شد.',
      },
    };
  }

  if (endpoint === '/staff/retention' && method === 'GET') {
    const listParam = String(searchParams.get('list') || 'expiring');
    const activeList: 'expiring' | 'inactive' | 'winback' =
      listParam === 'inactive' || listParam === 'winback' ? listParam : 'expiring';
    const branchFilter = scopedBranchId ?? (Number(searchParams.get('branch_id') || 0) || null);

    const todayIso = new Date().toISOString().slice(0, 10);
    const in7DaysIso = addDaysIso(todayIso, 7);
    const minus14DaysIso = addDaysIso(todayIso, -14);
    const minus30DaysIso = addDaysIso(todayIso, -30);
    const branchClause = branchFilter ? ' AND ms.branch_id = ?' : '';
    const notSnoozedClause = `
      AND NOT EXISTS (
        SELECT 1 FROM follow_ups f
        WHERE f.member_id = m.id AND f.next_follow_up_at > ?
      )
    `;

    const queryExpiring = (countOnly: boolean) => {
      const select = countOnly
        ? 'SELECT COUNT(*) as cnt'
        : `SELECT ms.id as membership_id, ms.member_id, ms.branch_id, ms.plan_name, ms.expires_at,
                  b.name as branch_name, m.first_name, m.last_name, m.mobile,
                  (SELECT MAX(a.check_date) FROM attendance a WHERE a.member_id = m.id) as last_visit_date,
                  (SELECT f.outcome FROM follow_ups f WHERE f.member_id = m.id ORDER BY f.id DESC LIMIT 1) as last_outcome`;
      const sql = `${select}
        FROM memberships ms
        JOIN members m ON m.id = ms.member_id
        LEFT JOIN branches b ON b.id = ms.branch_id
        WHERE ms.is_current = 1 AND ms.status = 'active'
          AND ms.expires_at >= ? AND ms.expires_at <= ?
          ${branchClause}
          ${notSnoozedClause}
        ${countOnly ? '' : 'ORDER BY ms.expires_at ASC LIMIT 80'}`;
      const params = branchFilter ? [todayIso, in7DaysIso, branchFilter, todayIso] : [todayIso, in7DaysIso, todayIso];
      return countOnly ? (db.prepare(sql).get(...params) as { cnt: number }).cnt : (db.prepare(sql).all(...params) as any[]);
    };

    const queryInactive = (countOnly: boolean) => {
      const select = countOnly
        ? 'SELECT COUNT(*) as cnt'
        : `SELECT ms.id as membership_id, ms.member_id, ms.branch_id, ms.plan_name, ms.expires_at,
                  b.name as branch_name, m.first_name, m.last_name, m.mobile,
                  (SELECT MAX(a.check_date) FROM attendance a WHERE a.member_id = m.id) as last_visit_date,
                  (SELECT f.outcome FROM follow_ups f WHERE f.member_id = m.id ORDER BY f.id DESC LIMIT 1) as last_outcome`;
      const sql = `${select}
        FROM memberships ms
        JOIN members m ON m.id = ms.member_id
        LEFT JOIN branches b ON b.id = ms.branch_id
        WHERE ms.is_current = 1 AND ms.status = 'active' AND ms.expires_at >= ?
          AND COALESCE((SELECT MAX(a.check_date) FROM attendance a WHERE a.member_id = m.id), '1970-01-01') < ?
          ${branchClause}
          ${notSnoozedClause}
        ${countOnly ? '' : 'ORDER BY last_visit_date ASC, ms.expires_at ASC LIMIT 80'}`;
      const params = branchFilter ? [todayIso, minus14DaysIso, branchFilter, todayIso] : [todayIso, minus14DaysIso, todayIso];
      return countOnly ? (db.prepare(sql).get(...params) as { cnt: number }).cnt : (db.prepare(sql).all(...params) as any[]);
    };

    const queryWinback = (countOnly: boolean) => {
      const select = countOnly
        ? 'SELECT COUNT(*) as cnt'
        : `SELECT ms.id as membership_id, ms.member_id, ms.branch_id, ms.plan_name, ms.expires_at,
                  b.name as branch_name, m.first_name, m.last_name, m.mobile,
                  (SELECT MAX(a.check_date) FROM attendance a WHERE a.member_id = m.id) as last_visit_date,
                  (SELECT f.outcome FROM follow_ups f WHERE f.member_id = m.id ORDER BY f.id DESC LIMIT 1) as last_outcome`;
      const sql = `${select}
        FROM memberships ms
        JOIN members m ON m.id = ms.member_id
        LEFT JOIN branches b ON b.id = ms.branch_id
        WHERE ms.is_current = 1
          AND ms.expires_at < ? AND ms.expires_at >= ?
          AND NOT EXISTS (
            SELECT 1 FROM memberships ms2
            WHERE ms2.member_id = m.id AND ms2.expires_at >= ?
          )
          ${branchClause}
          ${notSnoozedClause}
        ${countOnly ? '' : 'ORDER BY ms.expires_at DESC LIMIT 80'}`;
      const params = branchFilter
        ? [todayIso, minus30DaysIso, todayIso, branchFilter, todayIso]
        : [todayIso, minus30DaysIso, todayIso, todayIso];
      return countOnly ? (db.prepare(sql).get(...params) as { cnt: number }).cnt : (db.prepare(sql).all(...params) as any[]);
    };

    const counts = {
      expiring: queryExpiring(true) as number,
      inactive: queryInactive(true) as number,
      winback: queryWinback(true) as number,
    };

    const rawItems = (
      activeList === 'expiring'
        ? queryExpiring(false)
        : activeList === 'inactive'
          ? queryInactive(false)
          : queryWinback(false)
    ) as any[];

    const todayMs = new Date(todayIso).getTime();
    const items = rawItems.map((r) => {
      const expDays = Math.ceil((new Date(r.expires_at).getTime() - todayMs) / (1000 * 60 * 60 * 24));
      const daysSinceVisit = r.last_visit_date
        ? Math.max(0, Math.floor((todayMs - new Date(r.last_visit_date).getTime()) / (1000 * 60 * 60 * 24)))
        : null;
      return {
        member_id: r.member_id,
        membership_id: r.membership_id,
        full_name: `${String(r.first_name || '').trim()} ${String(r.last_name || '').trim()}`.trim() || `عضو #${r.member_id}`,
        mobile: r.mobile || '',
        branch_id: r.branch_id,
        branch_name: r.branch_name || '',
        plan_name: r.plan_name || '',
        expires_at: r.expires_at,
        expires_at_jalali: toPersianDigits(toJalali(r.expires_at)),
        days_until_expiry: expDays,
        days_since_last_visit: daysSinceVisit,
        last_visit_jalali: r.last_visit_date ? toPersianDigits(toJalali(r.last_visit_date)) : null,
        last_outcome: r.last_outcome || null,
      };
    });

    return {
      status: 200,
      body: {
        success: true,
        list: activeList,
        counts,
        items,
      },
    };
  }

  // ── Staff Accounts & SQLite Backups ──
  if (endpoint === '/staff/accounts' && method === 'GET') {
    if (effectiveStaffRole !== 'super_admin') {
      return { status: 403, body: { success: false, message: 'مدیریت کدهای ورود فقط برای مدیر کل فعال است.' } };
    }
    const rows = (db.prepare(`
      SELECT u.id, u.username, u.display_name, u.branch_slug, b.name as branch_name, u.role, u.is_active, u.last_login_at, u.created_at
      FROM staff_users u
      LEFT JOIN branches b ON b.slug = u.branch_slug
      ORDER BY u.id ASC
    `).all() as any[]).map((r) => {
      const normalizedRole = normalizeStaffRole(r.role);
      return {
        ...r,
        role: normalizedRole,
        role_label: STAFF_ROLE_LABELS[normalizedRole],
        last_login_jalali: r.last_login_at ? toPersianDigits(toJalali(String(r.last_login_at).slice(0, 10))) : null,
      };
    });
    return { status: 200, body: { success: true, data: rows } };
  }

  if (endpoint === '/staff/accounts' && method === 'POST') {
    if (effectiveStaffRole !== 'super_admin') {
      return { status: 403, body: { success: false, message: 'ایجاد کاربر جدید فقط برای مدیر کل مجاز است.' } };
    }
    const displayName = String(body?.display_name || '').trim();
    const rawPin = toLatinDigits(String(body?.pin || '')).trim();
    const requestedRole = body?.role ? normalizeStaffRole(String(body.role)) : 'receptionist';
    const rawBranchSlug = String(body?.branch_slug || '').trim() || null;
    if (displayName.length < 2 || !/^\d{4,12}$/.test(rawPin)) {
      return { status: 400, body: { success: false, message: 'نام همکار (حداقل ۲ کاراکتر) و کد عددی ۴ تا ۱۲ رقمی الزامی است.' } };
    }
    let branchSlug: string | null = null;
    let branchId: number | null = null;
    if (rawBranchSlug && requestedRole !== 'super_admin') {
      const bRow = db.prepare('SELECT id, slug FROM branches WHERE slug = ?').get(rawBranchSlug) as { id: number; slug: string } | undefined;
      if (!bRow) {
        return { status: 400, body: { success: false, message: 'شعبه انتخاب‌شده معتبر نیست.' } };
      }
      branchSlug = bRow.slug;
      branchId = bRow.id;
    }
    if (safeEqual(rawPin, STAFF_PIN)) {
      return { status: 400, body: { success: false, message: 'این کد با رمز مدیر کل یکسان است. کد دیگری انتخاب کنید.' } };
    }
    const allStaff = db.prepare('SELECT id, pin_hash FROM staff_users').all() as Array<{ id: number; pin_hash: string }>;
    if (allStaff.some((u) => verifyStaffPin(rawPin, u.pin_hash))) {
      return { status: 409, body: { success: false, message: 'این کد قبلاً برای همکار دیگری ثبت شده است.' } };
    }
    const uname = `${requestedRole}_${Date.now().toString(36)}`;
    const info = db.prepare(`
      INSERT INTO staff_users (username, display_name, pin_hash, branch_slug, role, is_active, session_version)
      VALUES (?, ?, ?, ?, ?, 1, 1)
    `).run(uname, displayName, hashStaffPin(rawPin), branchSlug, requestedRole);
    const createdId = Number(info.lastInsertRowid);
    logAudit({
      userId: session?.id ?? 0,
      actorName: session?.staffName || 'مدیر کل',
      category: 'admin',
      action: 'staff_account_create',
      entityType: 'staff_user',
      entityId: createdId,
      branchId,
      details: `${displayName} · نقش: ${STAFF_ROLE_LABELS[requestedRole]}${branchSlug ? ` · شعبه: ${branchSlug}` : ''}`,
    });
    const createdRow = db.prepare(`
      SELECT u.id, u.username, u.display_name, u.branch_slug, b.name as branch_name, u.role, u.is_active, u.last_login_at, u.created_at
      FROM staff_users u
      LEFT JOIN branches b ON b.slug = u.branch_slug
      WHERE u.id = ?
    `).get(createdId) as any;
    return {
      status: 201,
      body: {
        success: true,
        account: {
          ...createdRow,
          role_label: STAFF_ROLE_LABELS[requestedRole],
        },
        message: `کد ورود برای ${displayName} (${STAFF_ROLE_LABELS[requestedRole]}) با موفقیت ایجاد شد.`,
      },
    };
  }

  const toggleStaffMatch = endpoint.match(/^\/staff\/accounts\/(\d+)\/toggle$/);
  if (toggleStaffMatch && method === 'POST') {
    if (effectiveStaffRole !== 'super_admin') {
      return { status: 403, body: { success: false, message: 'تغییر وضعیت پرسنل فقط برای مدیر کل مجاز است.' } };
    }
    const staffId = Number(toggleStaffMatch[1]);
    const existing = db.prepare('SELECT id, display_name, is_active FROM staff_users WHERE id = ?').get(staffId) as
      | { id: number; display_name: string; is_active: number }
      | undefined;
    if (!existing) {
      return { status: 404, body: { success: false, message: 'حساب پرسنل مورد نظر یافت نشد.' } };
    }
    const nextActive = typeof body?.is_active === 'boolean' ? (body.is_active ? 1 : 0) : existing.is_active ? 0 : 1;
    // Bump session_version so any active session is terminated immediately on disable
    db.prepare('UPDATE staff_users SET is_active = ?, session_version = session_version + 1 WHERE id = ?').run(nextActive, staffId);
    logAudit({
      userId: session?.id ?? 0,
      actorName: session?.staffName || 'مدیر کل',
      category: 'admin',
      action: nextActive ? 'staff_account_enable' : 'staff_account_disable',
      entityType: 'staff_user',
      entityId: staffId,
      details: existing.display_name,
    });
    return {
      status: 200,
      body: {
        success: true,
        is_active: nextActive,
        message: nextActive
          ? `کد ورود ${existing.display_name} دوباره فعال شد.`
          : `کد ورود ${existing.display_name} فوراً غیرفعال و نشست فعال او بسته شد.`,
      },
    };
  }

  const pinStaffMatch = endpoint.match(/^\/staff\/accounts\/(\d+)\/pin$/);
  if (pinStaffMatch && method === 'POST') {
    if (effectiveStaffRole !== 'super_admin') {
      return { status: 403, body: { success: false, message: 'تغییر کد ورود پرسنل فقط برای مدیر کل مجاز است.' } };
    }
    const staffId = Number(pinStaffMatch[1]);
    const existing = db.prepare('SELECT id, display_name FROM staff_users WHERE id = ?').get(staffId) as
      | { id: number; display_name: string }
      | undefined;
    if (!existing) {
      return { status: 404, body: { success: false, message: 'حساب پرسنل مورد نظر یافت نشد.' } };
    }
    const newPin = toLatinDigits(String(body?.pin || '')).trim();
    if (!/^\d{4,12}$/.test(newPin)) {
      return { status: 400, body: { success: false, message: 'کد ورود جدید باید بین ۴ تا ۱۲ رقم عددی باشد.' } };
    }
    if (safeEqual(newPin, STAFF_PIN)) {
      return { status: 400, body: { success: false, message: 'این کد با رمز مدیر کل یکسان است. کد دیگری انتخاب کنید.' } };
    }
    const others = db.prepare('SELECT id, pin_hash FROM staff_users WHERE id != ?').all(staffId) as Array<{ id: number; pin_hash: string }>;
    if (others.some((u) => verifyStaffPin(newPin, u.pin_hash))) {
      return { status: 409, body: { success: false, message: 'این کد قبلاً برای همکار دیگری تنظیم شده است.' } };
    }
    db.prepare('UPDATE staff_users SET pin_hash = ?, session_version = session_version + 1 WHERE id = ?').run(
      hashStaffPin(newPin),
      staffId
    );
    logAudit({
      userId: session?.id ?? 0,
      actorName: session?.staffName || 'مدیر کل',
      category: 'admin',
      action: 'staff_pin_change',
      entityType: 'staff_user',
      entityId: staffId,
      details: existing.display_name,
    });
    return {
      status: 200,
      body: {
        success: true,
        message: `کد ورود جدید برای ${existing.display_name} ثبت شد و نشست‌های قبلی بسته شدند.`,
      },
    };
  }

  if (endpoint === '/staff/backups' && method === 'GET') {
    return {
      status: 200,
      body: {
        success: true,
        backups_dir: path.basename(BACKUPS_DIR),
        data: listDatabaseBackups(),
      },
    };
  }

  if (endpoint === '/staff/backups' && method === 'POST') {
    const created = createDatabaseBackup('manual');
    db.prepare(`INSERT INTO audit_logs (user_id, action, entity_type, details) VALUES (?, 'db_backup_manual', 'database', ?)`).run(
      session?.id ?? 0,
      created.filename
    );
    return {
      status: 201,
      body: {
        success: true,
        backup: created,
        message: 'نسخه پشتیبان دیتابیس با موفقیت ذخیره شد.',
      },
    };
  }

  if (endpoint === '/staff/audit-logs' && method === 'GET') {
    if (effectiveStaffRole !== 'super_admin') {
      return { status: 403, body: { success: false, message: 'گزارش کامل فعالیت‌ها فقط برای مدیر کل قابل مشاهده است.' } };
    }
    const categoryFilter = String(searchParams.get('category') || '').trim();
    const limit = Math.min(300, Math.max(10, Number(searchParams.get('limit') || 150) || 150));
    const whereSql = ['auth', 'export', 'input', 'admin'].includes(categoryFilter)
      ? 'WHERE category = ?'
      : '';
    const rows = (
      whereSql
        ? db.prepare(`SELECT * FROM audit_logs ${whereSql} ORDER BY id DESC LIMIT ?`).all(categoryFilter, limit)
        : db.prepare(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?`).all(limit)
    ) as any[];

    const formatted = rows.map((r) => {
      const cat: AuditCategory =
        r.category === 'auth' || r.category === 'export' || r.category === 'input' || r.category === 'admin'
          ? r.category
          : r.action.includes('login') || r.action.includes('logout')
            ? 'auth'
            : r.action.includes('export') || r.action.includes('download') || r.action.includes('view')
              ? 'export'
              : r.action.startsWith('staff_') || r.action.startsWith('db_')
                ? 'admin'
                : 'input';
      return {
        id: r.id,
        user_id: r.user_id,
        actor_name: r.actor_name || (r.user_id === 0 ? 'مدیر کل' : r.user_id ? `کاربر #${r.user_id}` : 'سیستم'),
        category: cat,
        action: r.action,
        action_label: AUDIT_ACTION_LABELS[r.action] || r.action,
        entity_type: r.entity_type,
        entity_id: r.entity_id,
        details: r.details,
        created_at: r.created_at,
        created_at_jalali: toPersianDigits(toJalali(String(r.created_at || '').slice(0, 10))),
        time: String(r.created_at || '').slice(11, 16),
      };
    });

    return { status: 200, body: { success: true, data: formatted } };
  }

  return { status: 404, body: { success: false, message: `Endpoint not found: ${method} ${endpoint}` } };
}
