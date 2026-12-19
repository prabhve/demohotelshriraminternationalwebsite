import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  formatGoogleSignInError,
  getFirebaseAuthErrorCode,
} from '../src/utils/authErrors.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('getFirebaseAuthErrorCode extracts code from Firebase error object and message', () => {
  assert.equal(
    getFirebaseAuthErrorCode({ code: 'auth/unauthorized-domain', message: 'Firebase error' }),
    'auth/unauthorized-domain'
  );
  assert.equal(
    getFirebaseAuthErrorCode(new Error('Firebase: Error (auth/popup-blocked).')),
    'auth/popup-blocked'
  );
  assert.equal(
    getFirebaseAuthErrorCode('Something failed (AUTH/NETWORK-REQUEST-FAILED)'),
    'auth/network-request-failed'
  );
  assert.equal(getFirebaseAuthErrorCode(new Error('Generic error')), '');
  assert.equal(getFirebaseAuthErrorCode(null), '');
});

test('formatGoogleSignInError gives exact domain guidance for auth/unauthorized-domain', () => {
  const details = formatGoogleSignInError(
    { code: 'auth/unauthorized-domain' },
    { hostname: 'hotel-sri.vercel.app', projectId: 'indigo-mile-9j4jh' }
  );
  assert.equal(details.code, 'auth/unauthorized-domain');
  assert.equal(details.hostname, 'hotel-sri.vercel.app');
  assert.match(details.message, /hotel-sri\.vercel\.app/);
  assert.match(details.message, /Authorized domains/);
  assert.match(details.message, /indigo-mile-9j4jh/);
  assert.doesNotMatch(details.message, /Allow browser popups/i);
});

test('formatGoogleSignInError accurately differentiates popup, provider, network, and storage errors', () => {
  const popupBlocked = formatGoogleSignInError({ code: 'auth/popup-blocked' });
  assert.equal(popupBlocked.code, 'auth/popup-blocked');
  assert.match(popupBlocked.message, /blocked the Google sign-in popup/i);

  const popupClosed = formatGoogleSignInError({ code: 'auth/popup-closed-by-user' });
  assert.equal(popupClosed.code, 'auth/popup-closed-by-user');
  assert.match(popupClosed.message, /closed before completion/i);

  const cancelled = formatGoogleSignInError({ code: 'auth/cancelled-popup-request' });
  assert.equal(cancelled.code, 'auth/cancelled-popup-request');
  assert.match(cancelled.message, /already open/i);

  const disabled = formatGoogleSignInError(
    { code: 'auth/operation-not-allowed' },
    { projectId: 'indigo-mile-9j4jh' }
  );
  assert.equal(disabled.code, 'auth/operation-not-allowed');
  assert.match(disabled.message, /Sign-in method/i);
  assert.match(disabled.message, /indigo-mile-9j4jh/);

  const network = formatGoogleSignInError({ code: 'auth/network-request-failed' });
  assert.match(network.message, /Network error/i);

  const storage = formatGoogleSignInError({ code: 'auth/web-storage-unsupported' });
  assert.match(storage.message, /storage or cookies/i);

  const internal = formatGoogleSignInError({ code: 'auth/internal-error' });
  assert.match(internal.message, /internal authentication error/i);
});

test('formatGoogleSignInError fallback never falsely blames browser popups', () => {
  const unknown = formatGoogleSignInError(new Error('Unexpected backend failure'));
  assert.equal(unknown.code, '');
  assert.match(unknown.message, /Unexpected backend failure/);
  assert.doesNotMatch(unknown.message, /Allow browser popups/i);

  const empty = formatGoogleSignInError({});
  assert.match(empty.message, /unexpected authentication error/i);
  assert.doesNotMatch(empty.message, /Allow browser popups/i);
});

test('AdminLoginGate and AdminPage surface formatted Firebase auth errors and headers do not break popups', () => {
  const loginGate = fs.readFileSync(
    path.join(ROOT, 'src/components/admin/AdminLoginGate.tsx'),
    'utf8'
  );
  const adminPage = fs.readFileSync(path.join(ROOT, 'src/pages/AdminPage.tsx'), 'utf8');
  const vercelJson = fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8');
  const serverTs = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf8');

  assert.match(loginGate, /formatGoogleSignInError/);
  assert.doesNotMatch(loginGate, /Google sign-in failed\. Allow browser popups and retry\./);
  assert.match(adminPage, /formatGoogleSignInError/);
  assert.doesNotMatch(adminPage, /Google sign-in popup was closed or blocked by the browser\./);

  assert.doesNotMatch(vercelJson, /Cross-Origin-Opener-Policy["']?\s*[:,]\s*["']same-origin["']/i);
  assert.doesNotMatch(serverTs, /Cross-Origin-Opener-Policy['"]?,\s*['"]same-origin['"]/i);
});
