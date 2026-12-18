import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { StaffRole } from '../src/types/admin.js';
import {
  getRolePermissions,
  hasModulePermission,
  isValidStaffRole,
  type ProtectedModuleAction,
  type RolePermissions,
} from '../src/utils/rbac.js';

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32).toString('hex');
const CREDENTIALS_DIR = path.resolve(process.cwd(), '.data');
const CREDENTIALS_FILE = path.resolve(CREDENTIALS_DIR, 'admin-credentials.json');
const UPLOADS_DIR = path.resolve(process.cwd(), 'public/assets/uploads');

const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 12;
const loginBuckets = new Map<string, { count: number; resetAt: number }>();
const revokedSessionNonces = new Set<string>();

let memoryCredentialRecord: StoredCredentialRecord | null = null;
let cachedFirebaseConfig: { projectId: string; firestoreDatabaseId: string } | null = null;
let cachedGoogleCerts: { certs: Record<string, string>; expiresAtMs: number } | null = null;

interface StoredCredentialRecord {
  email: string;
  salt: string;
  hash: string;
  createdAt: string;
}

export interface AdminHandlerResponse {
  statusCode: number;
  body: Record<string, unknown>;
  headers?: Record<string, string>;
}

export interface VerifiedStaffSession {
  valid: boolean;
  statusCode: number;
  authMethod?: 'firebase_id_token' | 'server_passcode';
  authenticatedViaCookie?: boolean;
  email?: string;
  uid?: string;
  role?: StaffRole;
  permissions?: RolePermissions;
  expiresAt?: string;
  nonce?: string;
  error?: string;
}

export interface FirebaseVerificationDeps {
  fetchFn?: typeof fetch;
  nowMs?: () => number;
}

function isVercelRuntime(): boolean {
  return Boolean(process.env.VERCEL);
}

export function verifyImageMagicBytes(ext: string, buffer: Buffer): boolean {
  if (!Buffer.isBuffer(buffer) || buffer.length < 16) return false;
  const normalized = ext.toLowerCase();
  if (normalized === 'jpg' || normalized === 'jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (normalized === 'png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (normalized === 'webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export function getFirebaseRuntimeConfig(): {
  projectId: string;
  firestoreDatabaseId: string;
} {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;

  let projectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  let firestoreDatabaseId = (process.env.FIRESTORE_DATABASE_ID || '(default)').trim();

  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      if (parsed.projectId) projectId = parsed.projectId.trim();
      if (parsed.firestoreDatabaseId) {
        firestoreDatabaseId = parsed.firestoreDatabaseId.trim();
      }
    }
  } catch {
    // Fall back to env config
  }

  cachedFirebaseConfig = { projectId, firestoreDatabaseId };
  return cachedFirebaseConfig;
}

function getConfiguredAdminEmail(): string {
  return (process.env.ADMIN_EMAIL || 'prabhve5@gmail.com').trim().toLowerCase();
}

function getConfiguredPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

/**
 * Derive a cold-start-stable HMAC signing secret for serverless functions
 * whenever ADMIN_SESSION_SECRET is omitted but ADMIN_PASSCODE is configured.
 * If neither is set, falls back to per-process random entropy.
 */
function getSessionSecret(): string {
  const explicitSecret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (explicitSecret && explicitSecret.length >= 16) {
    return explicitSecret;
  }
  const passcode = getConfiguredPasscode();
  const adminEmail = getConfiguredAdminEmail();
  if (passcode.length > 0) {
    return crypto
      .createHmac('sha256', 'sri-admin-serverless-signing-key-v1')
      .update(`${adminEmail}|${passcode}`)
      .digest('hex');
  }
  return EPHEMERAL_FALLBACK_KEY;
}

function checkRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const bucket = loginBuckets.get(clientKey);
  if (!bucket || now > bucket.resetAt) {
    loginBuckets.set(clientKey, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    return true;
  }
  if (bucket.count >= LOGIN_MAX_ATTEMPTS) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function readStoredCredential(): StoredCredentialRecord | null {
  // Never depend on temporary Vercel filesystem storage
  if (isVercelRuntime()) return null;
  if (memoryCredentialRecord) return memoryCredentialRecord;
  try {
    if (!fs.existsSync(CREDENTIALS_FILE)) return null;
    const raw = fs.readFileSync(CREDENTIALS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredCredentialRecord>;
    if (
      typeof parsed.email === 'string' &&
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string'
    ) {
      memoryCredentialRecord = {
        email: parsed.email.toLowerCase(),
        salt: parsed.salt,
        hash: parsed.hash,
        createdAt:
          typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
      };
      return memoryCredentialRecord;
    }
  } catch {
    return null;
  }
  return null;
}

function saveStoredCredential(record: StoredCredentialRecord): boolean {
  if (isVercelRuntime()) return false;
  memoryCredentialRecord = record;
  try {
    fs.mkdirSync(CREDENTIALS_DIR, { recursive: true });
    if (fs.existsSync(CREDENTIALS_FILE)) {
      return false;
    }
    fs.writeFileSync(CREDENTIALS_FILE, JSON.stringify(record, null, 2), {
      encoding: 'utf8',
      flag: 'wx',
    });
    return true;
  } catch {
    return true;
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(email: string): { token: string; expiresAt: string; nonce: string } {
  const expMs = Date.now() + 12 * 60 * 60 * 1000;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = Buffer.from(
    JSON.stringify({ email, role: 'owner', exp: expMs, nonce }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresAt: new Date(expMs).toISOString(),
    nonce,
  };
}

function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function buildSessionCookie(token: string, isHttps: boolean, maxAgeSec = 43200): string {
  const safeVal = encodeURIComponent(token);
  const parts = [`sri_admin_session=${safeVal}`, 'Path=/', `Max-Age=${maxAgeSec}`, 'HttpOnly'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

function markNonceRevoked(nonce: string | undefined) {
  if (!nonce) return;
  if (revokedSessionNonces.size > 5000) {
    const first = revokedSessionNonces.values().next().value;
    if (first) revokedSessionNonces.delete(first);
  }
  revokedSessionNonces.add(nonce);
}

export function verifySessionToken(rawTokenOrHeader: string | undefined): {
  valid: boolean;
  email?: string;
  expiresAt?: string;
  nonce?: string;
} {
  if (!rawTokenOrHeader) return { valid: false };
  const token = rawTokenOrHeader.startsWith('Bearer ')
    ? rawTokenOrHeader.slice('Bearer '.length).trim()
    : rawTokenOrHeader.trim();

  // Distinguish custom 2-part HMAC token from 3-part Firebase JWT
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false };
  }

  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');

  if (!safeEqualStrings(sig, expectedSig)) {
    return { valid: false };
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as { email?: string; exp?: number; nonce?: string };
    if (
      typeof decoded.email !== 'string' ||
      typeof decoded.exp !== 'number' ||
      Date.now() > decoded.exp
    ) {
      return { valid: false };
    }
    if (decoded.nonce && revokedSessionNonces.has(decoded.nonce)) {
      return { valid: false };
    }
    if (decoded.email.trim().toLowerCase() !== getConfiguredAdminEmail()) {
      return { valid: false };
    }
    return {
      valid: true,
      email: decoded.email.trim().toLowerCase(),
      expiresAt: new Date(decoded.exp).toISOString(),
      nonce: decoded.nonce,
    };
  } catch {
    return { valid: false };
  }
}

async function fetchGooglePublicCerts(
  fetchFn: typeof fetch,
  nowMs: number
): Promise<Record<string, string>> {
  if (cachedGoogleCerts && nowMs < cachedGoogleCerts.expiresAtMs) {
    return cachedGoogleCerts.certs;
  }

  const resp = await fetchFn(GOOGLE_SECURETOKEN_CERTS_URL);
  if (!resp.ok) {
    throw new Error(`Unable to fetch Firebase public verification certificates (${resp.status}).`);
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;
  cachedGoogleCerts = { certs, expiresAtMs: nowMs + ttlMs };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as T;
}

interface FirebaseJwtPayload {
  aud?: string;
  iss?: string;
  sub?: string;
  user_id?: string;
  email?: string;
  email_verified?: boolean;
  exp?: number;
  iat?: number;
  auth_time?: number;
}

/**
 * Cryptographically verifies a Firebase Auth ID token against Google's official X.509 certificates
 * (requires zero IAM / service account keys) and resolves the caller's authoritative role
 * server-side from Firestore `/admins/{uid}` (or primary owner config).
 */
export async function verifyFirebaseStaffToken(
  idToken: string,
  deps: FirebaseVerificationDeps = {}
): Promise<VerifiedStaffSession> {
  const fetchFn = deps.fetchFn || fetch;
  const nowMs = (deps.nowMs || Date.now)();
  const nowSec = Math.floor(nowMs / 1000);
  const { projectId, firestoreDatabaseId } = getFirebaseRuntimeConfig();

  if (!projectId) {
    return { valid: false, statusCode: 500, error: 'Firebase project ID is not configured.' };
  }

  const segments = idToken.split('.');
  if (segments.length !== 3 || !segments[0] || !segments[1] || !segments[2]) {
    return { valid: false, statusCode: 401, error: 'Invalid Firebase token format.' };
  }

  const [headerB64, payloadB64, sigB64] = segments;
  let header: { alg?: string; kid?: string };
  let payload: FirebaseJwtPayload;
  try {
    header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
    payload = decodeBase64UrlJson<FirebaseJwtPayload>(payloadB64);
  } catch {
    return { valid: false, statusCode: 401, error: 'Malformed Firebase ID token.' };
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return { valid: false, statusCode: 401, error: 'Unsupported Firebase token algorithm.' };
  }

  let certs: Record<string, string>;
  try {
    certs = await fetchGooglePublicCerts(fetchFn, nowMs);
  } catch {
    return {
      valid: false,
      statusCode: 503,
      error: 'Unable to validate Firebase signing certificates right now.',
    };
  }

  const pem = certs[header.kid];
  if (!pem) {
    return { valid: false, statusCode: 401, error: 'Unknown Firebase token key ID.' };
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureOk = verifier.verify(pem, sigB64, 'base64url');
  if (!signatureOk) {
    return { valid: false, statusCode: 401, error: 'Invalid Firebase ID token signature.' };
  }

  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const uid = (payload.sub || payload.user_id || '').trim();
  if (
    payload.aud !== projectId ||
    payload.iss !== expectedIssuer ||
    !uid ||
    uid.length > 128 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300 ||
    (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300)
  ) {
    return { valid: false, statusCode: 401, error: 'Firebase ID token expired or mismatched.' };
  }

  const email = (payload.email || '').trim().toLowerCase();
  if (!email || payload.email_verified !== true) {
    return {
      valid: false,
      statusCode: 403,
      error: 'Verified email address is required for admin access.',
    };
  }

  const expiresAt = new Date(payload.exp * 1000).toISOString();

  // Primary owner account with verified email
  if (email === getConfiguredAdminEmail()) {
    return {
      valid: true,
      statusCode: 200,
      authMethod: 'firebase_id_token',
      email,
      uid,
      role: 'owner',
      permissions: getRolePermissions('owner'),
      expiresAt,
    };
  }

  // Resolve authoritative staff role directly from Firestore `/admins/{uid}` using caller's verified token
  const dbPath = encodeURIComponent(firestoreDatabaseId || '(default)');
  const uidPath = encodeURIComponent(uid);
  const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${dbPath}/documents/admins/${uidPath}`;

  try {
    const docResp = await fetchFn(firestoreUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (docResp.status === 404 || docResp.status === 403) {
      return {
        valid: false,
        statusCode: 403,
        error: `Account ${email} does not have an active staff role assignment.`,
      };
    }
    if (!docResp.ok) {
      return {
        valid: false,
        statusCode: 503,
        error: 'Unable to verify staff role with database.',
      };
    }

    const docJson = (await docResp.json()) as {
      fields?: {
        active?: { booleanValue?: boolean };
        role?: { stringValue?: string };
        email?: { stringValue?: string };
      };
    };

    const isActive = docJson.fields?.active?.booleanValue === true;
    const rawRole = docJson.fields?.role?.stringValue;
    const recordEmail = (docJson.fields?.email?.stringValue || '').trim().toLowerCase();

    if (!isActive || !isValidStaffRole(rawRole) || (recordEmail && recordEmail !== email)) {
      return {
        valid: false,
        statusCode: 403,
        error: `Staff access for ${email} is inactive or unverified.`,
      };
    }

    return {
      valid: true,
      statusCode: 200,
      authMethod: 'firebase_id_token',
      email,
      uid,
      role: rawRole,
      permissions: getRolePermissions(rawRole),
      expiresAt,
    };
  } catch {
    return {
      valid: false,
      statusCode: 503,
      error: 'Unable to query staff role assignment from database.',
    };
  }
}

export async function resolveCallerSession(options: {
  authHeader?: string;
  cookieHeader?: string;
  firebaseDeps?: FirebaseVerificationDeps;
}): Promise<VerifiedStaffSession> {
  const { authHeader, cookieHeader, firebaseDeps } = options;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : '';

  if (bearerToken) {
    // 3-segment JWT => Firebase Auth ID Token
    if (bearerToken.split('.').length === 3) {
      return verifyFirebaseStaffToken(bearerToken, firebaseDeps);
    }
    // 2-segment HMAC => Owner Server Session Token
    const hmacCheck = verifySessionToken(bearerToken);
    if (!hmacCheck.valid || !hmacCheck.email) {
      return { valid: false, statusCode: 401, error: 'Session token is expired or invalid.' };
    }
    return {
      valid: true,
      statusCode: 200,
      authMethod: 'server_passcode',
      authenticatedViaCookie: false,
      email: hmacCheck.email,
      role: 'owner',
      permissions: getRolePermissions('owner'),
      expiresAt: hmacCheck.expiresAt,
      nonce: hmacCheck.nonce,
    };
  }

  const cookies = parseCookieHeader(cookieHeader);
  const cookieToken = cookies.sri_admin_session;
  if (cookieToken) {
    const hmacCheck = verifySessionToken(cookieToken);
    if (!hmacCheck.valid || !hmacCheck.email) {
      return { valid: false, statusCode: 401, error: 'Session cookie is expired or invalid.' };
    }
    return {
      valid: true,
      statusCode: 200,
      authMethod: 'server_passcode',
      authenticatedViaCookie: true,
      email: hmacCheck.email,
      role: 'owner',
      permissions: getRolePermissions('owner'),
      expiresAt: hmacCheck.expiresAt,
      nonce: hmacCheck.nonce,
    };
  }

  return { valid: false, statusCode: 401, error: 'Admin authentication required.' };
}

function isCsrfSafeForCookieMutation(options: {
  origin?: string;
  host?: string;
  xRequestedWith?: string;
}): boolean {
  if (options.xRequestedWith && options.xRequestedWith.trim().length > 0) {
    return true;
  }
  if (options.origin && options.host) {
    try {
      const originHost = new URL(options.origin).host.toLowerCase();
      return originHost === options.host.trim().toLowerCase();
    } catch {
      return false;
    }
  }
  return false;
}

export async function handleAdminAction(options: {
  action: string;
  method: string;
  body: unknown;
  authHeader?: string;
  cookieHeader?: string;
  origin?: string;
  host?: string;
  xRequestedWith?: string;
  isHttps?: boolean;
  clientIp: string;
  firebaseDeps?: FirebaseVerificationDeps;
}): Promise<AdminHandlerResponse> {
  const {
    action,
    method,
    body,
    authHeader,
    cookieHeader,
    origin,
    host,
    xRequestedWith,
    isHttps = Boolean(process.env.VERCEL),
    clientIp,
    firebaseDeps,
  } = options;

  const adminEmail = getConfiguredAdminEmail();
  const envPasscode = getConfiguredPasscode();
  const stored = readStoredCredential();
  const vercelMode = isVercelRuntime();

  if (action === 'status' && method === 'GET') {
    const hasEnvPasscode = envPasscode.length > 0;
    const hasClaimedHash = stored !== null;
    const sessionSecretConfigured = Boolean(process.env.ADMIN_SESSION_SECRET?.trim()) || hasEnvPasscode;
    return {
      statusCode: 200,
      body: {
        ok: true,
        adminEmail,
        hasEnvPasscode,
        sessionSecretConfigured,
        vercelRuntime: vercelMode,
        passcodeConfigured: hasEnvPasscode || (!vercelMode && hasClaimedHash),
        configured: hasEnvPasscode || (!vercelMode && hasClaimedHash),
        needsBootstrap: !vercelMode && !hasEnvPasscode && !hasClaimedHash,
      },
    };
  }

  if (action === 'bootstrap' && method === 'POST') {
    if (vercelMode) {
      return {
        statusCode: 403,
        body: {
          ok: false,
          error:
            'Local passcode bootstrap is disabled on serverless Vercel deployments. Configure ADMIN_PASSCODE in Environment Variables or use Google Sign-In.',
        },
      };
    }
    if (envPasscode.length > 0 || readStoredCredential() !== null) {
      return {
        statusCode: 409,
        body: { ok: false, error: 'Admin password has already been configured.' },
      };
    }
    const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input.password === 'string' ? input.password : '';

    if (email !== adminEmail) {
      return {
        statusCode: 403,
        body: { ok: false, error: `Admin setup is restricted to ${adminEmail}.` },
      };
    }
    if (password.length < 6 || password.length > 128) {
      return {
        statusCode: 400,
        body: { ok: false, error: 'Password must be between 6 and 128 characters.' },
      };
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(password, salt);
    const created = saveStoredCredential({
      email,
      salt,
      hash,
      createdAt: new Date().toISOString(),
    });
    if (!created) {
      return {
        statusCode: 409,
        body: { ok: false, error: 'Admin credentials are already locked.' },
      };
    }

    const session = signSessionToken(email);
    return {
      statusCode: 200,
      headers: {
        'Set-Cookie': buildSessionCookie(session.token, isHttps),
      },
      body: {
        ok: true,
        email,
        role: 'owner',
        permissions: getRolePermissions('owner'),
        authMethod: 'server_passcode',
        token: session.token,
        expiresAt: session.expiresAt,
      },
    };
  }

  if (action === 'login' && method === 'POST') {
    if (!checkRateLimit(clientIp || 'unknown')) {
      return {
        statusCode: 429,
        body: { ok: false, error: 'Too many login attempts. Please wait a few minutes.' },
      };
    }

    const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input.password === 'string' ? input.password : '';

    if (!email || !password) {
      return {
        statusCode: 400,
        body: { ok: false, error: 'Email and password are required.' },
      };
    }

    if (email !== adminEmail) {
      return {
        statusCode: 401,
        body: { ok: false, error: 'Invalid admin email or password.' },
      };
    }

    if (envPasscode.length > 0) {
      const salt = 'sri-env-verify-salt';
      const candidateHash = hashPassword(password, salt);
      const expectedHash = hashPassword(envPasscode, salt);
      if (!safeEqualStrings(candidateHash, expectedHash)) {
        return {
          statusCode: 401,
          body: { ok: false, error: 'Invalid admin email or password.' },
        };
      }
      const session = signSessionToken(email);
      return {
        statusCode: 200,
        headers: {
          'Set-Cookie': buildSessionCookie(session.token, isHttps),
        },
        body: {
          ok: true,
          email,
          role: 'owner',
          permissions: getRolePermissions('owner'),
          authMethod: 'server_passcode',
          token: session.token,
          expiresAt: session.expiresAt,
        },
      };
    }

    if (vercelMode) {
      return {
        statusCode: 503,
        body: {
          ok: false,
          error:
            'Server passcode login is not configured on Vercel (ADMIN_PASSCODE env var missing). Use Google Sign-In below.',
        },
      };
    }

    if (!stored) {
      return {
        statusCode: 428,
        body: {
          ok: false,
          needsBootstrap: true,
          error: 'First-time setup required before signing in with password.',
        },
      };
    }

    const candidateHash = hashPassword(password, stored.salt);
    if (!safeEqualStrings(candidateHash, stored.hash)) {
      return {
        statusCode: 401,
        body: { ok: false, error: 'Invalid admin email or password.' },
      };
    }

    const session = signSessionToken(email);
    return {
      statusCode: 200,
      headers: {
        'Set-Cookie': buildSessionCookie(session.token, isHttps),
      },
      body: {
        ok: true,
        email,
        role: 'owner',
        permissions: getRolePermissions('owner'),
        authMethod: 'server_passcode',
        token: session.token,
        expiresAt: session.expiresAt,
      },
    };
  }

  if (action === 'logout' && method === 'POST') {
    const cookies = parseCookieHeader(cookieHeader);
    const cookieToken = cookies.sri_admin_session;
    const bearerCheck = verifySessionToken(authHeader);
    const cookieCheck = verifySessionToken(cookieToken);

    if (
      cookieCheck.valid &&
      !bearerCheck.valid &&
      !isCsrfSafeForCookieMutation({ origin, host, xRequestedWith })
    ) {
      return {
        statusCode: 403,
        body: { ok: false, error: 'Cross-site logout request rejected.' },
      };
    }

    markNonceRevoked(bearerCheck.nonce);
    markNonceRevoked(cookieCheck.nonce);

    return {
      statusCode: 200,
      headers: {
        'Set-Cookie': buildSessionCookie('', isHttps, 0),
      },
      body: { ok: true, loggedOut: true },
    };
  }

  if (action === 'session' && method === 'GET') {
    const session = await resolveCallerSession({ authHeader, cookieHeader, firebaseDeps });
    if (!session.valid || !session.role) {
      return {
        statusCode: session.statusCode,
        body: { ok: false, authenticated: false, error: session.error || 'Unauthorized.' },
      };
    }
    return {
      statusCode: 200,
      body: {
        ok: true,
        authenticated: true,
        authMethod: session.authMethod,
        email: session.email,
        uid: session.uid || null,
        role: session.role,
        permissions: session.permissions,
        expiresAt: session.expiresAt,
      },
    };
  }

  if (action === 'authorize' && method === 'POST') {
    const session = await resolveCallerSession({ authHeader, cookieHeader, firebaseDeps });
    if (!session.valid || !session.role) {
      return {
        statusCode: session.statusCode,
        body: { ok: false, authorized: false, error: session.error || 'Unauthorized.' },
      };
    }

    if (
      session.authenticatedViaCookie &&
      !isCsrfSafeForCookieMutation({ origin, host, xRequestedWith })
    ) {
      return {
        statusCode: 403,
        body: { ok: false, authorized: false, error: 'CSRF check failed.' },
      };
    }

    const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const requestedAction = (
      typeof input.action === 'string' ? input.action.trim() : ''
    ) as ProtectedModuleAction;

    if (!requestedAction) {
      return {
        statusCode: 400,
        body: { ok: false, authorized: false, error: 'Target permission action is required.' },
      };
    }

    const authorized = hasModulePermission(session.role, requestedAction);
    if (!authorized) {
      return {
        statusCode: 403,
        body: {
          ok: false,
          authorized: false,
          role: session.role,
          action: requestedAction,
          error: `Role "${session.role}" is not authorized for "${requestedAction}".`,
        },
      };
    }

    return {
      statusCode: 200,
      body: {
        ok: true,
        authorized: true,
        role: session.role,
        action: requestedAction,
        email: session.email,
      },
    };
  }

  if (action === 'health' && method === 'GET') {
    const session = await resolveCallerSession({ authHeader, cookieHeader, firebaseDeps });
    if (!session.valid || !session.role) {
      return {
        statusCode: session.statusCode,
        body: { ok: false, error: session.error || 'Admin authorization required.' },
      };
    }

    const mem = process.memoryUsage();
    const isLeadership = session.role === 'owner' || session.role === 'manager';

    return {
      statusCode: 200,
      body: {
        ok: true,
        timestamp: new Date().toISOString(),
        runtime: vercelMode ? 'Vercel Serverless' : 'Node Express Server',
        role: session.role,
        authMethod: session.authMethod,
        ephemeralFilesystem: vercelMode,
        nodeVersion: isLeadership ? process.version : 'node',
        uptimeSeconds: isLeadership ? Math.round(process.uptime()) : undefined,
        memoryRssMb: isLeadership ? Math.round(mem.rss / (1024 * 1024)) : undefined,
        smtpConfigured: isLeadership
          ? Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)
          : undefined,
        emailConfigured: isLeadership ? Boolean(process.env.RESEND_API_KEY) : undefined,
        resendConfigured: isLeadership ? Boolean(process.env.RESEND_API_KEY) : undefined,
        googleMapsConfigured: isLeadership ? Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY) : undefined,
        hasEnvPasscode: isLeadership ? envPasscode.length > 0 : undefined,
        adminPasscodeEnvConfigured: isLeadership ? envPasscode.length > 0 : undefined,
        sessionSecretEnvConfigured: isLeadership
          ? Boolean(process.env.ADMIN_SESSION_SECRET?.trim())
          : undefined,
        vercelRuntime: vercelMode,
      },
    };
  }

  if (action === 'upload' && method === 'POST') {
    const session = await resolveCallerSession({ authHeader, cookieHeader, firebaseDeps });
    if (!session.valid || !session.role) {
      return {
        statusCode: session.statusCode,
        body: { ok: false, error: session.error || 'Admin authorization required.' },
      };
    }

    if (
      session.authenticatedViaCookie &&
      !isCsrfSafeForCookieMutation({ origin, host, xRequestedWith })
    ) {
      return {
        statusCode: 403,
        body: { ok: false, error: 'Cross-site upload request rejected.' },
      };
    }

    if (!hasModulePermission(session.role, 'media') && !hasModulePermission(session.role, 'events')) {
      return {
        statusCode: 403,
        body: {
          ok: false,
          error: `Role "${session.role}" is not permitted to upload website media.`,
        },
      };
    }

    const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const fileName = typeof input.fileName === 'string' ? input.fileName : 'hotel-photo.webp';
    const dataUrl = typeof input.dataUrl === 'string' ? input.dataUrl : '';

    const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      return {
        statusCode: 400,
        body: { ok: false, error: 'Only JPEG, PNG, or WebP image uploads are permitted.' },
      };
    }

    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (!verifyImageMagicBytes(ext, buffer)) {
      return {
        statusCode: 400,
        body: {
          ok: false,
          error: 'Uploaded image content does not match the declared JPEG, PNG, or WebP format.',
        },
      };
    }
    if (buffer.length > 1.5 * 1024 * 1024) {
      return {
        statusCode: 413,
        body: { ok: false, error: 'Uploaded image exceeds 1.5 MB limit.' },
      };
    }

    // Never rely on temporary Vercel filesystem storage for persistent uploads
    if (vercelMode) {
      return {
        statusCode: 200,
        body: {
          ok: true,
          ephemeralFilesystem: true,
          byteSize: buffer.length,
        },
      };
    }

    const safeBase =
      fileName
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || 'hotel-image';
    const finalName = `${safeBase}-${Date.now()}-${crypto.randomBytes(2).toString('hex')}.${ext}`;

    try {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      const resolvedPath = path.resolve(UPLOADS_DIR, finalName);
      if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
        return { statusCode: 400, body: { ok: false, error: 'Invalid file destination.' } };
      }
      fs.writeFileSync(resolvedPath, buffer);
      return {
        statusCode: 200,
        body: {
          ok: true,
          url: `/assets/uploads/${finalName}`,
          byteSize: buffer.length,
        },
      };
    } catch {
      return {
        statusCode: 200,
        body: {
          ok: true,
          ephemeralFilesystem: true,
          byteSize: buffer.length,
        },
      };
    }
  }

  return {
    statusCode: 404,
    body: { ok: false, error: 'Unsupported admin action.' },
  };
}
