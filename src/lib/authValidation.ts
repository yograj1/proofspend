/**
 * Pure authentication validation, redirect sanitization, verification gating,
 * and user-friendly Firebase Auth error mapping utilities.
 */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return trimmed.length >= 5 && trimmed.length <= 254 && EMAIL_REGEX.test(trimmed);
}

export interface PasswordPolicyResult {
  valid: boolean;
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  score: number; // 0 to 4
  error?: string;
}

export function validatePassword(password: string): PasswordPolicyResult {
  const minLength = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const score = [minLength, hasUpper, hasLower, hasNumber].filter(Boolean).length;
  const valid = minLength && hasUpper && hasLower && hasNumber;

  let error: string | undefined;
  if (!password) {
    error = 'Password is required.';
  } else if (!minLength) {
    error = 'Password must be at least 8 characters long.';
  } else if (!hasUpper || !hasLower || !hasNumber) {
    error = 'Password must include uppercase, lowercase, and at least one number.';
  }

  return { valid, minLength, hasUpper, hasLower, hasNumber, score, error };
}

export interface LoginValidationErrors {
  email?: string;
  password?: string;
}

export function validateLoginInput(email: string, password: string): LoginValidationErrors {
  const errors: LoginValidationErrors = {};
  if (!email.trim()) {
    errors.email = 'Email address is required.';
  } else if (!isValidEmail(email)) {
    errors.email = 'Enter a valid email address (e.g. name@company.com).';
  }
  if (!password) {
    errors.password = 'Password is required.';
  }
  return errors;
}

export interface RegisterValidationErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  terms?: string;
}

export function validateRegistrationInput(input: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  termsAccepted: boolean;
}): RegisterValidationErrors {
  const errors: RegisterValidationErrors = {};
  const trimmedName = input.fullName.trim();

  if (!trimmedName) {
    errors.fullName = 'Full name is required.';
  } else if (trimmedName.length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  } else if (trimmedName.length > 120) {
    errors.fullName = 'Full name cannot exceed 120 characters.';
  }

  if (!input.email.trim()) {
    errors.email = 'Email address is required.';
  } else if (!isValidEmail(input.email)) {
    errors.email = 'Enter a valid email address.';
  }

  const pw = validatePassword(input.password);
  if (!pw.valid) {
    errors.password = pw.error;
  }

  if (!input.confirmPassword) {
    errors.confirmPassword = 'Confirm your password.';
  } else if (input.password !== input.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  if (!input.termsAccepted) {
    errors.terms = 'You must accept the Terms of Service and Privacy Policy to continue.';
  }

  return errors;
}

const AUTH_ROUTES = new Set(['/login', '/register', '/forgot-password', '/verify-email']);
const ALLOWED_PROTECTED_PREFIXES = ['/dashboard', '/workspace', '/reports', '/settings'];

/**
 * Validates and normalizes post-authentication redirect destinations.
 * Blocks protocol-relative URLs, external origins, javascript: schemes, and auth loops.
 */
export function sanitizeRedirectPath(raw: string | null | undefined, fallback = '/dashboard'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  if (/[\r\n\t]/.test(trimmed)) return fallback;

  const pathOnly = trimmed.split('?')[0].split('#')[0];
  if (AUTH_ROUTES.has(pathOnly) || pathOnly === '/') {
    return fallback;
  }

  const isKnownProtected = ALLOWED_PROTECTED_PREFIXES.some(
    (prefix) => pathOnly === prefix || pathOnly.startsWith(`${prefix}/`)
  );
  return isKnownProtected ? trimmed : fallback;
}

/**
 * Determines whether an authenticated Firebase user must verify their email before
 * accessing protected financial routes. Google-authenticated accounts are exempt.
 */
export function requiresEmailVerification(user: {
  emailVerified: boolean;
  providerData?: Array<{ providerId?: string | null }>;
} | null): boolean {
  if (!user) return false;
  if (user.emailVerified) return false;
  const hasGoogleProvider = (user.providerData || []).some(
    (p) => p?.providerId === 'google.com'
  );
  if (hasGoogleProvider) return false;
  return true;
}

export interface MappedAuthError {
  code: string;
  message: string;
  isPopupBlocked?: boolean;
  isProviderDisabled?: boolean;
}

/**
 * Maps Firebase Auth error codes to safe, clear user-facing messages.
 * Never exposes stack traces or internal Firebase details.
 */
export function mapFirebaseAuthError(error: unknown): MappedAuthError {
  const rawCode =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  switch (rawCode) {
    case 'auth/invalid-email':
      return {
        code: rawCode,
        message: 'Please enter a valid email address.',
      };
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      return {
        code: rawCode,
        message: 'Incorrect email address or password. Check your credentials and try again.',
      };
    case 'auth/email-already-in-use':
      return {
        code: rawCode,
        message: 'An account with this email already exists. Try signing in or resetting your password.',
      };
    case 'auth/weak-password':
      return {
        code: rawCode,
        message: 'Password is too weak. Use at least 8 characters with uppercase, lowercase, and numbers.',
      };
    case 'auth/network-request-failed':
      return {
        code: rawCode,
        message: 'Network unavailable. Check your internet connection and try again.',
      };
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return {
        code: rawCode,
        message: 'Google sign-in was cancelled before completion. Click Continue with Google to try again.',
      };
    case 'auth/popup-blocked':
      return {
        code: rawCode,
        message: 'Your browser blocked the Google sign-in popup. Allow popups or use redirect sign-in below.',
        isPopupBlocked: true,
      };
    case 'auth/user-disabled':
      return {
        code: rawCode,
        message: 'This account has been disabled. Contact support if you believe this is an error.',
      };
    case 'auth/too-many-requests':
      return {
        code: rawCode,
        message: 'Too many attempts. Please wait a few minutes before trying again.',
      };
    case 'auth/user-token-expired':
    case 'auth/invalid-user-token':
    case 'auth/requires-recent-login':
      return {
        code: rawCode,
        message: 'Your session expired. Please sign in again to continue.',
      };
    case 'auth/operation-not-allowed':
      return {
        code: rawCode,
        message:
          'Email/Password sign-in is not yet enabled in this Firebase project. Enable it in Firebase Console → Authentication → Sign-in method, or sign in with Google.',
        isProviderDisabled: true,
      };
    case 'auth/unauthorized-domain':
      return {
        code: rawCode,
        message:
          'This domain is not authorized for Google OAuth yet. Add it under Firebase Console → Authentication → Settings → Authorized domains.',
      };
    case 'auth/configuration-missing':
      return {
        code: rawCode,
        message: 'Firebase authentication is not configured. Check your Firebase project configuration.',
      };
    default:
      return {
        code: rawCode || 'auth/unknown',
        message: 'We could not complete your request right now. Please try again.',
      };
  }
}
