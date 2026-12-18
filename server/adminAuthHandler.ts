import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32).toString('hex');
const CREDENTIALS_DIR = path.resolve(process.cwd(), '.data');
const CREDENTIALS_FILE = path.resolve(CREDENTIALS_DIR, 'admin-credentials.json');
const UPLOADS_DIR = path.resolve(process.cwd(), 'public/assets/uploads');

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 12;
const loginBuckets = new Map<string, { count: number; resetAt: number }>();

let memoryCredentialRecord: StoredCredentialRecord | null = null;

interface StoredCredentialRecord {
  email: string;
  salt: string;
  hash: string;
  createdAt: string;
}

export interface AdminHandlerResponse {
  statusCode: number;
  body: Record<string, unknown>;
}

function getConfiguredAdminEmail(): string {
  return (process.env.ADMIN_EMAIL || 'prabhve5@gmail.com').trim().toLowerCase();
}

function getConfiguredPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

/**
 * Derive a cold-start-stable HMAC signing secret for Vercel Serverless functions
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
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
      };
      return memoryCredentialRecord;
    }
  } catch {
    return null;
  }
  return null;
}

function saveStoredCredential(record: StoredCredentialRecord): boolean {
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

function signSessionToken(email: string): { token: string; expiresAt: string } {
  const expMs = Date.now() + 12 * 60 * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({ email, exp: expMs, nonce: crypto.randomBytes(8).toString('hex') }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresAt: new Date(expMs).toISOString(),
  };
}

export function verifySessionToken(authHeader: string | undefined): {
  valid: boolean;
  email?: string;
  expiresAt?: string;
} {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { valid: false };
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return { valid: false };

  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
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
    ) as { email?: string; exp?: number };
    if (
      typeof decoded.email !== 'string' ||
      typeof decoded.exp !== 'number' ||
      Date.now() > decoded.exp
    ) {
      return { valid: false };
    }
    return {
      valid: true,
      email: decoded.email,
      expiresAt: new Date(decoded.exp).toISOString(),
    };
  } catch {
    return { valid: false };
  }
}

export async function handleAdminAction(options: {
  action: string;
  method: string;
  body: unknown;
  authHeader?: string;
  clientIp: string;
}): Promise<AdminHandlerResponse> {
  const { action, method, body, authHeader, clientIp } = options;
  const adminEmail = getConfiguredAdminEmail();
  const envPasscode = getConfiguredPasscode();
  const stored = readStoredCredential();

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
        configured: hasEnvPasscode || hasClaimedHash,
        needsBootstrap: !hasEnvPasscode && !hasClaimedHash,
      },
    };
  }

  if (action === 'bootstrap' && method === 'POST') {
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
      body: { ok: true, email, ...session },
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
        body: { ok: true, email, ...session },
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
      body: { ok: true, email, ...session },
    };
  }

  if (action === 'session' && method === 'GET') {
    const verified = verifySessionToken(authHeader);
    if (!verified.valid) {
      return { statusCode: 401, body: { ok: false, error: 'Session expired or invalid.' } };
    }
    return {
      statusCode: 200,
      body: { ok: true, email: verified.email, expiresAt: verified.expiresAt },
    };
  }

  if (action === 'health' && method === 'GET') {
    const verified = verifySessionToken(authHeader);
    if (!verified.valid) {
      return { statusCode: 401, body: { ok: false, error: 'Admin authorization required.' } };
    }
    const mem = process.memoryUsage();
    return {
      statusCode: 200,
      body: {
        ok: true,
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
        memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
        nodeVersion: process.version,
        smtpConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS),
        resendConfigured: Boolean(process.env.RESEND_API_KEY),
        googleMapsConfigured: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY),
        adminPasscodeEnvConfigured: envPasscode.length > 0,
        sessionSecretEnvConfigured: Boolean(process.env.ADMIN_SESSION_SECRET?.trim()),
        vercelRuntime: Boolean(process.env.VERCEL),
      },
    };
  }

  if (action === 'upload' && method === 'POST') {
    const verified = verifySessionToken(authHeader);
    if (!verified.valid) {
      return { statusCode: 401, body: { ok: false, error: 'Admin authorization required.' } };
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
    if (buffer.length > 1.5 * 1024 * 1024) {
      return {
        statusCode: 413,
        body: { ok: false, error: 'Uploaded image exceeds 1.5 MB limit.' },
      };
    }

    const safeBase = fileName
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
