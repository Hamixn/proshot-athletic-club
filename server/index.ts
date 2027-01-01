import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// Load .env into process.env before importing app/sms modules
const envFile = path.join(ROOT_DIR, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (!(key in process.env)) process.env[key] = val;
    }
  }
}

const { handleApiRequest, runDailyReminders, verifyActiveSuperAdmin, logAudit } = await import('./app.ts');
const { BACKUPS_DIR, createDatabaseBackup, listDatabaseBackups } = await import('./db.ts');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const ASSETS_DIR = path.join(ROOT_DIR, 'assets');

const PORT = Number(process.env.PORT || 3001);

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  // Baseline HTTP security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  // CORS headers (strict origin allowlist — no wildcard github.io or '*' fallback)
  const allowedOrigins = [
    'https://proshotgym.ir',
    'https://www.proshotgym.ir',
    'https://hamixn.github.io',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3001',
    'http://127.0.0.1:3001',
  ];
  const origin = req.headers.origin;
  if (origin && (allowedOrigins.includes(origin) || origin.endsWith('.proshotgym.ir'))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Handle REST API
  if (url.pathname.startsWith('/api/v1')) {
    // Raw binary download for authenticated SQLite backups
    const backupDownloadMatch = req.method === 'GET' && url.pathname.match(/^\/api\/v1\/staff\/backups\/([A-Za-z0-9._-]+\.sqlite)$/);
    if (backupDownloadMatch) {
      const authCheck = verifyActiveSuperAdmin(req.headers.authorization);
      if (!authCheck.ok) {
        res.writeHead(authCheck.status, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: false, message: authCheck.message }));
        return;
      }
      const session = authCheck.session;
      const filename = path.basename(backupDownloadMatch[1]);
      const fullPath = path.resolve(BACKUPS_DIR, filename);
      if (!fullPath.startsWith(BACKUPS_DIR + path.sep) || !fs.existsSync(fullPath)) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: false, message: 'فایل پشتیبان یافت نشد.' }));
        return;
      }
      const stat = fs.statSync(fullPath);
      logAudit({
        userId: session.id,
        actorName: session.staffName || 'پرسنل پذیرش',
        category: 'export',
        action: 'db_backup_download',
        entityType: 'database',
        details: `${filename} (${stat.size} bytes)`,
      });
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(stat.size),
      });
      fs.createReadStream(fullPath).pipe(res);
      return;
    }

    let rawBody = '';
    let bodyTooLarge = false;
    for await (const chunk of req) {
      rawBody += chunk;
      if (rawBody.length > 4_194_304) {
        bodyTooLarge = true;
        break;
      }
    }

    if (bodyTooLarge) {
      res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ success: false, message: 'حجم فایل ارسالی بیش از ۴ مگابایت است.' }));
      return;
    }
    let parsedBody: any = {};
    if (rawBody) {
      try {
        parsedBody = JSON.parse(rawBody);
      } catch {
        parsedBody = {};
      }
    }

    const clientIp =
      String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.socket.remoteAddress ||
      'unknown';

    try {
      const result = await handleApiRequest(
        req.method || 'GET',
        url.pathname,
        url.searchParams,
        parsedBody,
        req.headers.authorization,
        clientIp
      );
      res.writeHead(result.status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(result.body));
    } catch (err: any) {
      console.error('[API 500]', req.method, url.pathname, err?.message || err);
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          success: false,
          message:
            process.env.NODE_ENV === 'production'
              ? 'خطای داخلی سرور رخ داد.'
              : err?.message || 'Internal Server Error',
        })
      );
    }
    return;
  }

  // Serve static files from /assets or /dist with path-containment and HTTP Range support
  let decodedPath = '/';
  try {
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }
  let baseDir = DIST_DIR;
  let filePath = '';
  if (decodedPath.startsWith('/assets/')) {
    const distAsset = path.resolve(DIST_DIR, decodedPath.slice(1));
    if (distAsset.startsWith(DIST_DIR + path.sep) && fs.existsSync(distAsset) && fs.statSync(distAsset).isFile()) {
      baseDir = DIST_DIR;
      filePath = distAsset;
    } else {
      baseDir = ASSETS_DIR;
      filePath = path.resolve(ROOT_DIR, decodedPath.slice(1));
    }
  } else {
    baseDir = DIST_DIR;
    const rel = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
    filePath = path.resolve(DIST_DIR, rel);
  }

  const isContained = filePath === baseDir || filePath.startsWith(baseDir + path.sep);
  if (isContained && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const stat = fs.statSync(filePath);
    const total = stat.size;
    const rangeHeader = req.headers.range;

    if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
      const [rawStart, rawEnd] = rangeHeader.replace(/^bytes=/, '').split('-');
      let start = rawStart ? parseInt(rawStart, 10) : 0;
      let end = rawEnd ? parseInt(rawEnd, 10) : total - 1;
      if (!rawStart && rawEnd) {
        start = Math.max(0, total - parseInt(rawEnd, 10));
        end = total - 1;
      }
      if (isNaN(start) || isNaN(end) || start < 0 || end >= total || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Type': contentType,
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(chunkSize),
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': String(total),
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  // SPA Fallback to dist/index.html
  const fallbackIndex = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(fallbackIndex)) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    fs.createReadStream(fallbackIndex).pipe(res);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found. Run `npm run build` first or use Vite dev server.');
});

server.listen(PORT, () => {
  console.log(`🚀 Proshot Standalone Server listening on http://localhost:${PORT}`);
});

// Hourly idempotent check for renewal reminders (Pattern 118) & optional birthday SMS
const reminderTimer = setInterval(() => {
  runDailyReminders().catch(() => {});
}, 60 * 60 * 1000);
reminderTimer.unref();

// Automated online SQLite backups (startup check if >12h old, then every 24h, keeps latest 14)
try {
  const existing = listDatabaseBackups();
  const latestAgeMs = existing[0] ? Date.now() - Date.parse(existing[0].created_at) : Infinity;
  if (latestAgeMs > 12 * 60 * 60 * 1000) {
    const snap = createDatabaseBackup('startup');
    console.log(`🗄️  Startup SQLite backup saved: ${snap.filename} (${snap.size_bytes} bytes)`);
  }
} catch (err: any) {
  console.error('Startup SQLite backup failed:', err?.message || err);
}
const backupTimer = setInterval(() => {
  try {
    const snap = createDatabaseBackup('auto');
    console.log(`🗄️  Daily SQLite backup saved: ${snap.filename} (${snap.size_bytes} bytes)`);
  } catch (err: any) {
    console.error('Daily SQLite backup failed:', err?.message || err);
  }
}, 24 * 60 * 60 * 1000);
backupTimer.unref();
