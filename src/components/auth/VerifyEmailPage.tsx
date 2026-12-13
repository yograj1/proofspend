import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { MappedAuthError, sanitizeRedirectPath } from '../../lib/authValidation.ts';
import { AuthLayout } from './AuthLayout.tsx';

interface VerifyEmailPageProps {
  nextPath: string | null;
  onNavigate: (path: string) => void;
}

const RESEND_COOLDOWN_SECONDS = 60;

export const VerifyEmailPage: React.FC<VerifyEmailPageProps> = ({ nextPath, onNavigate }) => {
  const { user, resendVerificationEmail, refreshVerificationStatus, logout } = useAuth();

  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [statusMessage, setStatusMessage] = useState<{
    tone: 'info' | 'success' | 'warning';
    text: string;
  } | null>(null);
  const [authError, setAuthError] = useState<MappedAuthError | null>(null);

  const destination = sanitizeRedirectPath(nextPath, '/dashboard');

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleCheckVerification = async () => {
    if (checking) return;
    setAuthError(null);
    setStatusMessage(null);
    setChecking(true);
    try {
      const result = await refreshVerificationStatus();
      if (result.error) {
        setAuthError(result.error);
        return;
      }
      if (result.verified) {
        setStatusMessage({
          tone: 'success',
          text: 'Email verified! Opening your ProofSpend workspace...',
        });
        onNavigate(destination);
      } else {
        setStatusMessage({
          tone: 'warning',
          text: 'Your email is not marked verified yet. Open the verification link in your inbox, then click this button again.',
        });
      }
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    if (resending || cooldown > 0) return;
    setAuthError(null);
    setStatusMessage(null);
    setResending(true);
    try {
      const result = await resendVerificationEmail();
      if (!result.ok) {
        setAuthError(result.error || null);
        return;
      }
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setStatusMessage({
        tone: 'info',
        text: 'A fresh verification email has been sent. Please check your inbox and spam folder.',
      });
    } finally {
      setResending(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    onNavigate('/login');
  };

  return (
    <AuthLayout
      title="Verify your email address"
      subtitle="Email verification is required before accessing private financial data in ProofSpend."
    >
      {/* Email Destination Card */}
      <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-md flex items-start gap-gutter-sm">
        <span
          className="material-symbols-outlined text-headline-md text-light-primary shrink-0"
          aria-hidden="true"
        >
          mark_email_unread
        </span>
        <div className="flex flex-col gap-gutter-xs min-w-0">
          <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
            Verification link sent to
          </span>
          <span className="font-mono text-mono-md text-light-on-surface break-all">
            {user?.email || 'your email address'}
          </span>
        </div>
      </div>

      {/* Clear 3-Step Checklist */}
      <ol className="flex flex-col gap-gutter-sm text-body-sm text-light-on-surface-variant list-decimal pl-5">
        <li>Open the verification message from ProofSpend in your inbox (or spam folder).</li>
        <li>Click the secure confirmation link inside the email.</li>
        <li>Return here and click &ldquo;I&apos;ve verified my email&rdquo; to enter your workspace.</li>
      </ol>

      {authError && (
        <div
          role="alert"
          className="rounded-md border border-light-error bg-light-error-container/50 px-gutter-md py-gutter-sm flex items-start gap-gutter-sm"
        >
          <span className="material-symbols-outlined text-title-md text-light-error shrink-0 mt-0.5">
            error
          </span>
          <p className="text-body-sm text-light-on-error-container">{authError.message}</p>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className={`rounded-md border px-gutter-md py-gutter-sm text-body-sm ${
            statusMessage.tone === 'success'
              ? 'border-verified/40 bg-verified-container text-on-verified-container'
              : statusMessage.tone === 'warning'
                ? 'border-warning/40 bg-warning-container text-on-warning-container'
                : 'border-info/30 bg-info-container text-on-info-container'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Primary & Secondary Actions */}
      <div className="flex flex-col gap-gutter-sm">
        <button
          type="button"
          onClick={handleCheckVerification}
          disabled={checking}
          className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 font-label text-label-lg transition-colors duration-state-change disabled:opacity-60"
        >
          <span
            className={`material-symbols-outlined text-title-md ${checking ? 'animate-spin' : ''}`}
            aria-hidden="true"
          >
            {checking ? 'progress_activity' : 'verified'}
          </span>
          <span>{checking ? 'Checking status...' : "I've verified my email"}</span>
        </button>

        <button
          type="button"
          onClick={handleResend}
          disabled={resending || cooldown > 0}
          className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low font-label text-label-lg transition-colors duration-state-change disabled:opacity-60"
        >
          <span>
            {cooldown > 0
              ? `Resend verification email in ${cooldown}s`
              : resending
                ? 'Sending email...'
                : 'Resend verification email'}
          </span>
        </button>
      </div>

      <div className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
        <span className="text-body-sm text-light-on-surface-variant">Wrong email address?</span>
        <button
          type="button"
          onClick={handleSignOut}
          className="font-label text-label-md text-light-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded"
        >
          Sign out &amp; switch account
        </button>
      </div>
    </AuthLayout>
  );
};
