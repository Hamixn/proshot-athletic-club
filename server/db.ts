import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = process.env.PROSHOT_DATA_DIR
  ? path.resolve(process.env.PROSHOT_DATA_DIR)
  : path.resolve(__dirname, '../data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const DB_PATH = path.join(DATA_DIR, 'proshot.sqlite');
export const RECEIPTS_DIR = path.join(DATA_DIR, 'receipts');
if (!fs.existsSync(RECEIPTS_DIR)) {
  fs.mkdirSync(RECEIPTS_DIR, { recursive: true });
}
export const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
if (!fs.existsSync(BACKUPS_DIR)) {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}
export const db = new DatabaseSync(DB_PATH);

export function hashStaffPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyStaffPin(pin: string, stored: string): boolean {
  const parts = String(stored || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(pin, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export interface BackupEntry {
  filename: string;
  size_bytes: number;
  created_at: string;
}

export function listDatabaseBackups(): BackupEntry[] {
  if (!fs.existsSync(BACKUPS_DIR)) return [];
  return fs
    .readdirSync(BACKUPS_DIR)
    .filter((f) => /^proshot-backup-.*\.sqlite$/.test(f))
    .map((filename) => {
      const stat = fs.statSync(path.join(BACKUPS_DIR, filename));
      return {
        filename,
        size_bytes: stat.size,
        created_at: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function createDatabaseBackup(reason: 'auto' | 'manual' | 'startup' = 'auto', keepCount = 14): BackupEntry {
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `proshot-backup-${stamp}-${reason}.sqlite`;
  const targetPath = path.join(BACKUPS_DIR, filename);
  const sqlPath = targetPath.replace(/'/g, "''");
  // VACUUM INTO creates a consistent atomic snapshot even while WAL mode is live
  db.exec(`VACUUM INTO '${sqlPath}'`);

  const all = listDatabaseBackups();
  for (const old of all.slice(keepCount)) {
    try {
      fs.unlinkSync(path.join(BACKUPS_DIR, old.filename));
    } catch {
      // Ignore cleanup errors for old snapshots
    }
  }

  const stat = fs.statSync(targetPath);
  return { filename, size_bytes: stat.size, created_at: stat.mtime.toISOString() };
}

// Enable WAL mode and foreign keys
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export const SCHEMA_TABLES = [
  'branches',
  'members',
  'memberships',
  'member_branch_access',
  'attendance',
  'qr_nonces',
  'devices',
  'sync_jobs',
  'sync_conflicts',
  'notifications',
  'audit_logs',
  'otp_codes',
  'member_plans',
  'feedback',
  'consultation_leads',
  'career_applications',
  'membership_registrations',
  'staff_users',
  'member_notes',
  'follow_ups',
  'sms_logs',
  'payments',
] as const;

export function initDatabase(): void {
  db.exec(`
    -- 1. Branches
    CREATE TABLE IF NOT EXISTS branches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      address TEXT DEFAULT NULL,
      phone TEXT DEFAULT NULL,
      gender_policy TEXT NOT NULL DEFAULT 'mixed',
      is_active INTEGER NOT NULL DEFAULT 1,
      settings TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 2. Members
    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      external_id TEXT UNIQUE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      mobile_normalized TEXT NOT NULL UNIQUE,
      national_code TEXT DEFAULT NULL,
      gender TEXT DEFAULT NULL,
      date_of_birth TEXT DEFAULT NULL,
      profile_image_url TEXT DEFAULT NULL,
      is_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 3. Memberships
    CREATE TABLE IF NOT EXISTS memberships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      branch_id INTEGER NOT NULL,
      external_id TEXT UNIQUE,
      plan_name TEXT DEFAULT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      starts_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      freeze_starts_at TEXT DEFAULT NULL,
      freeze_ends_at TEXT DEFAULT NULL,
      freeze_reason TEXT DEFAULT NULL,
      is_current INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 4. Member Branch Access
    CREATE TABLE IF NOT EXISTS member_branch_access (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      branch_id INTEGER NOT NULL,
      granted_by INTEGER DEFAULT NULL,
      granted_at TEXT NOT NULL DEFAULT (datetime('now')),
      revoked_at TEXT DEFAULT NULL
    );

    -- 5. Attendance
    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      branch_id INTEGER NOT NULL,
      membership_id INTEGER DEFAULT NULL,
      checked_in_at TEXT NOT NULL,
      check_date TEXT NOT NULL,
      method TEXT NOT NULL DEFAULT 'qr',
      result TEXT NOT NULL,
      override_reason TEXT DEFAULT NULL,
      verified_by INTEGER DEFAULT NULL,
      device_id INTEGER DEFAULT NULL,
      qr_nonce_id INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 6. QR Nonces
    CREATE TABLE IF NOT EXISTS qr_nonces (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      nonce TEXT NOT NULL UNIQUE,
      token TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      used_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 7. Devices
    CREATE TABLE IF NOT EXISTS devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      branch_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      device_token TEXT NOT NULL UNIQUE,
      device_type TEXT NOT NULL DEFAULT 'reception',
      is_active INTEGER NOT NULL DEFAULT 1,
      last_seen_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 8. Sync Jobs
    CREATE TABLE IF NOT EXISTS sync_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      total_records INTEGER DEFAULT 0,
      processed_records INTEGER DEFAULT 0,
      failed_records INTEGER DEFAULT 0,
      error_message TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 9. Sync Conflicts
    CREATE TABLE IF NOT EXISTS sync_conflicts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sync_job_id INTEGER DEFAULT NULL,
      member_id INTEGER DEFAULT NULL,
      external_id TEXT DEFAULT NULL,
      conflict_type TEXT NOT NULL,
      resolution TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 10. Notifications
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      branch_id INTEGER DEFAULT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'announcement',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 11. Audit Logs
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER DEFAULT NULL,
      action TEXT NOT NULL,
      entity_type TEXT DEFAULT NULL,
      entity_id INTEGER DEFAULT NULL,
      branch_id INTEGER DEFAULT NULL,
      details TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 12. OTP Codes
    CREATE TABLE IF NOT EXISTS otp_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mobile_normalized TEXT NOT NULL,
      code TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      expires_at INTEGER NOT NULL,
      verified_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 13. Monthly Exercise & Diet Plans
    CREATE TABLE IF NOT EXISTS member_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      branch_id INTEGER NOT NULL,
      trainer_id INTEGER DEFAULT 1,
      plan_type TEXT NOT NULL DEFAULT 'workout',
      title TEXT NOT NULL,
      valid_month TEXT NOT NULL,
      content TEXT DEFAULT NULL,
      file_url TEXT DEFAULT NULL,
      file_name TEXT DEFAULT NULL,
      file_size TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 14. Member Feedback & Reviews
    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      branch_id INTEGER NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      rating INTEGER NOT NULL DEFAULT 5,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      staff_response TEXT DEFAULT NULL,
      responded_by INTEGER DEFAULT NULL,
      responded_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 15. Prospective Member Consultation & Tour Leads
    CREATE TABLE IF NOT EXISTS consultation_leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      branch_slug TEXT NOT NULL,
      goal TEXT NOT NULL,
      notes TEXT DEFAULT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 16. Career & Job Applications
    CREATE TABLE IF NOT EXISTS career_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      role TEXT NOT NULL,
      branch_slug TEXT NOT NULL,
      work_background TEXT NOT NULL,
      certifications TEXT DEFAULT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 17. Online Membership Registrations & Card-to-Card Receipts
    CREATE TABLE IF NOT EXISTS membership_registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      branch_id INTEGER NOT NULL,
      branch_slug TEXT NOT NULL,
      plan_id TEXT NOT NULL,
      plan_title TEXT NOT NULL,
      duration_days INTEGER NOT NULL,
      amount_toman INTEGER DEFAULT NULL,
      reference_code TEXT DEFAULT NULL,
      receipt_filename TEXT NOT NULL,
      receipt_mime TEXT NOT NULL,
      notes TEXT DEFAULT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      staff_note TEXT DEFAULT NULL,
      reviewed_by INTEGER DEFAULT NULL,
      reviewed_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 18. Receptionist & Staff Accounts
    CREATE TABLE IF NOT EXISTS staff_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      pin_hash TEXT NOT NULL,
      branch_slug TEXT DEFAULT NULL,
      role TEXT NOT NULL DEFAULT 'receptionist',
      is_active INTEGER NOT NULL DEFAULT 1,
      session_version INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 19. CRM Member Notes
    CREATE TABLE IF NOT EXISTS member_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      staff_id INTEGER NOT NULL,
      staff_name TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 20. CRM Follow-Up Call Outcomes
    CREATE TABLE IF NOT EXISTS follow_ups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      reason TEXT NOT NULL DEFAULT 'manual',
      outcome TEXT NOT NULL,
      next_follow_up_at TEXT DEFAULT NULL,
      staff_id INTEGER NOT NULL,
      staff_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 21. CRM SMS Delivery & Campaign Logs (OTP codes never stored)
    CREATE TABLE IF NOT EXISTS sms_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER DEFAULT NULL,
      mobile TEXT NOT NULL,
      pattern_code TEXT NOT NULL,
      kind TEXT NOT NULL,
      sent INTEGER NOT NULL DEFAULT 0,
      error TEXT DEFAULT NULL,
      campaign_id TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 22. CRM Payments & Daily Shift Ledger
    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      branch_id INTEGER NOT NULL,
      membership_id INTEGER DEFAULT NULL,
      registration_id INTEGER DEFAULT NULL,
      amount_toman INTEGER NOT NULL CHECK (amount_toman > 0),
      method TEXT NOT NULL,
      staff_id INTEGER NOT NULL,
      staff_name TEXT NOT NULL,
      note TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Essential Performance Indexes
    CREATE INDEX IF NOT EXISTS idx_members_mobile ON members(mobile_normalized);
    CREATE INDEX IF NOT EXISTS idx_memberships_member ON memberships(member_id, is_current);
    CREATE INDEX IF NOT EXISTS idx_attendance_member ON attendance(member_id);
    CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(check_date);
    CREATE INDEX IF NOT EXISTS idx_qr_nonces_nonce ON qr_nonces(nonce);
    CREATE INDEX IF NOT EXISTS idx_otp_mobile ON otp_codes(mobile_normalized);
    CREATE INDEX IF NOT EXISTS idx_leads_created ON consultation_leads(created_at);
    CREATE INDEX IF NOT EXISTS idx_careers_created ON career_applications(created_at);
    CREATE INDEX IF NOT EXISTS idx_reg_member_created ON membership_registrations(member_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_reg_status_created ON membership_registrations(status, created_at);
    CREATE INDEX IF NOT EXISTS idx_notes_member ON member_notes(member_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_followups_member ON follow_ups(member_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_sms_logs_mobile ON sms_logs(mobile, created_at);
    CREATE INDEX IF NOT EXISTS idx_sms_logs_member ON sms_logs(member_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_payments_branch_date ON payments(branch_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_payments_member ON payments(member_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
  `);

  // Idempotent column migrations for existing databases
  const memberCols = (db.prepare('PRAGMA table_info(members)').all() as Array<{ name: string }>).map((c) => c.name);
  if (!memberCols.includes('home_branch_id')) {
    db.exec('ALTER TABLE members ADD COLUMN home_branch_id INTEGER DEFAULT NULL;');
  }
  if (!memberCols.includes('welcome_sent_at')) {
    db.exec('ALTER TABLE members ADD COLUMN welcome_sent_at TEXT DEFAULT NULL;');
  }
  if (!memberCols.includes('last_birthday_sms_year')) {
    db.exec('ALTER TABLE members ADD COLUMN last_birthday_sms_year INTEGER DEFAULT NULL;');
  }
  const membershipCols = (db.prepare('PRAGMA table_info(memberships)').all() as Array<{ name: string }>).map((c) => c.name);
  if (!membershipCols.includes('renewal_reminded_at')) {
    db.exec('ALTER TABLE memberships ADD COLUMN renewal_reminded_at TEXT DEFAULT NULL;');
  }
  const staffCols = (db.prepare('PRAGMA table_info(staff_users)').all() as Array<{ name: string }>).map((c) => c.name);
  if (!staffCols.includes('session_version')) {
    db.exec('ALTER TABLE staff_users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 1;');
  }
  const auditCols = (db.prepare('PRAGMA table_info(audit_logs)').all() as Array<{ name: string }>).map((c) => c.name);
  if (!auditCols.includes('actor_name')) {
    db.exec('ALTER TABLE audit_logs ADD COLUMN actor_name TEXT DEFAULT NULL;');
  }
  if (!auditCols.includes('category')) {
    db.exec('ALTER TABLE audit_logs ADD COLUMN category TEXT DEFAULT NULL;');
  }
  const leadCols = (db.prepare('PRAGMA table_info(consultation_leads)').all() as Array<{ name: string }>).map((c) => c.name);
  if (!leadCols.includes('source')) {
    db.exec("ALTER TABLE consultation_leads ADD COLUMN source TEXT NOT NULL DEFAULT 'website';");
  }
  if (!leadCols.includes('stage')) {
    db.exec("ALTER TABLE consultation_leads ADD COLUMN stage TEXT NOT NULL DEFAULT 'new';");
  }
  if (!leadCols.includes('next_follow_up_at')) {
    db.exec('ALTER TABLE consultation_leads ADD COLUMN next_follow_up_at TEXT DEFAULT NULL;');
  }
  if (!leadCols.includes('assigned_staff_id')) {
    db.exec('ALTER TABLE consultation_leads ADD COLUMN assigned_staff_id INTEGER DEFAULT NULL;');
  }
  if (!leadCols.includes('assigned_staff_name')) {
    db.exec('ALTER TABLE consultation_leads ADD COLUMN assigned_staff_name TEXT DEFAULT NULL;');
  }
  if (!leadCols.includes('converted_member_id')) {
    db.exec('ALTER TABLE consultation_leads ADD COLUMN converted_member_id INTEGER DEFAULT NULL;');
  }
  if (!leadCols.includes('lost_reason')) {
    db.exec('ALTER TABLE consultation_leads ADD COLUMN lost_reason TEXT DEFAULT NULL;');
  }
  if (!leadCols.includes('updated_at')) {
    db.exec('ALTER TABLE consultation_leads ADD COLUMN updated_at TEXT DEFAULT NULL;');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_leads_stage ON consultation_leads(stage, branch_slug);');

  seedInitialData();
}

function seedInitialData(): void {
  const branchCount = db.prepare('SELECT COUNT(*) as cnt FROM branches').get() as { cnt: number };
  if (branchCount.cnt === 0) {
    const insertBranch = db.prepare(`
      INSERT INTO branches (name, slug, address, phone, gender_policy, is_active)
      VALUES (?, ?, ?, ?, ?, 1)
    `);
    insertBranch.run(
      'پریمیوم (سروناز)',
      'premium',
      'شیراز، بلوار ارم، خیابان جهاد سازندگی، خیابان سروناز',
      '07138440107',
      'men'
    );
    insertBranch.run(
      'پلاس (قدوسی — آقایان)',
      'plus-men',
      'شیراز، میدان مطهری، ابتدای بلوار قدوسی شرقی، مجتمع تجاری سلطانیه',
      '07138440107',
      'men'
    );
    insertBranch.run(
      'پروشات پلاس بانوان (قدوسی شرقی)',
      'plus-women',
      'شیراز، ابتدای بلوار قدوسی شرقی، مجتمع تجاری سلطانیه',
      '07138440112',
      'women'
    );
    insertBranch.run(
      'ملاصدرا (آقایان)',
      'standard-men',
      'شیراز، خیابان ملاصدرا، خیابان جمالی',
      '07136473300',
      'men'
    );
    insertBranch.run(
      'خاکشناسی (بانوان)',
      'standard-women',
      'شیراز، خیابان خاکشناسی، کوچه ۷',
      '07132283545',
      'women'
    );
  } else {
    // Keep Branch 03 name & address and Branch 01 gender policy synced on existing databases
    db.prepare(`
      UPDATE branches
      SET name = 'پروشات پلاس بانوان (قدوسی شرقی)',
          address = 'شیراز، ابتدای بلوار قدوسی شرقی، مجتمع تجاری سلطانیه'
      WHERE slug = 'plus-women' AND name LIKE '%لیدی%'
    `).run();
    db.prepare(`
      UPDATE branches
      SET gender_policy = 'men'
      WHERE slug = 'premium' AND gender_policy != 'men'
    `).run();
  }

  const isProd = process.env.NODE_ENV === 'production';
  const seedStaffList = [
    // 1. Two Super Admin accounts (مدیر کل ۱ و ۲)
    {
      username: 'super_admin_1',
      displayName: 'مدیر کل ۱',
      pin: (process.env.PROSHOT_SUPER_ADMIN_1_PIN || (isProd ? '' : '901101')).trim(),
      branchSlug: null as string | null,
      role: 'super_admin',
    },
    {
      username: 'super_admin_2',
      displayName: 'مدیر کل ۲',
      pin: (process.env.PROSHOT_SUPER_ADMIN_2_PIN || (isProd ? '' : '902202')).trim(),
      branchSlug: null as string | null,
      role: 'super_admin',
    },
    // 2. Branch Manager sample account (مدیر شعبه)
    {
      username: 'branch_mgr_1',
      displayName: 'مدیر شعبه (پریمیوم)',
      pin: (process.env.PROSHOT_BRANCH_MANAGER_PIN || (isProd ? '' : '903303')).trim(),
      branchSlug: 'premium' as string | null,
      role: 'branch_manager',
    },
    // 3. Branch Reporter read-only account (گزارش شعبه جداگانه)
    {
      username: 'branch_rep_1',
      displayName: 'گزارش شعبه (پریمیوم)',
      pin: (process.env.PROSHOT_BRANCH_REPORTER_PIN || (isProd ? '' : '904404')).trim(),
      branchSlug: 'premium' as string | null,
      role: 'branch_reporter',
    },
    // 4. Trainer account (مربیان)
    {
      username: 'trainer_1',
      displayName: 'مربی باشگاه',
      pin: (process.env.PROSHOT_TRAINER_PIN || (isProd ? '' : '905505')).trim(),
      branchSlug: null as string | null,
      role: 'trainer',
    },
    // Existing 3 named receptionists
    {
      username: 'reception1',
      displayName: 'خانم درنا نیازی',
      pin: (process.env.PROSHOT_RECEPTIONIST_1_PIN || (isProd ? '' : '111222')).trim(),
      branchSlug: null as string | null,
      role: 'receptionist',
    },
    {
      username: 'reception2',
      displayName: 'آقای هادی زارعی',
      pin: (process.env.PROSHOT_RECEPTIONIST_2_PIN || (isProd ? '' : '333444')).trim(),
      branchSlug: null as string | null,
      role: 'receptionist',
    },
    {
      username: 'reception3',
      displayName: 'پویا پاک فطرت',
      pin: (process.env.PROSHOT_RECEPTIONIST_3_PIN || (isProd ? '' : '555666')).trim(),
      branchSlug: null as string | null,
      role: 'receptionist',
    },
  ];
  const insertStaff = db.prepare(`
    INSERT OR IGNORE INTO staff_users (username, display_name, pin_hash, branch_slug, role, is_active, session_version)
    VALUES (?, ?, ?, ?, ?, 1, 1)
  `);
  for (const acc of seedStaffList) {
    if (acc.pin) {
      insertStaff.run(acc.username, acc.displayName, hashStaffPin(acc.pin), acc.branchSlug, acc.role);
    }
  }
  // Upgrade legacy generic display names to named receptionists without altering PINs/status
  const renames: Array<[string, string, string]> = [
    ['reception1', 'پذیرش ۱', 'خانم درنا نیازی'],
    ['reception2', 'پذیرش ۲', 'آقای هادی زارعی'],
    ['reception3', 'پذیرش ۳', 'پویا پاک فطرت'],
  ];
  const renameStmt = db.prepare('UPDATE staff_users SET display_name = ? WHERE username = ? AND display_name = ?');
  for (const [uname, oldName, newName] of renames) {
    renameStmt.run(newName, uname, oldName);
  }

  const memberCount = db.prepare('SELECT COUNT(*) as cnt FROM members').get() as { cnt: number };
  if (process.env.NODE_ENV === 'production') {
    return;
  }
  if (memberCount.cnt === 0) {
    db.prepare(`
      INSERT INTO members (id, external_id, first_name, last_name, mobile, mobile_normalized, national_code, gender, date_of_birth, home_branch_id, welcome_sent_at, is_verified)
      VALUES (101, 'GYM-8891', 'علیرضا', 'محمدی', '09121111111', '+989121111111', '0012345678', 'male', '1372/04/15', 1, datetime('now'), 1)
    `).run();

    db.prepare(`
      INSERT INTO memberships (member_id, branch_id, external_id, plan_name, status, starts_at, expires_at, is_current)
      VALUES (101, 1, 'MEM-9921', 'اشتراک ۳ ماهه شعبه پریمیوم (سروناز)', 'active', '2026-10-01', '2027-02-01', 1)
    `).run();

    const insertAtt = db.prepare(`
      INSERT INTO attendance (member_id, branch_id, membership_id, checked_in_at, check_date, method, result)
      VALUES (?, ?, 1, ?, ?, 'qr', 'approved')
    `);
    insertAtt.run(101, 1, '2026-11-03 18:30:00', '2026-11-03');
    insertAtt.run(101, 1, '2026-11-01 19:15:00', '2026-11-01');
    insertAtt.run(101, 2, '2026-10-28 17:00:00', '2026-10-28');

    const insertPlan = db.prepare(`
      INSERT INTO member_plans (member_id, branch_id, trainer_id, plan_type, title, valid_month, content, file_name, file_size, created_at)
      VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertPlan.run(
      101,
      1,
      'workout',
      'برنامه هایپرتروفی بالاتنه و پایین‌تنه (فاز ۱)',
      'آبان ۱۴۰۵',
      `### روز اول: سینه و جلو بازو\n- پرس سینه هالتر: ۴ ست × ۸ الی ۱۰ تکرار (استراحت ۹۰ ثانیه)\n- بالاسینه دمبل موازی: ۳ ست × ۱۲ تکرار (استراحت ۶۰ ثانیه)\n- کراس اور سیم‌کش از پایین: ۳ ست × ۱۵ تکرار با تمرکز بر انقباض\n- جلو بازو هالتر EZ ایستاده: ۴ ست × ۱۰ تکرار\n- جلو بازو لاری دمبل تک‌دست: ۳ ست × ۱۲ تکرار\n\n### روز دوم: پشت و سرشانه\n- بارفیکس دست باز: ۴ ست تا حد ناتوانی\n- زیربغل هالتر خم: ۴ ست × ۸ تکرار\n- سرشانه پرس دمبل نشسته: ۴ ست × ۱۰ تکرار\n- نشر از جانب دمبل: ۴ ست × ۱۵ تکرار (دراپ‌ست در ست آخر)\n\n### روز سوم: پا و عضلات مرکزی\n- اسکات هالتر از پشت: ۴ ست × ۸ تکرار با عمق استاندارد\n- پرس پا دستگاه زاویه‌دار: ۳ ست × ۱۲ تکرار\n- پشت پا دستگاه خوابیده: ۴ ست × ۱۲ تکرار\n- پلانک شکم: ۳ ست × ۶۰ ثانیه`,
      'Workout-Phase1-Nov2026.pdf',
      '1.2 MB',
      '2026-11-01 10:00:00'
    );

    insertPlan.run(
      101,
      1,
      'diet',
      'رژیم غذایی افزایش حجم خالص عضلانی (۲۹۰۰ کالری)',
      'آبان ۱۴۰۵',
      `### صبحانه (ساعت ۸:۰۰)\n- ۵ عدد سفیده تخم‌مرغ + ۲ عدد تخم‌مرغ کامل\n- ۸۰ گرم جو دوسر پرک همراه با شیر کم‌چرب و دارچین\n- ۱ عدد موز متوسط و یک قاشق عسل طبیعی\n\n### میان‌وعده صبح (ساعت ۱۱:۰۰)\n- ۱ پیمانه پروتئین وی با آب سرد\n- ۳۰ گرم مغز بادام خام یا گردو\n\n### ناهار (ساعت ۱۳:۳۰)\n- ۲۰۰ گرم سینه مرغ گریل شده یا استیک فیله گوساله\n- ۱۵۰ گرم برنج کته قهوه‌ای یا سفید\n- یک بشقاب بزرگ سالاد سبزیجات همراه با روغن زیتون فرابکر\n\n### وعده قبل و بعد تمرین (ساعت ۱۷:۰۰ و ۱۹:۳۰)\n- قبل تمرین: ۱ عدد سیب + یک فنجان قهوه اسپرسو دوبل\n- بعد تمرین: ۱ اسکوپ وی ایزوله + ۵ گرم کراتین مونوهیدرات\n\n### شام (ساعت ۲۱:۳۰)\n- ۲۰۰ گرم ماهی قزل‌آلا یا سالمون پخته‌شده\n- سیب‌زمینی تنوری ۱۵۰ گرم همراه با بروکلی بخارپز`,
      'Diet-Hypertrophy-Nov2026.pdf',
      '850 KB',
      '2026-11-01 11:30:00'
    );

    db.prepare(`
      INSERT INTO feedback (member_id, branch_id, category, rating, subject, message, status, staff_response, responded_by, responded_at, created_at)
      VALUES (
        101, 1, 'facilities', 5,
        'کیفیت فوق‌العاده دستگاه‌های بخش پرمیوم',
        'دستگاه‌های لاین جدید پندولوم و هک‌اسکات بسیار ارگونومیک هستند و زاویه عالی دارند. تشکر از مدیریت باشگاه.',
        'responded',
        'سلام و درود جناب محمدی عزیز. رضایت اعضای گرانقدر اولویت اول باشگاه پروشات است. به زودی لاین تخصصی دیگری نیز افزوده خواهد شد.',
        1, '2026-11-02 12:00:00', '2026-11-01 16:00:00'
      )
    `).run();
  } else {
    // Keep seeded demo member 101 complete on existing databases so local tests stay deterministic
    db.prepare(`
      UPDATE members
      SET date_of_birth = COALESCE(NULLIF(date_of_birth, ''), '1372/04/15'),
          home_branch_id = COALESCE(home_branch_id, 1),
          welcome_sent_at = COALESCE(welcome_sent_at, datetime('now'))
      WHERE id = 101 AND mobile_normalized = '+989121111111'
    `).run();
  }
}
