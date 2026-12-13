import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { auth, firebaseConfigStatus, googleProvider } from '../lib/firebase.ts';
import {
  mapFirebaseAuthError,
  MappedAuthError,
  requiresEmailVerification,
} from '../lib/authValidation.ts';
import {
  ensureUserProfile,
  updateUserProfileName,
  UserProfileDoc,
} from '../lib/firestoreStore.ts';

export type AuthStatus =
  | 'loading'
  | 'config_error'
  | 'unauthenticated'
  | 'verification_required'
  | 'authenticated';

export interface AuthActionResult {
  ok: boolean;
  error?: MappedAuthError;
  needsVerification?: boolean;
}

interface AuthContextValue {
  authStatus: AuthStatus;
  user: User | null;
  profile: UserProfileDoc | null;
  configMissingKeys: string[];
  demoAccountAvailable: boolean;
  demoAccountEmail: string | null;
  loginWithEmail: (
    email: string,
    password: string,
    rememberSession: boolean
  ) => Promise<AuthActionResult>;
  registerWithEmail: (
    fullName: string,
    email: string,
    password: string
  ) => Promise<AuthActionResult>;
  loginWithGoogle: (rememberSession?: boolean) => Promise<AuthActionResult>;
  loginWithGoogleRedirect: (rememberSession?: boolean) => Promise<AuthActionResult>;
  loginWithDemoAccount: () => Promise<AuthActionResult>;
  sendPasswordReset: (email: string) => Promise<AuthActionResult>;
  resendVerificationEmail: () => Promise<AuthActionResult>;
  refreshVerificationStatus: () => Promise<{ verified: boolean; error?: MappedAuthError }>;
  updateDisplayName: (displayName: string) => Promise<AuthActionResult>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const envMeta = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
const DEMO_EMAIL = (envMeta.VITE_DEMO_EMAIL || '').trim();
const DEMO_PASSWORD = (envMeta.VITE_DEMO_PASSWORD || '').trim();
const DEMO_AVAILABLE = Boolean(DEMO_EMAIL && DEMO_PASSWORD);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authStatus, setAuthStatus] = useState<AuthStatus>(
    firebaseConfigStatus.configured ? 'loading' : 'config_error'
  );
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);

  const hydrateVerifiedProfile = useCallback(async (firebaseUser: User, termsAt?: string) => {
    try {
      const prof = await ensureUserProfile(firebaseUser, termsAt);
      setProfile(prof);
    } catch {
      // Do not crash auth state if profile hydration encounters transient network error
      setProfile({
        uid: firebaseUser.uid,
        displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
        email: firebaseUser.email || '',
        photoURL: firebaseUser.photoURL,
        authProvider: firebaseUser.providerData.some((p) => p.providerId === 'google.com')
          ? 'google.com'
          : 'password',
      });
    }
  }, []);

  useEffect(() => {
    if (!firebaseConfigStatus.configured || !auth) {
      setAuthStatus('config_error');
      return;
    }

    let isMounted = true;

    // Resolve any pending Google redirect result cleanly
    void getRedirectResult(auth).catch(() => {
      // Redirect errors are surfaced via normal sign-in flow if retried
    });

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!isMounted) return;

      if (!nextUser) {
        setUser(null);
        setProfile(null);
        setAuthStatus('unauthenticated');
        return;
      }

      setUser(nextUser);

      if (requiresEmailVerification(nextUser)) {
        setProfile(null);
        setAuthStatus('verification_required');
        return;
      }

      setAuthStatus('authenticated');
      await hydrateVerifiedProfile(nextUser);
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [hydrateVerifiedProfile]);

  const applyPersistence = async (rememberSession: boolean) => {
    if (!auth) return;
    await setPersistence(
      auth,
      rememberSession ? browserLocalPersistence : browserSessionPersistence
    );
  };

  const loginWithEmail = useCallback(
    async (
      email: string,
      password: string,
      rememberSession: boolean
    ): Promise<AuthActionResult> => {
      if (!auth) {
        return {
          ok: false,
          error: mapFirebaseAuthError({ code: 'auth/configuration-missing' }),
        };
      }
      try {
        await applyPersistence(rememberSession);
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        const needsVerification = requiresEmailVerification(cred.user);
        if (!needsVerification) {
          await hydrateVerifiedProfile(cred.user);
        }
        return { ok: true, needsVerification };
      } catch (err) {
        return { ok: false, error: mapFirebaseAuthError(err) };
      }
    },
    [hydrateVerifiedProfile]
  );

  const registerWithEmail = useCallback(
    async (fullName: string, email: string, password: string): Promise<AuthActionResult> => {
      if (!auth) {
        return {
          ok: false,
          error: mapFirebaseAuthError({ code: 'auth/configuration-missing' }),
        };
      }
      try {
        await applyPersistence(true);
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);

        // Set displayName cleanly
        try {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        } catch {
          // Non-fatal: profile can be updated later in Account Settings
        }

        // Send verification email
        try {
          await sendEmailVerification(cred.user, {
            url: `${window.location.origin}/login`,
            handleCodeInApp: false,
          });
        } catch {
          // User can trigger resend from verification screen if initial send throttled
        }

        setUser(cred.user);
        setAuthStatus('verification_required');
        return { ok: true, needsVerification: true };
      } catch (err) {
        return { ok: false, error: mapFirebaseAuthError(err) };
      }
    },
    []
  );

  const loginWithGoogle = useCallback(
    async (rememberSession = true): Promise<AuthActionResult> => {
      if (!auth) {
        return {
          ok: false,
          error: mapFirebaseAuthError({ code: 'auth/configuration-missing' }),
        };
      }
      try {
        await applyPersistence(rememberSession);
        const cred = await signInWithPopup(auth, googleProvider);
        await hydrateVerifiedProfile(cred.user);
        return { ok: true, needsVerification: false };
      } catch (err) {
        return { ok: false, error: mapFirebaseAuthError(err) };
      }
    },
    [hydrateVerifiedProfile]
  );

  const loginWithGoogleRedirect = useCallback(
    async (rememberSession = true): Promise<AuthActionResult> => {
      if (!auth) {
        return {
          ok: false,
          error: mapFirebaseAuthError({ code: 'auth/configuration-missing' }),
        };
      }
      try {
        await applyPersistence(rememberSession);
        await signInWithRedirect(auth, googleProvider);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: mapFirebaseAuthError(err) };
      }
    },
    []
  );

  const loginWithDemoAccount = useCallback(async (): Promise<AuthActionResult> => {
    if (!DEMO_AVAILABLE) {
      return {
        ok: false,
        error: {
          code: 'demo/not-configured',
          message:
            'Demo account credentials are not configured in this environment. Set VITE_DEMO_EMAIL and VITE_DEMO_PASSWORD or sign in with Google / your own account.',
        },
      };
    }
    return loginWithEmail(DEMO_EMAIL, DEMO_PASSWORD, false);
  }, [loginWithEmail]);

  const sendPasswordReset = useCallback(async (email: string): Promise<AuthActionResult> => {
    if (!auth) {
      return {
        ok: false,
        error: mapFirebaseAuthError({ code: 'auth/configuration-missing' }),
      };
    }
    try {
      await sendPasswordResetEmail(auth, email.trim(), {
        url: `${window.location.origin}/login`,
        handleCodeInApp: false,
      });
      return { ok: true };
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      // Do NOT enumerate whether an account exists for user-not-found
      if (mapped.code === 'auth/user-not-found' || mapped.code === 'auth/invalid-credential') {
        return { ok: true };
      }
      return { ok: false, error: mapped };
    }
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<AuthActionResult> => {
    if (!auth || !auth.currentUser) {
      return {
        ok: false,
        error: mapFirebaseAuthError({ code: 'auth/user-token-expired' }),
      };
    }
    try {
      await sendEmailVerification(auth.currentUser, {
        url: `${window.location.origin}/login`,
        handleCodeInApp: false,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapFirebaseAuthError(err) };
    }
  }, []);

  const refreshVerificationStatus = useCallback(async (): Promise<{
    verified: boolean;
    error?: MappedAuthError;
  }> => {
    if (!auth || !auth.currentUser) {
      return {
        verified: false,
        error: mapFirebaseAuthError({ code: 'auth/user-token-expired' }),
      };
    }
    try {
      await reload(auth.currentUser);
      // Force token refresh so Firestore Security Rules immediately receive email_verified: true
      await auth.currentUser.getIdToken(true);
      const updated = auth.currentUser;
      setUser(updated);
      if (!requiresEmailVerification(updated)) {
        setAuthStatus('authenticated');
        await hydrateVerifiedProfile(updated);
        return { verified: true };
      }
      return { verified: false };
    } catch (err) {
      return { verified: false, error: mapFirebaseAuthError(err) };
    }
  }, [hydrateVerifiedProfile]);

  const updateDisplayName = useCallback(
    async (displayName: string): Promise<AuthActionResult> => {
      if (!auth || !auth.currentUser) {
        return {
          ok: false,
          error: mapFirebaseAuthError({ code: 'auth/user-token-expired' }),
        };
      }
      try {
        const trimmed = displayName.trim();
        await updateProfile(auth.currentUser, { displayName: trimmed });
        await updateUserProfileName(auth.currentUser.uid, trimmed);
        setProfile((prev) => (prev ? { ...prev, displayName: trimmed } : prev));
        return { ok: true };
      } catch (err) {
        return { ok: false, error: mapFirebaseAuthError(err) };
      }
    },
    []
  );

  const logout = useCallback(async () => {
    if (!auth) return;
    await signOut(auth);
    setUser(null);
    setProfile(null);
    setAuthStatus('unauthenticated');
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      authStatus,
      user,
      profile,
      configMissingKeys: firebaseConfigStatus.missingKeys,
      demoAccountAvailable: DEMO_AVAILABLE,
      demoAccountEmail: DEMO_AVAILABLE ? DEMO_EMAIL : null,
      loginWithEmail,
      registerWithEmail,
      loginWithGoogle,
      loginWithGoogleRedirect,
      loginWithDemoAccount,
      sendPasswordReset,
      resendVerificationEmail,
      refreshVerificationStatus,
      updateDisplayName,
      logout,
    }),
    [
      authStatus,
      user,
      profile,
      loginWithEmail,
      registerWithEmail,
      loginWithGoogle,
      loginWithGoogleRedirect,
      loginWithDemoAccount,
      sendPasswordReset,
      resendVerificationEmail,
      refreshVerificationStatus,
      updateDisplayName,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return ctx;
}
