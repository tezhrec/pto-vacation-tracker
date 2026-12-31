import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const PORT = Number(process.env.PORT || 3000);
const DATA_FILE = process.env.DATA_FILE || path.resolve(process.cwd(), 'data', 'pto-data.json');
const DIST_DIR = process.env.DIST_DIR || path.resolve(process.cwd(), 'dist');
const MAX_BODY_BYTES = 1024 * 1024; // 1MB

const DEFAULT_SETTINGS = {
  totalPTOHours: 120,
  hoursPerDay: 8,
  darkMode: false,
  autoWeekendFloatingHolidays: true,
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

let store = { users: {} };
let writeQueue = Promise.resolve();

async function loadStore() {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.users && typeof parsed.users === 'object') {
      store = parsed;
      return;
    }
  } catch (err) {
    if (err && err.code !== 'ENOENT') {
      console.error(`Failed to read ${DATA_FILE}:`, err);
      throw err;
    }
  }
  await persistStore();
}

function persistStore() {
  const snapshot = JSON.stringify(store, null, 2);
  writeQueue = writeQueue.then(async () => {
    const dir = path.dirname(DATA_FILE);
    await fs.mkdir(dir, { recursive: true });
    const tmpFile = `${DATA_FILE}.tmp`;
    await fs.writeFile(tmpFile, snapshot, 'utf8');
    await fs.rename(tmpFile, DATA_FILE);
  });
  return writeQueue;
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function slugifyName(name) {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `user-${Date.now()}`;
}

async function handleApi(req, res, pathname) {
  if (req.method === 'GET' && pathname === '/api/users') {
    const users = Object.values(store.users)
      .map(({ id, name }) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return sendJson(res, 200, { users });
  }

  if (req.method === 'POST' && pathname === '/api/users') {
    const body = await readJsonBody(req);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 50) {
      return sendJson(res, 400, { error: 'Name must be between 1 and 50 characters' });
    }

    const duplicate = Object.values(store.users).some(
      (u) => u.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      return sendJson(res, 409, { error: 'A user with that name already exists' });
    }

    let id = slugifyName(name);
    let suffix = 2;
    while (store.users[id]) {
      id = `${slugifyName(name)}-${suffix++}`;
    }

    const user = {
      id,
      name,
      settings: { ...DEFAULT_SETTINGS },
      selectedDays: [],
    };
    store.users[id] = user;
    await persistStore();
    return sendJson(res, 201, user);
  }

  const userMatch = pathname.match(/^\/api\/users\/([^/]+)$/);
  if (userMatch) {
    const id = decodeURIComponent(userMatch[1]);
    const existing = store.users[id];

    if (req.method === 'GET') {
      if (!existing) return sendJson(res, 404, { error: 'User not found' });
      return sendJson(res, 200, existing);
    }

    if (req.method === 'PUT') {
      if (!existing) return sendJson(res, 404, { error: 'User not found' });
      const body = await readJsonBody(req);

      const updated = {
        ...existing,
        settings:
          body.settings && typeof body.settings === 'object'
            ? { ...DEFAULT_SETTINGS, ...existing.settings, ...body.settings }
            : existing.settings,
        selectedDays: Array.isArray(body.selectedDays)
          ? body.selectedDays
          : existing.selectedDays,
      };

      if (typeof body.name === 'string') {
        const trimmed = body.name.trim();
        if (!trimmed || trimmed.length > 50) {
          return sendJson(res, 400, { error: 'Name must be between 1 and 50 characters' });
        }
        updated.name = trimmed;
      }

      store.users[id] = updated;
      await persistStore();
      return sendJson(res, 200, updated);
    }

    if (req.method === 'DELETE') {
      if (!existing) return sendJson(res, 404, { error: 'User not found' });
      delete store.users[id];
      await persistStore();
      return sendJson(res, 200, { ok: true });
    }
  }

  return sendJson(res, 404, { error: 'Not found' });
}

async function serveStatic(res, pathname) {
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);

  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }
  } catch {
    // SPA fallback for client-side routes
    filePath = path.join(DIST_DIR, 'index.html');
  }

  try {
    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const isHashedAsset = pathname.startsWith('/assets/');
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': isHashedAsset
        ? 'public, max-age=31536000, immutable'
        : 'no-cache, no-store, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
    });
    res.end(content);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    if (pathname === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('OK');
      return;
    }

    if (pathname.startsWith('/api/')) {
      await handleApi(req, res, pathname);
      return;
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      await serveStatic(res, pathname);
      return;
    }

    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
  } catch (err) {
    const status = err && typeof err.statusCode === 'number' ? err.statusCode : 500;
    if (status >= 500) {
      console.error('Unhandled request error:', err);
    }
    if (!res.headersSent) {
      sendJson(res, status, { error: status >= 500 ? 'Internal server error' : err.message });
    }
  }
});

await loadStore();
server.listen(PORT, '0.0.0.0', () => {
  console.log(`PTO Tracker server listening on http://0.0.0.0:${PORT} (data: ${DATA_FILE})`);
});
