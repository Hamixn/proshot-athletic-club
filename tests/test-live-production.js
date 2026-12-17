import assert from 'node:assert';

const FRONTEND_URL = 'https://proshotgym.ir';
const BACKEND_ORIGIN = 'https://proshot-club.liara.run';
const API_BASE = `${BACKEND_ORIGIN}/api/v1`;

const args = process.argv.slice(2);
const sendOtpIdx = args.indexOf('--send-otp');
const otpPhone = sendOtpIdx !== -1 ? args[sendOtpIdx + 1] : null;

console.log('🌐 Running Live Production Verification (proshotgym.ir + proshot-club.liara.run)...\n');

// 1. Frontend Root, Bundle API URL Inline, and SEO Assets
const homeRes = await fetch(`${FRONTEND_URL}/`);
assert.strictEqual(homeRes.status, 200, `Expected 200 from ${FRONTEND_URL}/, got ${homeRes.status}`);
const html = await homeRes.text();
const match = html.match(/src="\.\/assets\/(main-[^"]+\.js)"/);
assert.ok(match, 'Could not find hashed main JS bundle in index.html');
const bundleRes = await fetch(`${FRONTEND_URL}/assets/${match[1]}`);
assert.strictEqual(bundleRes.status, 200, `Expected 200 for JS bundle ${match[1]}`);
const bundleJs = await bundleRes.text();
assert.ok(
  bundleJs.includes(`${BACKEND_ORIGIN}/api/v1`),
  `Deployed bundle ${match[1]} does NOT contain ${BACKEND_ORIGIN}/api/v1`
);
console.log(`✅ 1. Live Frontend & API Wiring: ${FRONTEND_URL}/ serving ${match[1]} wired to ${API_BASE}`);

for (const assetPath of ['/robots.txt', '/sitemap.xml', '/assets/img/hero-premium.jpg']) {
  const res = await fetch(`${FRONTEND_URL}${assetPath}`, { method: 'HEAD' });
  assert.strictEqual(res.status, 200, `Expected 200 for ${FRONTEND_URL}${assetPath}, got ${res.status}`);
}
console.log('✅ 2. SEO & Media Assets: robots.txt, sitemap.xml, and OG hero image returning 200 OK');

// 2. Liara Backend Health & Branches
const healthRes = await fetch(`${API_BASE}/health`);
assert.strictEqual(healthRes.status, 200, `Expected 200 from /health, got ${healthRes.status}`);
const health = await healthRes.json();
assert.strictEqual(health.db, true, 'Live SQLite DB health must be true');
assert.strictEqual(health.sms_configured, true, 'Live PanelPayamak SMS API key must be configured');
assert.strictEqual(health.sms_pattern_code, '116', 'Live SMS pattern code must be 116');
console.log(`✅ 3. Live Liara Health: DB=ok, SMS configured=true, pattern=${health.sms_pattern_code}, sender=${health.sms_sender}`);

const branchesRes = await fetch(`${API_BASE}/branches`);
assert.strictEqual(branchesRes.status, 200);
const branchesData = await branchesRes.json();
assert.strictEqual(branchesData.branches?.length, 5, 'Expected 5 active Shiraz branches');
console.log('✅ 4. Live Shiraz Branches API: 5 active branches verified');

// 3. CORS Preflight from proshotgym.ir
const corsRes = await fetch(`${API_BASE}/auth/request-otp`, {
  method: 'OPTIONS',
  headers: {
    Origin: FRONTEND_URL,
    'Access-Control-Request-Method': 'POST',
  },
});
assert.strictEqual(corsRes.status, 204, `Expected 204 CORS preflight, got ${corsRes.status}`);
assert.strictEqual(corsRes.headers.get('access-control-allow-origin'), FRONTEND_URL);
console.log('✅ 5. CORS Preflight: Access-Control-Allow-Origin matches https://proshotgym.ir');

// 4. Security Lockdown on Protected Endpoints
const unauthMe = await fetch(`${API_BASE}/me`);
assert.strictEqual(unauthMe.status, 401, 'Unauthenticated /me must return 401');

const unauthSearch = await fetch(`${API_BASE}/checkin/search`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: '09' }),
});
assert.strictEqual(unauthSearch.status, 401, 'Unauthenticated /checkin/search must return 401');

const unauthCareers = await fetch(`${API_BASE}/staff/careers`);
assert.strictEqual(unauthCareers.status, 401, 'Unauthenticated /staff/careers must return 401');

const badPin = await fetch(`${API_BASE}/auth/staff-login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ pin: '00000' }),
});
assert.strictEqual(badPin.status, 401, 'Invalid staff PIN must return 401');
console.log('✅ 6. Live Security Lockdown: 401 enforced on /me, /checkin/search, /staff/careers, bad staff PIN');

// 5. Optional Live OTP SMS Dispatch Check
if (otpPhone) {
  console.log(`\n📲 Sending live OTP SMS via ${API_BASE}/auth/request-otp to ${otpPhone}...`);
  const otpRes = await fetch(`${API_BASE}/auth/request-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: FRONTEND_URL },
    body: JSON.stringify({ phone: otpPhone }),
  });
  const otpBody = await otpRes.json().catch(() => ({}));
  console.log(`   Status: ${otpRes.status}`, otpBody);
  assert.ok(otpRes.status === 200 || otpRes.status === 429, `Unexpected OTP status: ${otpRes.status}`);
}

console.log('\n🎉 ALL LIVE PRODUCTION CHECKS PASSED!');
