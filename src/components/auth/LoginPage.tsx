import React, { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext.tsx';
import {
  LoginValidationErrors,
  MappedAuthError,
  sanitizeRedirectPath,
  validateLoginInput,
} from '../../lib/authValidation.ts';
import { AuthLayout, GoogleLogoIcon } from './AuthLayout.tsx';

interface LoginPageProps {
  nextPath: string | null;
  onNavigate: (path: string) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ nextPath, onNavigate }) => {
  const {
    loginWithEmail,
    loginWithGoogle,
    loginWithGoogleRedirect,
    loginWithDemoAccount,
    demoAccountAvailable,
    demoAccountEmail,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberSession, setRememberSession] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<LoginValidationErrors>({});
  const [authError, setAuthError] = useState<MappedAuthError | null>(null);
  const [submitting, setSubmitting] = useState<'email' | 'google' | 'demo' | null>(null);

  const destination = sanitizeRedirectPath(nextPath, '/dashboard');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setAuthError(null);
    const errors = validateLoginInput(email, password);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting('email');
    try {
      const result = await loginWithEmail(email, password, rememberSession);
      if (!result.ok) {
        setAuthError(result.error || null);
        return;
      }
      if (result.needsVerification) {
        onNavigate(`/verify-email?next=${encodeURIComponent(destination)}`);
      } else {
        onNavigate(destination);
      }
    } finally {
      setSubmitting(null);
    }
  };

  const handleGoogleSignIn = async () => {
    if (submitting) return;
    setAuthError(null);
    setFieldErrors({});
    setSubmitting('google');
    try {
      const result = await loginWithGoogle(rememberSession);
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
      const result = await loginWithGoogleRedirect(rememberSession);
      if (!result.ok) {
        setAuthError(result.error || null);
        setSubmitting(null);
      }
    } catch {
      setSubmitting(null);
    }
  };

  const handleDemoLogin = async () => {
    if (submitting) return;
    setAuthError(null);
    setFieldErrors({});
    setSubmitting('demo');
    try {
      const result = await loginWithDemoAccount();
      if (!result.ok) {
        setAuthError(result.error || null);
        return;
      }
      if (result.needsVerification) {
        onNavigate(`/verify-email?next=${encodeURIComponent(destination)}`);
      } else {
        onNavigate(destination);
      }
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to access your reconciled receipt batches and verified reports."
      footer={
        <span>
          New to ProofSpend?{' '}
          <a
            href="/register"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(
                nextPath ? `/register?next=${encodeURIComponent(destination)}` : '/register'
              );
            }}
            className="font-label font-medium text-light-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded"
          >
            Create an account
          </a>
        </span>
      }
    >
      {/* Top-level Auth Error Alert */}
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
              className="self-start inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md transition-colors duration-state-change"
            >
              Continue with Google redirect
            </button>
          )}
        </div>
      )}

      {/* Primary Google OAuth Button */}
      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={submitting !== null}
        className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary font-label text-label-lg transition-colors duration-state-change disabled:opacity-60"
      >
        <GoogleLogoIcon />
        <span>{submitting === 'google' ? 'Connecting to Google...' : 'Continue with Google'}</span>
      </button>

      {/* Divider */}
      <div className="flex items-center gap-gutter-md" aria-hidden="true">
        <span className="h-px flex-1 bg-light-outline-variant" />
        <span className="font-label text-label-sm uppercase tracking-wider text-light-outline">
          or sign in with email
        </span>
        <span className="h-px flex-1 bg-light-outline-variant" />
      </div>

      {/* Email / Password Form */}
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-md">
        {/* Email Field */}
        <div className="flex flex-col gap-gutter-xs">
          <label
            htmlFor="login-email"
            className="font-label text-label-md text-light-on-surface"
          >
            Email address
          </label>
          <input
            id="login-email"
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
            aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
            placeholder="name@company.com"
            disabled={submitting !== null}
            className={`w-full rounded border px-gutter-md py-gutter-sm text-body-md bg-light-surface-container-lowest text-light-on-surface placeholder:text-light-outline focus:outline-none focus:ring-2 focus:ring-light-primary disabled:opacity-60 ${
              fieldErrors.email
                ? 'border-light-error focus:border-light-error'
                : 'border-light-outline-variant focus:border-light-primary'
            }`}
          />
          {fieldErrors.email && (
            <p id="login-email-error" role="alert" className="text-body-sm text-light-error">
              {fieldErrors.email}
            </p>
          )}
        </div>

        {/* Password Field */}
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between gap-gutter-sm">
            <label
              htmlFor="login-password"
              className="font-label text-label-md text-light-on-surface"
            >
              Password
            </label>
            <a
              href="/forgot-password"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/forgot-password');
              }}
              className="font-label text-label-md text-light-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded"
            >
              Forgot password?
            </a>
          </div>
          <div className="relative">
            <input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
              placeholder="Enter your password"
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
          {fieldErrors.password && (
            <p id="login-password-error" role="alert" className="text-body-sm text-light-error">
              {fieldErrors.password}
            </p>
          )}
        </div>

        {/* Remember Session Toggle */}
        <label className="inline-flex items-center gap-gutter-sm cursor-pointer select-none">
          <input
            type="checkbox"
            checked={rememberSession}
            onChange={(e) => setRememberSession(e.target.checked)}
            disabled={submitting !== null}
            className="w-4 h-4 rounded border-light-outline-variant accent-light-primary"
          />
          <span className="text-body-sm text-light-on-surface-variant">
            Keep me signed in on this device
          </span>
        </label>

        {/* Primary Submit Button */}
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
          <span>{submitting === 'email' ? 'Signing in...' : 'Sign in'}</span>
        </button>
      </form>

      {/* Demo Account Access Section (Zero hardcoded credentials / zero auth bypass) */}
      <div className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-sm">
        {demoAccountAvailable ? (
          <>
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                Demo sandbox access
              </span>
              <span className="font-mono text-mono-sm text-light-outline truncate">
                {demoAccountEmail}
              </span>
            </div>
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={submitting !== null}
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container font-label text-label-md transition-colors duration-state-change disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
                science
              </span>
              <span>
                {submitting === 'demo' ? 'Signing into demo...' : 'Sign in with demo account'}
              </span>
            </button>
          </>
        ) : (
          <div className="rounded bg-light-surface-container-low border border-light-outline-variant/80 px-gutter-md py-gutter-sm flex items-start gap-gutter-sm">
            <span
              className="material-symbols-outlined text-title-md text-light-primary shrink-0 mt-0.5"
              aria-hidden="true"
            >
              info
            </span>
            <p className="text-body-sm text-light-on-surface-variant">
              Evaluating ProofSpend? Sign in with Google or create an account to unlock the
              built-in 8-receipt multicurrency sample batch.
            </p>
          </div>
        )}
      </div>
    </AuthLayout>
  );
};
