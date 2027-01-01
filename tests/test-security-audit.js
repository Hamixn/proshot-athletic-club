import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 3198;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const API_BASE = `${BASE_URL}/api/v1`;
const VALID_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proshot-sec-'));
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
      PANELPAYAMAK_API_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  }
);

let serverStderr = '';
serverProc.stderr.on('data', (chunk) => { serverStderr += chunk.toString(); });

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
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  return { status: res.status, headers: res.headers, json, text };
}

async function waitForServer(timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${API_BASE}/health`);
      if (r.status === 200) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Security test server failed to start. stderr=${serverStderr}`);
}

async function loginStaff(pin, ip = '203.0.113.10') {
  const r = await http('POST', '/auth/staff-login', {
    body: { pin },
    headers: { 'X-Forwarded-For': ip },
  });
  assert.strictEqual(r.status, 200, `Staff login failed for IP ${ip}: ${r.text}`);
  return r.json;
}

try {
  await waitForServer();
  console.log('🔒 Running Security Audit & Penetration Test Suite...\n');

  const sa = await loginStaff('901101', '203.0.113.1');
  const bm = await loginStaff('903303', '203.0.113.2'); // branch_manager (premium = 1)
  const br = await loginStaff('904404', '203.0.113.3'); // branch_reporter
  const tr = await loginStaff('905505', '203.0.113.4'); // trainer
  const rec = await loginStaff('111222', '203.0.113.5'); // receptionist

  // 1. Raw SQLite Backup Download RBAC, Revocation & Path Traversal
  const bkCreate = await http('POST', '/staff/backups', { token: sa.token, body: {} });
  assert.strictEqual(bkCreate.status, 201);
  const bkName = bkCreate.json.backup.filename;

  assert.strictEqual((await http('GET', `/staff/backups/${bkName}`)).status, 401);
  assert.strictEqual((await http('GET', `/staff/backups/${bkName}`, { token: rec.token })).status, 403);
  assert.strictEqual((await http('GET', `/staff/backups/${bkName}`, { token: tr.token })).status, 403);
  assert.strictEqual((await http('GET', `/staff/backups/${bkName}`, { token: br.token })).status, 403);
  assert.strictEqual((await http('GET', `/staff/backups/${bkName}`, { token: bm.token })).status, 403);

  // Disabled super_admin token must be rejected with 401 on raw backup download
  const tmpSa = await http('POST', '/staff/accounts', {
    token: sa.token,
    body: { display_name: 'ادمین موقت', pin: '667788', role: 'super_admin' },
  });
  assert.strictEqual(tmpSa.status, 201);
  const tmpSaLogin = await loginStaff('667788', '203.0.113.6');
  assert.strictEqual((await http('GET', `/staff/backups/${bkName}`, { token: tmpSaLogin.token })).status, 200);
  await http('POST', `/staff/accounts/${tmpSa.json.account.id}/toggle`, { token: sa.token, body: { is_active: false } });
  assert.strictEqual((await http('GET', `/staff/backups/${bkName}`, { token: tmpSaLogin.token })).status, 401);

  // Path traversal rejected
  const trav = await fetch(`${API_BASE}/staff/backups/..%2Fproshot.sqlite`, {
    headers: { Authorization: `Bearer ${sa.token}` },
  });
  assert.ok(trav.status === 400 || trav.status === 404);
  console.log('✅ 1. Raw SQLite Backup Download Auth, Revocation & Path Traversal: Blocked');

  // 2. Staff PIN Brute-Force Rate Limiting (10 failed / 15m per IP)
  const attackerIp = '203.0.113.50';
  for (let i = 0; i < 10; i++) {
    const fail = await http('POST', '/auth/staff-login', {
      body: { pin: '000000' },
      headers: { 'X-Forwarded-For': attackerIp },
    });
    assert.strictEqual(fail.status, 401, `Attempt ${i + 1} should return 401`);
  }
  const blocked = await http('POST', '/auth/staff-login', {
    body: { pin: '901101' },
    headers: { 'X-Forwarded-For': attackerIp },
  });
  assert.strictEqual(blocked.status, 429, '11th attempt from brute-forcing IP must return 429');
  const legit = await loginStaff('901101', '203.0.113.51');
  assert.strictEqual(legit.success, true);
  console.log('✅ 2. Staff PIN Brute-Force Rate Limiting (429 per IP, Legit IP Unaffected): Verified');

  // 3. Cross-Branch IDOR on Registration Receipt & Review
  await http('POST', '/auth/request-otp', { body: { phone: '09179990001' } });
  const mAuth = (await http('POST', '/auth/verify-otp', { body: { phone: '09179990001', code: '12345' } })).json;
  const reg5 = await http('POST', '/me/registrations', {
    token: mAuth.token,
    body: { branch_slug: 'standard-women', plan_id: 'standard-women-public-12-1m', receipt_image: VALID_PNG_DATA_URL },
  });
  assert.strictEqual(reg5.status, 200);
  const reg5Id = reg5.json.registration.id;
  assert.strictEqual((await http('GET', `/staff/registrations/${reg5Id}/receipt`, { token: bm.token })).status, 403);
  assert.strictEqual((await http('POST', `/staff/registrations/${reg5Id}/review`, {
    token: bm.token, body: { action: 'approve' },
  })).status, 403);
  assert.strictEqual((await http('GET', `/staff/registrations/${reg5Id}/receipt`, { token: sa.token })).status, 200);
  console.log('✅ 3. Cross-Branch IDOR on Registration Receipt & Review (403): Blocked');

  // 4. CORS Allowlist & HTTP Security Headers
  const evilCors = await fetch(`${API_BASE}/branches`, { headers: { Origin: 'https://evil.github.io' } });
  assert.strictEqual(evilCors.headers.get('access-control-allow-origin'), null, 'Arbitrary *.github.io origin must NOT be echoed');
  const goodCors = await fetch(`${API_BASE}/branches`, { headers: { Origin: 'https://proshotgym.ir' } });
  assert.strictEqual(goodCors.headers.get('access-control-allow-origin'), 'https://proshotgym.ir');
  assert.strictEqual(goodCors.headers.get('x-content-type-options'), 'nosniff');
  assert.strictEqual(goodCors.headers.get('x-frame-options'), 'DENY');
  assert.strictEqual(goodCors.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  console.log('✅ 4. Strict CORS Allowlist & HTTP Security Headers: Verified');

  // 5. Public Form Rate Limiting (5 per 15m per IP)
  const spamIp = '203.0.113.60';
  for (let i = 0; i < 5; i++) {
    const ok = await http('POST', '/careers', {
      body: {
        full_name: i === 0 ? "=CMD|' /C calc'!A0" : `متقاضی ${i}`,
        mobile: `0917888000${i}`,
        role: 'مربی',
        branch_slug: 'all',
        work_background: '۳ سال سابقه مربیگری',
      },
      headers: { 'X-Forwarded-For': spamIp },
    });
    assert.strictEqual(ok.status, 200, `Public career #${i + 1} should succeed`);
  }
  const spam6 = await http('POST', '/careers', {
    body: {
      full_name: 'اسپم',
      mobile: '09178880009',
      role: 'مربی',
      branch_slug: 'all',
      work_background: 'تست اسپم',
    },
    headers: { 'X-Forwarded-For': spamIp },
  });
  assert.strictEqual(spam6.status, 429, '6th public career submission from same IP must return 429');
  console.log('✅ 5. Public Form Rate Limiting (5/15m per IP, 6th Returns 429): Verified');

  // 6. CSV Formula Injection Neutralization
  const exp = await http('GET', '/staff/export?type=careers', { token: sa.token });
  assert.strictEqual(exp.status, 200);
  assert.ok(exp.json.csv.includes("'=CMD"), 'Formula-prefixed cell must be neutralized with leading apostrophe');
  console.log('✅ 6. CSV Formula Injection Neutralization (=CMD → \'=CMD): Verified');

  // 7. Strict Receptionist vs CRM Specialist / Manager RBAC & Export Policy
  for (const denied of [
    ['GET', '/staff/export?type=members'],
    ['GET', '/staff/export?type=attendance'],
    ['GET', '/staff/export?type=careers'],
    ['GET', '/staff/leads'],
    ['GET', '/staff/retention'],
    ['GET', '/staff/overview'],
    ['GET', '/staff/feedback'],
    ['GET', '/staff/careers'],
    ['POST', '/staff/campaigns/preview'],
    ['GET', '/staff/sms-logs'],
    ['POST', '/staff/memberships/1/freeze'],
  ]) {
    const r = await http(denied[0], denied[1], { token: rec.token, body: denied[0] === 'POST' ? { reason: 'test' } : undefined });
    assert.strictEqual(r.status, 403, `Receptionist must get 403 on ${denied[0]} ${denied[1]}, got ${r.status}`);
  }
  assert.strictEqual((await http('GET', '/checkin/today', { token: rec.token })).status, 200);
  assert.strictEqual((await http('GET', '/staff/registrations', { token: rec.token })).status, 200);

  assert.strictEqual((await http('GET', '/staff/export?type=attendance', { token: br.token })).status, 403);
  assert.strictEqual((await http('GET', '/staff/export?type=members', { token: bm.token })).status, 200);
  assert.strictEqual((await http('GET', '/staff/export?type=audit_logs', { token: bm.token })).status, 403);
  assert.strictEqual((await http('POST', '/staff/campaigns/preview', { token: bm.token, body: { test_mobile: '09173500948' } })).status, 403);

  const crmCreate = await http('POST', '/staff/accounts', {
    token: sa.token,
    body: { display_name: 'کارشناس CRM تست', pin: '806606', role: 'crm_specialist' },
  });
  assert.strictEqual(crmCreate.status, 201, `Creating crm_specialist failed: ${JSON.stringify(crmCreate.json)}`);
  const crm = await loginStaff('806606', '203.0.113.6');
  assert.strictEqual(crm.staff_role, 'crm_specialist');
  for (const allowed of [
    ['GET', '/staff/leads'],
    ['GET', '/staff/retention'],
    ['GET', '/staff/overview'],
    ['GET', '/staff/sms-logs'],
    ['GET', '/staff/export?type=members'],
  ]) {
    const r = await http(allowed[0], allowed[1], { token: crm.token });
    assert.strictEqual(r.status, 200, `CRM specialist must get 200 on ${allowed[0]} ${allowed[1]}, got ${r.status}`);
  }
  assert.strictEqual((await http('POST', '/staff/campaigns/preview', { token: crm.token, body: { test_mobile: '09173500948' } })).status, 200);
  for (const saOnly of ['/staff/accounts', '/staff/audit-logs', '/staff/backups', '/staff/export?type=audit_logs']) {
    const r = await http('GET', saOnly, { token: crm.token });
    assert.strictEqual(r.status, 403, `CRM specialist must get 403 on ${saOnly}, got ${r.status}`);
  }
  console.log('✅ 7. Receptionist Front-Desk Isolation, Export Policy & CRM Specialist Role: Verified');

  console.log('\n🛡️  ALL 7/7 SECURITY AUDIT TESTS PASSED!');
} finally {
  serverProc.kill();
  await new Promise((r) => setTimeout(r, 250));
  try { fs.rmSync(tempDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }); } catch {}
}
