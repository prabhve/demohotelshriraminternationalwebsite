import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  getFirebaseRuntimeConfig,
  handleAdminAction,
  verifyFirebaseStaffToken,
} from '../server/adminAuthHandler.js';
import type { StaffRole } from '../src/types/admin.js';
import {
  getRolePermissions,
  hasModulePermission,
  VALID_STAFF_ROLES,
  type ProtectedModuleAction,
} from '../src/utils/rbac.js';

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const TEST_PUBLIC_PEM = publicKey.export({ type: 'spki', format: 'pem' }).toString();
const TEST_KID = 'test-firebase-kid-1';

function createSignedFirebaseJwt(overrides: Record<string, unknown> = {}, kid = TEST_KID): string {
  const { projectId } = getFirebaseRuntimeConfig();
  const nowSec = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }), 'utf8').toString(
    'base64url'
  );
  const payload = Buffer.from(
    JSON.stringify({
      aud: projectId,
      iss: `https://securetoken.google.com/${projectId}`,
      sub: 'uid-staff-default',
      user_id: 'uid-staff-default',
      email: 'staff@hotelshriraminternational.com',
      email_verified: true,
      iat: nowSec - 30,
      auth_time: nowSec - 30,
      exp: nowSec + 3600,
      ...overrides,
    }),
    'utf8'
  ).toString('base64url');

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  signer.end();
  const signature = signer.sign(privateKey, 'base64url');
  return `${header}.${payload}.${signature}`;
}

function createMockFirebaseFetch(staffRecords: Record<string, { role: string; active: boolean; email: string }>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith('https://www.googleapis.com/robot/v1/metadata/x509/')) {
      return new Response(JSON.stringify({ [TEST_KID]: TEST_PUBLIC_PEM }), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'cache-control': 'public, max-age=3600',
        },
      });
    }

    const adminMatch = /\/documents\/admins\/([^/?]+)$/.exec(url);
    if (adminMatch) {
      const uid = decodeURIComponent(adminMatch[1]);
      const rec = staffRecords[uid];
      if (!rec) {
        return new Response(JSON.stringify({ error: { code: 404, message: 'Not found' } }), {
          status: 404,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          fields: {
            role: { stringValue: rec.role },
            active: { booleanValue: rec.active },
            email: { stringValue: rec.email },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: 'Unexpected fetch URL in test' }), { status: 404 });
  }) as typeof fetch;
}

test('RBAC fail-closed defaults and 5-role permission boundaries', () => {
  const deniedNull = getRolePermissions(null);
  assert.equal(deniedNull.allowedTabs.length, 0);
  assert.equal(deniedNull.canManageCms, false);
  assert.equal(deniedNull.canManageBookings, false);
  assert.equal(deniedNull.canViewRooms, false);

  const deniedInvalid = getRolePermissions('superhacker' as unknown as StaffRole);
  assert.equal(deniedInvalid.allowedTabs.length, 0);
  assert.equal(hasModulePermission('superhacker' as unknown as StaffRole, 'cms'), false);

  const expectedMatrix: Record<StaffRole, Record<ProtectedModuleAction, boolean>> = {
    owner: {
      overview: true,
      cms: true,
      media: true,
      events: true,
      enquiries: true,
      bookings: true,
      rooms: true,
      room_status: true,
      housekeeping: true,
      payments: true,
      financials: true,
      staff: true,
      settings: true,
      audit: true,
      system: true,
      delete: true,
    },
    manager: {
      overview: true,
      cms: true,
      media: true,
      events: true,
      enquiries: true,
      bookings: true,
      rooms: true,
      room_status: true,
      housekeeping: true,
      payments: true,
      financials: true,
      staff: false,
      settings: false,
      audit: true,
      system: false,
      delete: false,
    },
    reception: {
      overview: true,
      cms: false,
      media: false,
      events: false,
      enquiries: true,
      bookings: true,
      rooms: true,
      room_status: true,
      housekeeping: true,
      payments: true,
      financials: false,
      staff: false,
      settings: false,
      audit: false,
      system: false,
      delete: false,
    },
    housekeeping: {
      overview: true,
      cms: false,
      media: false,
      events: false,
      enquiries: false,
      bookings: false,
      rooms: true,
      room_status: false,
      housekeeping: true,
      payments: false,
      financials: false,
      staff: false,
      settings: false,
      audit: false,
      system: false,
      delete: false,
    },
    editor: {
      overview: true,
      cms: true,
      media: true,
      events: true,
      enquiries: false,
      bookings: false,
      rooms: false,
      room_status: false,
      housekeeping: false,
      payments: false,
      financials: false,
      staff: false,
      settings: false,
      audit: false,
      system: false,
      delete: false,
    },
  };

  for (const role of VALID_STAFF_ROLES) {
    const actions = Object.keys(expectedMatrix[role]) as ProtectedModuleAction[];
    for (const action of actions) {
      assert.equal(
        hasModulePermission(role, action),
        expectedMatrix[role][action],
        `Mismatch for role=${role}, action=${action}`
      );
    }
  }
});

test('Server passcode login, HttpOnly cookie refresh persistence, CSRF check, logout revocation & rate limiting', async () => {
  const prevEmail = process.env.ADMIN_EMAIL;
  const prevPasscode = process.env.ADMIN_PASSCODE;
  const prevSecret = process.env.ADMIN_SESSION_SECRET;
  const prevVercel = process.env.VERCEL;

  process.env.ADMIN_EMAIL = 'prabhve5@gmail.com';
  process.env.ADMIN_PASSCODE = 'test-passcode-98765';
  process.env.ADMIN_SESSION_SECRET = 'test-session-secret-key-minimum-32-chars';
  process.env.VERCEL = '1';

  try {
    // 1. Status never leaks secret
    const statusRes = await handleAdminAction({
      action: 'status',
      method: 'GET',
      body: {},
      clientIp: '10.0.0.1',
    });
    assert.equal(statusRes.statusCode, 200);
    assert.equal(statusRes.body.configured, true);
    assert.equal(statusRes.body.hasEnvPasscode, true);
    assert.equal(statusRes.body.vercelRuntime, true);
    assert.equal(JSON.stringify(statusRes.body).includes('test-passcode-98765'), false);

    // 2. Unauthenticated session/health/authorize/upload rejected with 401
    for (const unauthReq of [
      { action: 'session', method: 'GET', body: {} },
      { action: 'health', method: 'GET', body: {} },
      { action: 'authorize', method: 'POST', body: { action: 'cms' } },
      { action: 'upload', method: 'POST', body: {} },
    ]) {
      const r = await handleAdminAction({ ...unauthReq, clientIp: '10.0.0.2' });
      assert.equal(r.statusCode, 401, `Expected 401 for unauthenticated ${unauthReq.action}`);
    }

    // 3. Bootstrap disabled on Vercel serverless
    const bootstrapRes = await handleAdminAction({
      action: 'bootstrap',
      method: 'POST',
      body: { email: 'prabhve5@gmail.com', password: 'another-password' },
      clientIp: '10.0.0.2',
    });
    assert.equal(bootstrapRes.statusCode, 403);

    // 4. Wrong credentials fail with 401
    const badLogin = await handleAdminAction({
      action: 'login',
      method: 'POST',
      body: { email: 'prabhve5@gmail.com', password: 'wrong-password' },
      clientIp: '10.0.0.3',
    });
    assert.equal(badLogin.statusCode, 401);

    // 5. Valid login returns token + HttpOnly cookie
    const loginRes = await handleAdminAction({
      action: 'login',
      method: 'POST',
      body: { email: 'prabhve5@gmail.com', password: 'test-passcode-98765' },
      isHttps: true,
      clientIp: '10.0.0.4',
    });
    assert.equal(loginRes.statusCode, 200);
    assert.equal(loginRes.body.role, 'owner');
    const token = String(loginRes.body.token || '');
    assert.ok(token.includes('.'));
    const setCookie = loginRes.headers?.['Set-Cookie'] || '';
    assert.ok(setCookie.includes('sri_admin_session='), 'Missing session cookie');
    assert.ok(setCookie.includes('HttpOnly'), 'Missing HttpOnly flag');
    assert.ok(setCookie.includes('Secure'), 'Missing Secure flag for HTTPS');

    const cookiePair = setCookie.split(';')[0];

    // 6. Browser refresh simulation (cookie only, no Authorization header)
    const refreshRes = await handleAdminAction({
      action: 'session',
      method: 'GET',
      body: {},
      cookieHeader: cookiePair,
      clientIp: '10.0.0.4',
    });
    assert.equal(refreshRes.statusCode, 200);
    assert.equal(refreshRes.body.authenticated, true);
    assert.equal(refreshRes.body.role, 'owner');
    assert.equal(refreshRes.body.email, 'prabhve5@gmail.com');

    // 7. Tampered cookie / forged token rejected
    const tamperedSession = await handleAdminAction({
      action: 'session',
      method: 'GET',
      body: {},
      cookieHeader: `${cookiePair}tampered`,
      clientIp: '10.0.0.4',
    });
    assert.equal(tamperedSession.statusCode, 401);

    // 8. Cookie mutation without X-Requested-With or same-origin Origin rejected (CSRF)
    const csrfBlocked = await handleAdminAction({
      action: 'authorize',
      method: 'POST',
      body: { action: 'settings' },
      cookieHeader: cookiePair,
      origin: 'https://evil-attacker.example',
      host: 'demohotelshriraminternationalwebsit.vercel.app',
      clientIp: '10.0.0.4',
    });
    assert.equal(csrfBlocked.statusCode, 403);

    // 9. Logout clears cookie and revokes token nonce
    const logoutRes = await handleAdminAction({
      action: 'logout',
      method: 'POST',
      body: {},
      cookieHeader: cookiePair,
      xRequestedWith: 'XMLHttpRequest',
      isHttps: true,
      clientIp: '10.0.0.4',
    });
    assert.equal(logoutRes.statusCode, 200);
    assert.ok((logoutRes.headers?.['Set-Cookie'] || '').includes('Max-Age=0'));

    // 10. Post-logout replay of cookie OR bearer token is rejected
    const postLogoutCookie = await handleAdminAction({
      action: 'session',
      method: 'GET',
      body: {},
      cookieHeader: cookiePair,
      clientIp: '10.0.0.4',
    });
    assert.equal(postLogoutCookie.statusCode, 401);

    const postLogoutBearer = await handleAdminAction({
      action: 'session',
      method: 'GET',
      body: {},
      authHeader: `Bearer ${token}`,
      clientIp: '10.0.0.4',
    });
    assert.equal(postLogoutBearer.statusCode, 401);

    // 11. Brute-force rate limiting triggers 429 after 12 failed attempts
    for (let i = 0; i < 12; i += 1) {
      const attempt = await handleAdminAction({
        action: 'login',
        method: 'POST',
        body: { email: 'prabhve5@gmail.com', password: 'bad' },
        clientIp: '10.0.0.99',
      });
      assert.equal(attempt.statusCode, 401);
    }
    const rateLimited = await handleAdminAction({
      action: 'login',
      method: 'POST',
      body: { email: 'prabhve5@gmail.com', password: 'test-passcode-98765' },
      clientIp: '10.0.0.99',
    });
    assert.equal(rateLimited.statusCode, 429);
  } finally {
    if (prevEmail === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = prevEmail;
    if (prevPasscode === undefined) delete process.env.ADMIN_PASSCODE;
    else process.env.ADMIN_PASSCODE = prevPasscode;
    if (prevSecret === undefined) delete process.env.ADMIN_SESSION_SECRET;
    else process.env.ADMIN_SESSION_SECRET = prevSecret;
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
  }
});

test('Firebase ID token verification & server-side enforcement across all 5 roles', async () => {
  const prevVercel = process.env.VERCEL;
  process.env.VERCEL = '1';

  const mockFetch = createMockFirebaseFetch({
    'uid-manager': { role: 'manager', active: true, email: 'manager@hotel.com' },
    'uid-reception': { role: 'reception', active: true, email: 'reception@hotel.com' },
    'uid-housekeeping': { role: 'housekeeping', active: true, email: 'hk@hotel.com' },
    'uid-editor': { role: 'editor', active: true, email: 'editor@hotel.com' },
    'uid-inactive': { role: 'manager', active: false, email: 'inactive@hotel.com' },
    'uid-mismatch': { role: 'owner', active: true, email: 'someone-else@hotel.com' },
  });

  try {
    // Token edge cases & spoofing attempts
    const expiredJwt = createSignedFirebaseJwt({ exp: Math.floor(Date.now() / 1000) - 10 });
    assert.equal((await verifyFirebaseStaffToken(expiredJwt, { fetchFn: mockFetch })).statusCode, 401);

    const wrongAudJwt = createSignedFirebaseJwt({ aud: 'other-firebase-project' });
    assert.equal((await verifyFirebaseStaffToken(wrongAudJwt, { fetchFn: mockFetch })).statusCode, 401);

    const tamperedJwt = `${createSignedFirebaseJwt().slice(0, -4)}AAAA`;
    assert.equal((await verifyFirebaseStaffToken(tamperedJwt, { fetchFn: mockFetch })).statusCode, 401);

    const unverifiedEmailJwt = createSignedFirebaseJwt({
      sub: 'uid-manager',
      email: 'manager@hotel.com',
      email_verified: false,
    });
    assert.equal(
      (await verifyFirebaseStaffToken(unverifiedEmailJwt, { fetchFn: mockFetch })).statusCode,
      403
    );

    const unlinkedUserJwt = createSignedFirebaseJwt({
      sub: 'uid-random-guest',
      email: 'guest@gmail.com',
      email_verified: true,
    });
    assert.equal(
      (await verifyFirebaseStaffToken(unlinkedUserJwt, { fetchFn: mockFetch })).statusCode,
      403
    );

    const inactiveJwt = createSignedFirebaseJwt({
      sub: 'uid-inactive',
      email: 'inactive@hotel.com',
      email_verified: true,
    });
    assert.equal((await verifyFirebaseStaffToken(inactiveJwt, { fetchFn: mockFetch })).statusCode, 403);

    const emailMismatchJwt = createSignedFirebaseJwt({
      sub: 'uid-mismatch',
      email: 'spoof@hotel.com',
      email_verified: true,
    });
    assert.equal(
      (await verifyFirebaseStaffToken(emailMismatchJwt, { fetchFn: mockFetch })).statusCode,
      403
    );

    // Role token generation (note: client claim 'role' in JWT is ignored even if injected)
    const tokensByRole: Record<StaffRole, string> = {
      owner: createSignedFirebaseJwt({
        sub: 'uid-owner',
        email: 'prabhve5@gmail.com',
        role: 'editor', // ignored server-side
      }),
      manager: createSignedFirebaseJwt({
        sub: 'uid-manager',
        email: 'manager@hotel.com',
        role: 'owner', // privilege escalation attempt ignored server-side
      }),
      reception: createSignedFirebaseJwt({
        sub: 'uid-reception',
        email: 'reception@hotel.com',
        role: 'owner', // privilege escalation attempt ignored server-side
      }),
      housekeeping: createSignedFirebaseJwt({
        sub: 'uid-housekeeping',
        email: 'hk@hotel.com',
        role: 'owner',
      }),
      editor: createSignedFirebaseJwt({
        sub: 'uid-editor',
        email: 'editor@hotel.com',
        role: 'owner',
      }),
    };

    const samplePngDataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

    for (const role of VALID_STAFF_ROLES) {
      const token = tokensByRole[role];

      // 1. /api/admin/session resolves authoritative role
      const sessionRes = await handleAdminAction({
        action: 'session',
        method: 'GET',
        body: {},
        authHeader: `Bearer ${token}`,
        clientIp: '10.0.0.10',
        firebaseDeps: { fetchFn: mockFetch },
      });
      assert.equal(sessionRes.statusCode, 200);
      assert.equal(sessionRes.body.role, role, `Session should enforce server role=${role}`);

      // 2. /api/admin/authorize checks every action
      const allActions: ProtectedModuleAction[] = [
        'overview',
        'cms',
        'media',
        'events',
        'enquiries',
        'bookings',
        'rooms',
        'room_status',
        'housekeeping',
        'payments',
        'financials',
        'staff',
        'settings',
        'audit',
        'system',
        'delete',
      ];
      for (const act of allActions) {
        const authz = await handleAdminAction({
          action: 'authorize',
          method: 'POST',
          body: { action: act },
          authHeader: `Bearer ${token}`,
          clientIp: '10.0.0.10',
          firebaseDeps: { fetchFn: mockFetch },
        });
        const expectedOk = hasModulePermission(role, act);
        assert.equal(
          authz.statusCode,
          expectedOk ? 200 : 403,
          `Authorize failed for role=${role} action=${act}`
        );
      }

      // 3. /api/admin/upload allowed ONLY for owner, manager, editor
      const uploadRes = await handleAdminAction({
        action: 'upload',
        method: 'POST',
        body: { fileName: 'room.png', dataUrl: samplePngDataUrl },
        authHeader: `Bearer ${token}`,
        clientIp: '10.0.0.10',
        firebaseDeps: { fetchFn: mockFetch },
      });
      const canUpload = role === 'owner' || role === 'manager' || role === 'editor';
      assert.equal(
        uploadRes.statusCode,
        canUpload ? 200 : 403,
        `Upload permission mismatch for role=${role}`
      );
      if (canUpload) {
        assert.equal(uploadRes.body.ephemeralFilesystem, true);
      }

      // 4. /api/admin/health exposes diagnostics metadata only to leadership
      const healthRes = await handleAdminAction({
        action: 'health',
        method: 'GET',
        body: {},
        authHeader: `Bearer ${token}`,
        clientIp: '10.0.0.10',
        firebaseDeps: { fetchFn: mockFetch },
      });
      assert.equal(healthRes.statusCode, 200);
      assert.equal(healthRes.body.role, role);
      const expectsEnvMeta = role === 'owner' || role === 'manager';
      assert.equal(healthRes.body.smtpConfigured !== undefined, expectsEnvMeta);
    }
  } finally {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
  }
});

test('Frontend source never exposes hardcoded credentials or client-trusted role fallbacks', () => {
  const gateSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/admin/AdminLoginGate.tsx'),
    'utf8'
  );
  const adminPageSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/AdminPage.tsx'),
    'utf8'
  );
  const rbacSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/rbac.ts'), 'utf8');

  assert.equal(gateSrc.includes('hotel@12345'), false);
  assert.equal(adminPageSrc.includes('hotel@12345'), false);
  assert.equal(rbacSrc.includes('if (!role) return ROLE_CONFIGS.owner'), false);
  assert.ok(rbacSrc.includes('LEAST_PRIVILEGED_DENIED'));
});
