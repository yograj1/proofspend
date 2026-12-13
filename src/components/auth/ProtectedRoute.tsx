import React, { useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext.tsx';

interface ProtectedRouteProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}

export const AuthLoadingScreen: React.FC<{ label?: string }> = ({
  label = 'Verifying your session...',
}) => (
  <div className="min-h-screen bg-light-surface text-light-on-surface flex flex-col items-center justify-center p-gutter-xl gap-gutter-md">
    <span className="inline-flex items-center justify-center w-10 h-10 rounded bg-light-primary text-light-on-primary">
      <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
        receipt_long
      </span>
    </span>
    <div className="flex items-center gap-gutter-sm text-body-md text-light-on-surface-variant">
      <span
        className="material-symbols-outlined text-title-md text-light-primary animate-spin"
        aria-hidden="true"
      >
        progress_activity
      </span>
      <span>{label}</span>
    </div>
  </div>
);

export const FirebaseConfigErrorScreen: React.FC<{ missingKeys: string[] }> = ({
  missingKeys,
}) => (
  <div className="min-h-screen bg-light-surface text-light-on-surface flex items-center justify-center p-gutter-xl">
    <div
      role="alert"
      className="max-w-[520px] w-full rounded-lg border border-light-error bg-light-surface-container-lowest p-section flex flex-col gap-gutter-md"
    >
      <div className="flex items-center gap-gutter-md">
        <span className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-light-error-container text-light-error shrink-0">
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            settings_alert
          </span>
        </span>
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Firebase authentication not configured
          </h1>
          <p className="text-body-sm text-light-on-surface-variant">
            ProofSpend requires a valid Firebase Web configuration before signing users in.
          </p>
        </div>
      </div>

      <p className="text-body-md text-light-on-surface-variant">
        Verify that <code className="font-mono text-mono-sm">firebase-applet-config.json</code> or
        the <code className="font-mono text-mono-sm">VITE_FIREBASE_*</code> environment variables
        are present. See <code className="font-mono text-mono-sm">FIREBASE_SETUP.md</code> for
        setup instructions.
      </p>

      {missingKeys.length > 0 && (
        <div className="rounded bg-light-surface-container-low border border-light-outline-variant p-gutter-md">
          <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
            Missing configuration keys
          </span>
          <ul className="mt-gutter-xs list-disc pl-5 font-mono text-mono-sm text-light-error">
            {missingKeys.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  </div>
);

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  currentPath,
  onNavigate,
  children,
}) => {
  const { authStatus, configMissingKeys } = useAuth();

  useEffect(() => {
    if (authStatus === 'unauthenticated') {
      const nextParam =
        currentPath && currentPath !== '/'
          ? `?next=${encodeURIComponent(currentPath)}`
          : '';
      onNavigate(`/login${nextParam}`);
    } else if (authStatus === 'verification_required') {
      const nextParam =
        currentPath && currentPath !== '/'
          ? `?next=${encodeURIComponent(currentPath)}`
          : '';
      onNavigate(`/verify-email${nextParam}`);
    }
  }, [authStatus, currentPath, onNavigate]);

  if (authStatus === 'loading') {
    return <AuthLoadingScreen />;
  }

  if (authStatus === 'config_error') {
    return <FirebaseConfigErrorScreen missingKeys={configMissingKeys} />;
  }

  if (authStatus !== 'authenticated') {
    // Prevent any protected content flicker while navigation takes effect
    return <AuthLoadingScreen label="Redirecting to sign in..." />;
  }

  return <>{children}</>;
};
