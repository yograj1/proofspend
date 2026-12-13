import React, { useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext.tsx';
import {
  MappedAuthError,
  RegisterValidationErrors,
  sanitizeRedirectPath,
  validatePassword,
  validateRegistrationInput,
} from '../../lib/authValidation.ts';
import { AuthLayout, GoogleLogoIcon } from './AuthLayout.tsx';

interface RegisterPageProps {
  nextPath: string | null;
  onNavigate: (path: string) => void;
}

export const RegisterPage: React.FC<RegisterPageProps> = ({ nextPath, onNavigate }) => {
  const { registerWithEmail, loginWithGoogle, loginWithGoogleRedirect } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<RegisterValidationErrors>({});
  const [authError, setAuthError] = useState<MappedAuthError | null>(null);
  const [submitting, setSubmitting] = useState<'email' | 'google' | null>(null);

  const destination = sanitizeRedirectPath(nextPath, '/dashboard');
  const passwordPolicy = useMemo(() => validatePassword(password), [password]);

  const strengthLabel =
    password.length === 0
      ? ''
      : passwordPolicy.score <= 1
        ? 'Weak'
        : passwordPolicy.score === 2
          ? 'Fair'
          : passwordPolicy.score === 3
            ? 'Almost there'
            : 'Strong';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setAuthError(null);
    const errors = validateRegistrationInput({
      fullName,
      email,
      password,
      confirmPassword,
      termsAccepted,
    });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting('email');
    try {
      const result = await registerWithEmail(fullName, email, password);
      if (!result.ok) {
        setAuthError(result.error || null);
        return;
      }
      onNavigate(`/verify-email?next=${encodeURIComponent(destination)}`);
    } finally {
      setSubmitting(null);
    }
  };

  const handleGoogleSignUp = async () => {
    if (submitting) return;
    setAuthError(null);
    setFieldErrors({});
    setSubmitting('google');
    try {
      const result = await loginWithGoogle(true);
      if (!result.ok) {
        setAuthError(result.error || null);
        return;
      }
      onNavigate(destination);
    } finally {
      setSubmitting(null);
    }
  };

  const handleGoogleRedirectFallback = async () => {
    if (submitting) return;
    setAuthError(null);
    setSubmitting('google');
    try {
      const result = await loginWithGoogleRedirect(true);
      if (!result.ok) {
        setAuthError(result.error || null);
        setSubmitting(null);
      }
    } catch {
      setSubmitting(null);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start reconciling multicurrency receipts in a private, audit-ready workspace."
      footer={
        <span>
          Already have an account?{' '}
          <a
            href="/login"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(nextPath ? `/login?next=${encodeURIComponent(destination)}` : '/login');
            }}
            className="font-label font-medium text-light-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded"
          >
            Sign in
          </a>
        </span>
      }
    >
      {authError && (
        <div
          role="alert"
          className="rounded-md border border-light-error bg-light-error-container/50 px-gutter-md py-gutter-md flex flex-col gap-gutter-sm"
        >
          <div className="flex items-start gap-gutter-sm">
            <span
              className="material-symbols-outlined text-title-lg text-light-error shrink-0 mt-0.5"
              aria-hidden="true"
            >
              error
            </span>
            <p className="text-body-sm text-light-on-error-container">{authError.message}</p>
          </div>
          {authError.isPopupBlocked && (
            <button
              type="button"
              onClick={handleGoogleRedirectFallback}
              disabled={submitting !== null}
              className="self-start inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md"
            >
              Continue with Google redirect
            </button>
          )}
        </div>
      )}

      {/* Google Sign-Up */}
      <button
        type="button"
        onClick={handleGoogleSignUp}
        disabled={submitting !== null}
        className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary font-label text-label-lg transition-colors duration-state-change disabled:opacity-60"
      >
        <GoogleLogoIcon />
        <span>{submitting === 'google' ? 'Connecting to Google...' : 'Continue with Google'}</span>
      </button>

      <div className="flex items-center gap-gutter-md" aria-hidden="true">
        <span className="h-px flex-1 bg-light-outline-variant" />
        <span className="font-label text-label-sm uppercase tracking-wider text-light-outline">
          or register with email
        </span>
        <span className="h-px flex-1 bg-light-outline-variant" />
      </div>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-md">
        {/* Full Name */}
        <div className="flex flex-col gap-gutter-xs">
          <label
            htmlFor="register-name"
            className="font-label text-label-md text-light-on-surface"
          >
            Full name
          </label>
          <input
            id="register-name"
            name="fullName"
            type="text"
            autoComplete="name"
            required
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              if (fieldErrors.fullName) {
                setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
              }
            }}
            aria-invalid={Boolean(fieldErrors.fullName)}
            aria-describedby={fieldErrors.fullName ? 'register-name-error' : undefined}
            placeholder="Alex Rivera"
            disabled={submitting !== null}
            className={`w-full rounded border px-gutter-md py-gutter-sm text-body-md bg-light-surface-container-lowest text-light-on-surface placeholder:text-light-outline focus:outline-none focus:ring-2 focus:ring-light-primary disabled:opacity-60 ${
              fieldErrors.fullName
                ? 'border-light-error focus:border-light-error'
                : 'border-light-outline-variant focus:border-light-primary'
            }`}
          />
          {fieldErrors.fullName && (
            <p id="register-name-error" role="alert" className="text-body-sm text-light-error">
              {fieldErrors.fullName}
            </p>
          )}
        </div>

        {/* Email */}
        <div className="flex flex-col gap-gutter-xs">
          <label
            htmlFor="register-email"
            className="font-label text-label-md text-light-on-surface"
          >
            Work or personal email
          </label>
          <input
            id="register-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? 'register-email-error' : undefined}
            placeholder="alex@company.com"
            disabled={submitting !== null}
            className={`w-full rounded border px-gutter-md py-gutter-sm text-body-md bg-light-surface-container-lowest text-light-on-surface placeholder:text-light-outline focus:outline-none focus:ring-2 focus:ring-light-primary disabled:opacity-60 ${
              fieldErrors.email
                ? 'border-light-error focus:border-light-error'
                : 'border-light-outline-variant focus:border-light-primary'
            }`}
          />
          {fieldErrors.email && (
            <p id="register-email-error" role="alert" className="text-body-sm text-light-error">
              {fieldErrors.email}
            </p>
          )}
        </div>

        {/* Password + Live Policy Checklist */}
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between gap-gutter-sm">
            <label
              htmlFor="register-password"
              className="font-label text-label-md text-light-on-surface"
            >
              Password
            </label>
            {strengthLabel && (
              <span
                className={`font-label text-label-sm ${
                  passwordPolicy.score === 4
                    ? 'text-verified'
                    : passwordPolicy.score >= 2
                      ? 'text-warning'
                      : 'text-light-error'
                }`}
              >
                {strengthLabel}
              </span>
            )}
          </div>
          <div className="relative">
            <input
              id="register-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby="register-password-rules"
              placeholder="At least 8 characters"
              disabled={submitting !== null}
              className={`w-full rounded border pl-gutter-md pr-10 py-gutter-sm text-body-md bg-light-surface-container-lowest text-light-on-surface placeholder:text-light-outline focus:outline-none focus:ring-2 focus:ring-light-primary disabled:opacity-60 ${
                fieldErrors.password
                  ? 'border-light-error focus:border-light-error'
                  : 'border-light-outline-variant focus:border-light-primary'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                {showPassword ? 'visibility_off' : 'visibility'}
              </span>
            </button>
          </div>

          {/* 4-segment strength bar */}
          <div className="grid grid-cols-4 gap-1 pt-0.5" aria-hidden="true">
            {[1, 2, 3, 4].map((step) => (
              <span
                key={step}
                className={`h-1 rounded-full transition-colors ${
                  passwordPolicy.score >= step
                    ? passwordPolicy.score === 4
                      ? 'bg-verified'
                      : passwordPolicy.score >= 2
                        ? 'bg-warning'
                        : 'bg-light-error'
                    : 'bg-light-surface-container-highest'
                }`}
              />
            ))}
          </div>

          <ul
            id="register-password-rules"
            className="grid grid-cols-2 gap-x-gutter-md gap-y-0.5 pt-0.5 text-label-sm"
          >
            <li className={passwordPolicy.minLength ? 'text-verified' : 'text-light-outline'}>
              {passwordPolicy.minLength ? '✓' : '○'} 8+ characters
            </li>
            <li className={passwordPolicy.hasUpper ? 'text-verified' : 'text-light-outline'}>
              {passwordPolicy.hasUpper ? '✓' : '○'} Uppercase letter
            </li>
            <li className={passwordPolicy.hasLower ? 'text-verified' : 'text-light-outline'}>
              {passwordPolicy.hasLower ? '✓' : '○'} Lowercase letter
            </li>
            <li className={passwordPolicy.hasNumber ? 'text-verified' : 'text-light-outline'}>
              {passwordPolicy.hasNumber ? '✓' : '○'} Number (0–9)
            </li>
          </ul>

          {fieldErrors.password && (
            <p role="alert" className="text-body-sm text-light-error">
              {fieldErrors.password}
            </p>
          )}
        </div>

        {/* Confirm Password */}
        <div className="flex flex-col gap-gutter-xs">
          <label
            htmlFor="register-confirm-password"
            className="font-label text-label-md text-light-on-surface"
          >
            Confirm password
          </label>
          <div className="relative">
            <input
              id="register-confirm-password"
              name="confirmPassword"
              type={showConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                }
              }}
              aria-invalid={Boolean(fieldErrors.confirmPassword)}
              aria-describedby={
                fieldErrors.confirmPassword ? 'register-confirm-error' : undefined
              }
              placeholder="Re-enter your password"
              disabled={submitting !== null}
              className={`w-full rounded border pl-gutter-md pr-10 py-gutter-sm text-body-md bg-light-surface-container-lowest text-light-on-surface placeholder:text-light-outline focus:outline-none focus:ring-2 focus:ring-light-primary disabled:opacity-60 ${
                fieldErrors.confirmPassword
                  ? 'border-light-error focus:border-light-error'
                  : 'border-light-outline-variant focus:border-light-primary'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={
                showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
              }
              aria-pressed={showConfirmPassword}
              className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                {showConfirmPassword ? 'visibility_off' : 'visibility'}
              </span>
            </button>
          </div>
          {fieldErrors.confirmPassword && (
            <p id="register-confirm-error" role="alert" className="text-body-sm text-light-error">
              {fieldErrors.confirmPassword}
            </p>
          )}
        </div>

        {/* Terms & Privacy Acceptance */}
        <div className="flex flex-col gap-gutter-xs">
          <label className="flex items-start gap-gutter-sm cursor-pointer select-none">
            <input
              id="register-terms"
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => {
                setTermsAccepted(e.target.checked);
                if (fieldErrors.terms) setFieldErrors((prev) => ({ ...prev, terms: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.terms)}
              aria-describedby={fieldErrors.terms ? 'register-terms-error' : undefined}
              disabled={submitting !== null}
              className="w-4 h-4 mt-0.5 rounded border-light-outline-variant accent-light-primary shrink-0"
            />
            <span className="text-body-sm text-light-on-surface-variant">
              I agree to the ProofSpend Terms of Service and Privacy Policy, and understand my
              receipt records are stored privately under my verified account.
            </span>
          </label>
          {fieldErrors.terms && (
            <p id="register-terms-error" role="alert" className="text-body-sm text-light-error">
              {fieldErrors.terms}
            </p>
          )}
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={submitting !== null}
          className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 font-label text-label-lg transition-colors duration-state-change disabled:opacity-60"
        >
          {submitting === 'email' && (
            <span
              className="material-symbols-outlined text-title-md animate-spin"
              aria-hidden="true"
            >
              progress_activity
            </span>
          )}
          <span>{submitting === 'email' ? 'Creating account...' : 'Create account'}</span>
        </button>
      </form>
    </AuthLayout>
  );
};
