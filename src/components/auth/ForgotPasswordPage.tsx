import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { isValidEmail, MappedAuthError } from '../../lib/authValidation.ts';
import { AuthLayout } from './AuthLayout.tsx';

interface ForgotPasswordPageProps {
  onNavigate: (path: string) => void;
}

const RESEND_COOLDOWN_SECONDS = 60;

export const ForgotPasswordPage: React.FC<ForgotPasswordPageProps> = ({ onNavigate }) => {
  const { sendPasswordReset } = useAuth();

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<MappedAuthError | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const submitResetRequest = async (targetEmail: string) => {
    if (submitting || cooldown > 0) return;
    setAuthError(null);
    setSubmitting(true);
    try {
      const result = await sendPasswordReset(targetEmail);
      if (!result.ok) {
        setAuthError(result.error || null);
        return;
      }
      setSubmittedEmail(targetEmail.trim());
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);

    if (!email.trim()) {
      setEmailError('Email address is required.');
      return;
    }
    if (!isValidEmail(email)) {
      setEmailError('Enter a valid email address (e.g. name@company.com).');
      return;
    }

    await submitResetRequest(email);
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email address and we'll send instructions to set a new password."
      footer={
        <a
          href="/login"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/login');
          }}
          className="inline-flex items-center gap-gutter-xs font-label font-medium text-light-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            arrow_back
          </span>
          Back to sign in
        </a>
      }
    >
      {authError && (
        <div
          role="alert"
          className="rounded-md border border-light-error bg-light-error-container/50 px-gutter-md py-gutter-md flex items-start gap-gutter-sm"
        >
          <span
            className="material-symbols-outlined text-title-lg text-light-error shrink-0 mt-0.5"
            aria-hidden="true"
          >
            error
          </span>
          <p className="text-body-sm text-light-on-error-container">{authError.message}</p>
        </div>
      )}

      {submittedEmail ? (
        <div className="flex flex-col gap-gutter-lg">
          <div
            role="status"
            className="rounded-md border border-verified/30 bg-verified-container px-gutter-md py-gutter-md flex items-start gap-gutter-sm"
          >
            <span
              className="material-symbols-outlined text-title-lg text-verified shrink-0 mt-0.5"
              aria-hidden="true"
            >
              mark_email_read
            </span>
            <div className="flex flex-col gap-gutter-xs">
              <p className="font-title text-title-md text-on-verified-container">
                Check your inbox
              </p>
              <p className="text-body-sm text-light-on-surface">
                If an account exists for{' '}
                <span className="font-mono font-medium">{submittedEmail}</span>, we&apos;ve sent a
                password reset link. Check your spam folder if it doesn&apos;t arrive within a
                minute.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <button
              type="button"
              onClick={() => void submitResetRequest(submittedEmail)}
              disabled={submitting || cooldown > 0}
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low font-label text-label-lg transition-colors duration-state-change disabled:opacity-60"
            >
              {cooldown > 0
                ? `Resend reset link in ${cooldown}s`
                : submitting
                  ? 'Sending link...'
                  : 'Resend reset link'}
            </button>

            <button
              type="button"
              onClick={() => {
                setSubmittedEmail(null);
                setAuthError(null);
              }}
              className="w-full py-gutter-xs font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface"
            >
              Try a different email address
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="reset-email"
              className="font-label text-label-md text-light-on-surface"
            >
              Email address
            </label>
            <input
              id="reset-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError(null);
              }}
              aria-invalid={Boolean(emailError)}
              aria-describedby={emailError ? 'reset-email-error' : undefined}
              placeholder="name@company.com"
              disabled={submitting}
              className={`w-full rounded border px-gutter-md py-gutter-sm text-body-md bg-light-surface-container-lowest text-light-on-surface placeholder:text-light-outline focus:outline-none focus:ring-2 focus:ring-light-primary disabled:opacity-60 ${
                emailError
                  ? 'border-light-error focus:border-light-error'
                  : 'border-light-outline-variant focus:border-light-primary'
              }`}
            />
            {emailError && (
              <p id="reset-email-error" role="alert" className="text-body-sm text-light-error">
                {emailError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 font-label text-label-lg transition-colors duration-state-change disabled:opacity-60"
          >
            {submitting && (
              <span
                className="material-symbols-outlined text-title-md animate-spin"
                aria-hidden="true"
              >
                progress_activity
              </span>
            )}
            <span>{submitting ? 'Sending reset link...' : 'Send reset link'}</span>
          </button>
        </form>
      )}
    </AuthLayout>
  );
};
