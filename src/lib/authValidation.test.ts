import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidEmail,
  mapFirebaseAuthError,
  requiresEmailVerification,
  sanitizeRedirectPath,
  validateLoginInput,
  validatePassword,
  validateRegistrationInput,
} from './authValidation.ts';

test('isValidEmail accepts standard formats and rejects malformed addresses', () => {
  assert.equal(isValidEmail('alex@proofspend.io'), true);
  assert.equal(isValidEmail('  finance+team@sub.domain.co.uk  '), true);
  assert.equal(isValidEmail(''), false);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidEmail('missing@tld'), false);
  assert.equal(isValidEmail('space inside@example.com'), false);
});

test('validatePassword enforces 8+ chars, uppercase, lowercase, and numeric digit', () => {
  const empty = validatePassword('');
  assert.equal(empty.valid, false);
  assert.equal(empty.score, 0);

  const short = validatePassword('Ab1');
  assert.equal(short.valid, false);
  assert.equal(short.minLength, false);

  const missingUpper = validatePassword('password123');
  assert.equal(missingUpper.valid, false);
  assert.equal(missingUpper.hasUpper, false);
  assert.equal(missingUpper.score, 3);

  const strong = validatePassword('ProofSpend2026');
  assert.equal(strong.valid, true);
  assert.equal(strong.score, 4);
  assert.equal(strong.error, undefined);
});

test('validateLoginInput reports inline field errors for empty or invalid credentials', () => {
  const bothEmpty = validateLoginInput('', '');
  assert.ok(bothEmpty.email);
  assert.ok(bothEmpty.password);

  const badEmail = validateLoginInput('invalid-email', 'Secret123');
  assert.ok(badEmail.email);
  assert.equal(badEmail.password, undefined);

  const valid = validateLoginInput('user@company.com', 'any-non-empty');
  assert.deepEqual(valid, {});
});

test('validateRegistrationInput validates full name, email, password match, and terms', () => {
  const invalid = validateRegistrationInput({
    fullName: 'A',
    email: 'bad',
    password: 'weak',
    confirmPassword: 'different',
    termsAccepted: false,
  });
  assert.ok(invalid.fullName);
  assert.ok(invalid.email);
  assert.ok(invalid.password);
  assert.ok(invalid.confirmPassword);
  assert.ok(invalid.terms);

  const valid = validateRegistrationInput({
    fullName: 'Alex Rivera',
    email: 'alex@company.com',
    password: 'StrongPassword1',
    confirmPassword: 'StrongPassword1',
    termsAccepted: true,
  });
  assert.deepEqual(valid, {});
});

test('sanitizeRedirectPath allows safe protected paths and blocks open redirects & auth loops', () => {
  assert.equal(sanitizeRedirectPath('/dashboard'), '/dashboard');
  assert.equal(sanitizeRedirectPath('/settings'), '/settings');
  assert.equal(sanitizeRedirectPath('/dashboard?tab=flagged'), '/dashboard?tab=flagged');

  // Open redirects & dangerous schemes must fall back safely
  assert.equal(sanitizeRedirectPath('https://evil.example/steal'), '/dashboard');
  assert.equal(sanitizeRedirectPath('//evil.example/path'), '/dashboard');
  assert.equal(sanitizeRedirectPath('javascript:alert(1)'), '/dashboard');
  assert.equal(sanitizeRedirectPath('/\\evil.example'), '/dashboard');

  // Auth route loops & unknown routes fall back to /dashboard
  assert.equal(sanitizeRedirectPath('/login'), '/dashboard');
  assert.equal(sanitizeRedirectPath('/register'), '/dashboard');
  assert.equal(sanitizeRedirectPath('/verify-email'), '/dashboard');
  assert.equal(sanitizeRedirectPath('/unknown-route'), '/dashboard');
  assert.equal(sanitizeRedirectPath(null), '/dashboard');
});

test('requiresEmailVerification gates unverified email/password users while exempting Google OAuth', () => {
  assert.equal(requiresEmailVerification(null), false);

  assert.equal(
    requiresEmailVerification({
      emailVerified: false,
      providerData: [{ providerId: 'password' }],
    }),
    true
  );

  assert.equal(
    requiresEmailVerification({
      emailVerified: true,
      providerData: [{ providerId: 'password' }],
    }),
    false
  );

  assert.equal(
    requiresEmailVerification({
      emailVerified: false,
      providerData: [{ providerId: 'google.com' }],
    }),
    false
  );
});

test('mapFirebaseAuthError produces safe, user-friendly messages without leaking raw internals', () => {
  const codes = [
    'auth/invalid-email',
    'auth/wrong-password',
    'auth/user-not-found',
    'auth/invalid-credential',
    'auth/email-already-in-use',
    'auth/weak-password',
    'auth/network-request-failed',
    'auth/popup-closed-by-user',
    'auth/popup-blocked',
    'auth/user-disabled',
    'auth/too-many-requests',
    'auth/user-token-expired',
    'auth/operation-not-allowed',
    'auth/unauthorized-domain',
  ];

  for (const code of codes) {
    const mapped = mapFirebaseAuthError({ code, message: 'Firebase: raw internal stack' });
    assert.equal(mapped.code, code);
    assert.ok(mapped.message.length > 15);
    assert.equal(mapped.message.includes('Firebase: raw internal'), false);
  }

  const popupBlocked = mapFirebaseAuthError({ code: 'auth/popup-blocked' });
  assert.equal(popupBlocked.isPopupBlocked, true);

  const disabledProvider = mapFirebaseAuthError({ code: 'auth/operation-not-allowed' });
  assert.equal(disabledProvider.isProviderDisabled, true);

  const unknown = mapFirebaseAuthError(new Error('sensitive internal trace'));
  assert.equal(unknown.code, 'auth/unknown');
  assert.equal(unknown.message.includes('sensitive internal trace'), false);
});
