export interface GoogleSignInErrorDetails {
  code: string;
  message: string;
  hostname?: string;
}

export interface GoogleSignInErrorContext {
  hostname?: string;
  projectId?: string;
}

const AUTH_CODE_PATTERN = /\b(auth\/[a-z0-9-]+)\b/i;

function sanitizeErrorSnippet(raw: string): string {
  const cleaned = raw
    .replace(/^Firebase:\s*/i, '')
    .replace(/\s*\(auth\/[a-z0-9-]+\)\.?/gi, '')
    .trim();
  if (!cleaned) return '';
  return cleaned.length > 180 ? `${cleaned.slice(0, 177)}...` : cleaned;
}

/**
 * Extracts the Firebase Auth error code (e.g. `auth/unauthorized-domain`)
 * from either `err.code` or an embedded `(auth/...)` message segment.
 */
export function getFirebaseAuthErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string' && code.trim()) {
      return code.trim().toLowerCase();
    }
  }
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : '';
  const match = AUTH_CODE_PATTERN.exec(message);
  return match ? match[1].toLowerCase() : '';
}

/**
 * Maps Firebase Google Sign-In errors to accurate, actionable user-facing
 * guidance without falsely blaming browser popups for domain/config failures.
 */
export function formatGoogleSignInError(
  err: unknown,
  context: GoogleSignInErrorContext = {}
): GoogleSignInErrorDetails {
  const code = getFirebaseAuthErrorCode(err);
  const hostname =
    context.hostname?.trim() ||
    (typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname.trim()
      : '');
  const projectId = context.projectId?.trim() || '';
  const projectHint = projectId ? ` (project: ${projectId})` : '';

  switch (code) {
    case 'auth/unauthorized-domain': {
      const domainLabel = hostname || 'this website domain';
      return {
        code,
        hostname: hostname || undefined,
        message: `This domain (${domainLabel}) is not authorized for Google Sign-In. Add "${domainLabel}" under Firebase Console → Authentication → Settings → Authorized domains${projectHint}, then try again.`,
      };
    }
    case 'auth/popup-blocked':
      return {
        code,
        message:
          'Your browser blocked the Google sign-in popup. Allow popups for this site in the browser address bar and try again.',
      };
    case 'auth/popup-closed-by-user':
      return {
        code,
        message:
          'Google sign-in popup was closed before completion. Please try again.',
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message:
          'Another Google sign-in popup was already open. Close any extra popup and try again.',
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message: `Google Sign-In is disabled for this Firebase project${projectHint}. Enable Google under Firebase Console → Authentication → Sign-in method.`,
      };
    case 'auth/network-request-failed':
      return {
        code,
        message:
          'Network error while contacting Google Sign-In. Check your internet connection, VPN, or browser blocker and retry.',
      };
    case 'auth/web-storage-unsupported':
      return {
        code,
        message:
          'Browser storage or cookies are blocked. Enable cookies for this site or open the app in a standard browser tab.',
      };
    case 'auth/user-disabled':
      return {
        code,
        message:
          'This Google account has been disabled in Firebase Authentication.',
      };
    case 'auth/account-exists-with-different-credential':
      return {
        code,
        message:
          'An account already exists with this email using a different sign-in method.',
      };
    case 'auth/invalid-api-key':
    case 'auth/app-not-authorized':
    case 'auth/invalid-oauth-client-id':
    case 'auth/unauthorized-continue-uri':
      return {
        code,
        message: `Firebase Google Sign-In configuration error${projectHint}. Verify Firebase project settings and authorized domains, then retry.`,
      };
    case 'auth/internal-error':
      return {
        code,
        message:
          'Google Sign-In encountered an internal authentication error. Verify this domain is authorized in Firebase Console and check that browser extensions are not blocking Google sign-in requests.',
      };
    default: {
      const rawMessage =
        err instanceof Error
          ? err.message
          : typeof err === 'string'
            ? err
            : '';
      const snippet = sanitizeErrorSnippet(rawMessage);
      return {
        code,
        message: snippet
          ? `Google sign-in failed: ${snippet}`
          : 'Google sign-in failed due to an unexpected authentication error. Please try again.',
      };
    }
  }
}
