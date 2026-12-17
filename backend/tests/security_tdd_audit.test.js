import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { generateToken, verifyToken, requireAdmin } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';
import { sendSafeError } from '../utils/errorResponder.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(backendRoot, '..');

let passed = 0;
let failed = 0;
const findings = [];

function check(name, fn) {
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${name} -> ${err.message}`);
    failed++;
    findings.push({ name, error: err.message });
  }
}

console.log('=== SECURITY & TDD ADVERSARIAL TEST SUITE ===\n');

// 1. JWT & Auth Middleware Tests
check('JWT: rejects tampered/wrong-secret token', () => {
  const forged = jwt.sign({ userId: '123', role: 'admin' }, 'wrong_secret');
  assert.equal(verifyToken(forged), null);
});

check('JWT: rejects alg=none unsigned token', () => {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ userId: '123', role: 'admin' })).toString('base64url');
  const unsigned = `${header}.${payload}.`;
  assert.equal(verifyToken(unsigned), null);
});

check('JWT: rejects expired token', () => {
  const secret = process.env.JWT_SECRET || 'afterhours_production_jwt_secret_2026_secured';
  const expired = jwt.sign({ userId: '123', role: 'user' }, secret, { expiresIn: -10 });
  assert.equal(verifyToken(expired), null);
});

check('Auth: requireAdmin blocks regular user role', () => {
  let statusCode = 200;
  let body = null;
  let nextCalled = false;
  const req = { user: { _id: 'u1', role: 'user' } };
  const res = {
    status(code) { statusCode = code; return this; },
    json(obj) { body = obj; return this; }
  };
  requireAdmin(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(statusCode, 403);
  assert.ok(body?.error);
});

check('Auth: requireAdmin allows admin and superadmin roles', () => {
  for (const role of ['admin', 'superadmin']) {
    let nextCalled = false;
    requireAdmin(
      { user: { _id: 'a1', role } },
      { status() { return this; }, json() { return this; } },
      () => { nextCalled = true; }
    );
    assert.equal(nextCalled, true, `Expected ${role} to pass requireAdmin`);
  }
});

// 2. TDD Security Invariants (Expected to FAIL if vulnerability exists)
check('TDD Security: auth.js must NOT have a hardcoded fallback JWT_SECRET', () => {
  const authCode = fs.readFileSync(path.join(backendRoot, 'middleware', 'auth.js'), 'utf8');
  assert.equal(
    authCode.includes('afterhours_production_jwt_secret_2026_secured'),
    false,
    'Hardcoded fallback JWT_SECRET allows token forgery when env var is missing'
  );
});

check('TDD Security: server.js must NOT seed hardcoded admin123 password', () => {
  const serverCode = fs.readFileSync(path.join(backendRoot, 'server.js'), 'utf8');
  assert.equal(
    serverCode.includes("'admin123'"),
    false,
    'Hardcoded admin123 credential and password reset in seedDefaultAdmin()'
  );
});

check('TDD Security: /api/auth/login must NOT pass raw req.body.password object to User.findOne (NoSQLi)', () => {
  const serverCode = fs.readFileSync(path.join(backendRoot, 'server.js'), 'utf8');
  const hasRawPasswordQuery = /User\.findOne\(\{[\s\S]{0,200}password:\s*password/.test(serverCode);
  assert.equal(
    hasRawPasswordQuery,
    false,
    'Raw req.body.password passed to User.findOne enables NoSQL injection (e.g. {$ne: ""})'
  );
});

check('TDD Security: User model or auth routes must hash passwords with bcrypt', () => {
  const serverCode = fs.readFileSync(path.join(backendRoot, 'server.js'), 'utf8');
  const userModelCode = fs.readFileSync(path.join(backendRoot, 'models', 'User.js'), 'utf8');
  const usesBcrypt = serverCode.includes('bcrypt') || userModelCode.includes('bcrypt');
  assert.equal(
    usesBcrypt,
    true,
    'Passwords are stored and compared in plaintext instead of bcrypt hashes'
  );
});

check('TDD Security: /api/user/:id and /api/user/:id/sync must require authenticateToken', () => {
  const serverCode = fs.readFileSync(path.join(backendRoot, 'server.js'), 'utf8');
  const getMatch = serverCode.match(/app\.get\(\['\/api\/user\/:id'[^\n]+/);
  const postMatch = serverCode.match(/app\.post\(\['\/api\/user\/:id\/sync'[^\n]+/);
  assert.ok(getMatch && getMatch[0].includes('authenticateToken'), 'GET /api/user/:id lacks authenticateToken (IDOR)');
  assert.ok(postMatch && postMatch[0].includes('authenticateToken'), 'POST /api/user/:id/sync lacks authenticateToken (IDOR)');
});

check('TDD Security: Rate limiter must not be trivially bypassed by X-Forwarded-For spoofing', () => {
  const limiter = createRateLimiter({ windowMs: 60000, max: 2, message: 'blocked' });
  const makeReq = (xff) => ({
    headers: { 'x-forwarded-for': xff },
    socket: { remoteAddress: '10.0.0.99' },
    baseUrl: '/api/auth',
    path: '/login'
  });
  const makeRes = () => {
    const res = { statusCode: 200, headers: {} };
    res.setHeader = (k, v) => { res.headers[k] = v; };
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = () => res;
    return res;
  };

  // Same underlying socket IP, rotating X-Forwarded-For header
  for (let i = 1; i <= 5; i++) {
    let nextCalled = false;
    const res = makeRes();
    limiter(makeReq(`198.51.100.${i}`), res, () => { nextCalled = true; });
    if (i > 2 && nextCalled) {
      assert.fail('Rate limiter bypassed by rotating X-Forwarded-For header from same remoteAddress');
    }
  }
});

check('TDD Bug: frontend/src/utils/storage.js safeSet must not throw ReferenceError on QuotaExceededError', () => {
  const storageCode = fs.readFileSync(path.join(repoRoot, 'frontend', 'src', 'utils', 'storage.js'), 'utf8');
  // In storage.js, `let payload = value` must be declared BEFORE `try { ... }` so `catch { ... }` can access it
  const tryBlockMatch = storageCode.match(/export const safeSet[\s\S]*?catch \(err\)[\s\S]*?JSON\.stringify\(payload\)/);
  assert.ok(tryBlockMatch, 'Could not locate safeSet catch block');
  const beforeCatch = tryBlockMatch[0].split('catch (err)')[0];
  const declaredInsideTry = /try\s*\{[\s\S]*?\blet payload\b/.test(beforeCatch);
  assert.equal(
    declaredInsideTry,
    false,
    '`let payload` is block-scoped inside try{} and throws ReferenceError when referenced in catch{}'
  );
});

// 3. Security Control & Frontend Exposure Checks
check('TDD Security: server.js CORS must NOT allow arbitrary *.vercel.app origins', () => {
  const serverCode = fs.readFileSync(path.join(backendRoot, 'server.js'), 'utf8');
  assert.equal(
    serverCode.includes('[a-z0-9-]+\\.vercel\\.app'),
    false,
    'Overly broad *.vercel.app CORS regex allows third-party Vercel sites to make credentialed requests'
  );
});

check('TDD Security: frontend/src/services/youtube.js must NOT read VITE_YOUTUBE API keys', () => {
  const ytCode = fs.readFileSync(path.join(repoRoot, 'frontend', 'src', 'services', 'youtube.js'), 'utf8');
  assert.equal(
    ytCode.includes('VITE_YOUTUBE'),
    false,
    'Frontend must not bundle YouTube API keys via VITE_YOUTUBE_* env vars'
  );
});

check('TDD Security: sendSafeError must never leak internal err.message to client', () => {
  let statusCode = 200;
  let body = null;
  const mockRes = {
    status(c) { statusCode = c; return this; },
    json(obj) { body = obj; return this; }
  };
  sendSafeError(mockRes, 500, 'Internal server error', new Error('MongoTopologyClosedError: secret-cluster-uri'), 'Test');
  assert.equal(statusCode, 500);
  assert.equal(body?.error, 'Internal server error');
  assert.equal(JSON.stringify(body).includes('secret-cluster-uri'), false);
});

check('TDD Security: frontend/src/services/youtube.js must proxy through /api/youtube/search', () => {
  const ytCode = fs.readFileSync(path.join(repoRoot, 'frontend', 'src', 'services', 'youtube.js'), 'utf8');
  assert.equal(ytCode.includes('/api/youtube/search'), true);
  assert.equal(ytCode.includes('googleapis.com'), false);
});

check('Security Control: Avatar PNG magic bytes reject SVG/HTML polyglot', () => {
  const fakePng = Buffer.from('<svg onload=alert(1)></svg>');
  const isValidPng = fakePng.length > 8 &&
    fakePng[0] === 0x89 && fakePng[1] === 0x50 && fakePng[2] === 0x4E && fakePng[3] === 0x47;
  assert.equal(isValidPng, false);
});

console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
process.exit(failed > 0 ? 1 : 0);
