import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from './contexts/AuthContext.tsx';
import { sanitizeRedirectPath } from './lib/authValidation.ts';
import { LoginPage } from './components/auth/LoginPage.tsx';
import { RegisterPage } from './components/auth/RegisterPage.tsx';
import { ForgotPasswordPage } from './components/auth/ForgotPasswordPage.tsx';
import { VerifyEmailPage } from './components/auth/VerifyEmailPage.tsx';
import {
  AuthLoadingScreen,
  FirebaseConfigErrorScreen,
  ProtectedRoute,
} from './components/auth/ProtectedRoute.tsx';
import { AuthenticatedWorkspace } from './components/AuthenticatedWorkspace.tsx';

function getCurrentLocation() {
  return {
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  };
}

export default function App() {
  const { authStatus, user, profile, configMissingKeys, logout } = useAuth();
  const [location, setLocation] = useState(getCurrentLocation);

  const navigate = useCallback((to: string, replace = false) => {
    const url = new URL(to, window.location.origin);
    const fullPath = `${url.pathname}${url.search}${url.hash}`;
    if (replace) {
      window.history.replaceState({}, '', fullPath);
    } else if (fullPath !== `${window.location.pathname}${window.location.search}`) {
      window.history.pushState({}, '', fullPath);
    }
    setLocation({ pathname: url.pathname, search: url.search });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setLocation(getCurrentLocation());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const searchParams = new URLSearchParams(location.search);
  const rawNext = searchParams.get('next');
  const safeNext = sanitizeRedirectPath(rawNext, '/dashboard');
  const pathname = location.pathname;

  // Handle cross-route redirects cleanly without rendering stale screens
  useEffect(() => {
    if (authStatus === 'loading' || authStatus === 'config_error') return;

    if (pathname === '/') {
      if (authStatus === 'authenticated') {
        navigate('/dashboard', true);
      } else if (authStatus === 'verification_required') {
        navigate('/verify-email', true);
      } else {
        navigate('/login', true);
      }
      return;
    }

    if (
      authStatus === 'authenticated' &&
      (pathname === '/login' ||
        pathname === '/register' ||
        pathname === '/forgot-password' ||
        pathname === '/verify-email')
    ) {
      navigate(safeNext, true);
      return;
    }

    if (authStatus === 'unauthenticated' && pathname === '/verify-email') {
      navigate('/login', true);
    }
  }, [authStatus, pathname, safeNext, navigate]);

  if (authStatus === 'config_error') {
    return <FirebaseConfigErrorScreen missingKeys={configMissingKeys} />;
  }

  if (authStatus === 'loading') {
    return <AuthLoadingScreen />;
  }

  // Public authentication routes
  if (pathname === '/login') {
    if (authStatus === 'authenticated') {
      return <AuthLoadingScreen label="Opening workspace..." />;
    }
    return <LoginPage nextPath={rawNext} onNavigate={navigate} />;
  }

  if (pathname === '/register') {
    if (authStatus === 'authenticated') {
      return <AuthLoadingScreen label="Opening workspace..." />;
    }
    return <RegisterPage nextPath={rawNext} onNavigate={navigate} />;
  }

  if (pathname === '/forgot-password') {
    if (authStatus === 'authenticated') {
      return <AuthLoadingScreen label="Opening workspace..." />;
    }
    return <ForgotPasswordPage onNavigate={navigate} />;
  }

  if (pathname === '/verify-email') {
    if (authStatus !== 'verification_required') {
      return <AuthLoadingScreen label="Checking session..." />;
    }
    return <VerifyEmailPage nextPath={rawNext} onNavigate={navigate} />;
  }

  // Protected application routes (/dashboard, /settings, and any nested protected paths)
  const normalizedProtectedRoute: '/dashboard' | '/settings' =
    pathname === '/settings' ? '/settings' : '/dashboard';

  return (
    <ProtectedRoute
      currentPath={`${pathname}${location.search}`}
      onNavigate={(dest) => navigate(dest, true)}
    >
      {user ? (
        <AuthenticatedWorkspace
          user={user}
          profile={profile}
          activeRoute={normalizedProtectedRoute}
          onNavigate={navigate}
          onLogout={logout}
        />
      ) : (
        <AuthLoadingScreen />
      )}
    </ProtectedRoute>
  );
}
