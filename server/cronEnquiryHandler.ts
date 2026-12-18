import crypto from 'node:crypto';
import type { EnquiryRecord } from '../src/types/admin.js';
import {
  findAutoCloseEligibleEnquiries,
  type AutoCloseSettings,
} from '../src/services/enquiryLifecycle.js';

export interface CronResponse {
  statusCode: number;
  body: Record<string, unknown>;
}

export function verifyCronBearerSecret(
  authHeader: string | undefined,
  expectedSecret: string | undefined
): boolean {
  if (!expectedSecret || !expectedSecret.trim()) return false;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const provided = authHeader.slice(7).trim();
  const expectedBuf = Buffer.from(expectedSecret.trim(), 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length === 0 || expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export function evaluateStaleEnquiryCandidates(
  enquiries: EnquiryRecord[],
  policy: AutoCloseSettings,
  nowMs = Date.now()
): { eligibleIds: string[]; eligibleRefs: string[] } {
  const eligible = findAutoCloseEligibleEnquiries(enquiries, policy, nowMs);
  return {
    eligibleIds: eligible.map((e) => e.id),
    eligibleRefs: eligible.map((e) => e.reference),
  };
}

export async function handleCloseStaleEnquiriesCron(options: {
  method: string;
  authHeader?: string;
  cronSecret?: string;
  hasAdminCredentials?: boolean;
}): Promise<CronResponse> {
  const method = options.method.toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    return {
      statusCode: 405,
      body: { ok: false, error: 'Method not allowed. Use GET or POST.' },
    };
  }

  const secret = options.cronSecret ?? process.env.CRON_SECRET;
  if (!verifyCronBearerSecret(options.authHeader, secret)) {
    return {
      statusCode: 401,
      body: { ok: false, error: 'Unauthorized cron request.' },
    };
  }

  const adminCredsPresent =
    options.hasAdminCredentials ??
    Boolean(
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() ||
        process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()
    );

  if (!adminCredsPresent) {
    return {
      statusCode: 503,
      body: {
        ok: false,
        code: 'FIREBASE_STARTER_TIER_NO_IAM',
        schedule: '0 20 * * *',
        error:
          'Firebase Admin IAM service-account credentials are not configured on this Spark/Starter project. Automatic closure executes live via authorized Admin sessions (runClientEnquiryAutoClose).',
      },
    };
  }

  return {
    statusCode: 501,
    body: {
      ok: false,
      code: 'ADMIN_SDK_WRITE_NOT_PROVISIONED',
      error:
        'Server-side Firebase Admin SDK package is not installed; install firebase-admin or use authorized Admin Console auto-closure.',
    },
  };
}
