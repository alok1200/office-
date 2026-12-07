import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import { getCurrentPushSubscription } from '../services/pwaNotifications';
const AuthContext = createContext(null);

function clearSession() {
  localStorage.removeItem('knooviq_auth_token');
  localStorage.removeItem('knooviq_user_id');
}

function activeSession({ user, session_expires_in_ms }, token) {
  const expiresAt = user.role === 'EMPLOYEE' && Number.isFinite(session_expires_in_ms)
    ? Date.now() + session_expires_in_ms
    : null;
  return { user, token, expiresAt };
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  useEffect(() => {
    const token = localStorage.getItem('knooviq_auth_token');
    if (!token) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    api.getCurrentSession()
      .then((savedSession) => {
        if (cancelled || localStorage.getItem('knooviq_auth_token') !== token) return;
        if (savedSession) {
          setSession(activeSession(savedSession, token));
        } else {
          clearSession();
          setSession(null);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setError('Could not verify your session. Check your connection and try again.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (session?.expiresAt == null) return;
    let timer;
    const checkExpiration = () => {
      clearTimeout(timer);
      const remaining = session.expiresAt - Date.now();
      if (remaining > 0) {
        timer = setTimeout(checkExpiration, remaining);
        return;
      }
      if (localStorage.getItem('knooviq_auth_token') === session.token) clearSession();
      setSession(current => current?.token === session.token ? null : current);
    };

    checkExpiration();
    document.addEventListener('visibilitychange', checkExpiration);
    window.addEventListener('focus', checkExpiration);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', checkExpiration);
      window.removeEventListener('focus', checkExpiration);
    };
  }, [session]);

  const login = async (identifier, password) => {
    try {
      const res = await api.login(identifier, password);
      if (!res.success || !res.user || !res.token) return { success: false, error: res.error || 'Could not sign in.' };
      localStorage.setItem('knooviq_auth_token', res.token);
      localStorage.setItem('knooviq_user_id', String(res.user.id));
      setSession(activeSession(res, res.token));
      return { success: true, user: res.user };
    } catch { return { success: false, error: 'Sign-in could not be completed. Check your connection and try again.' }; }
  };
  const logout = async () => {
    try {
      const subscription = session?.user.role === 'EMPLOYEE'
        ? await getCurrentPushSubscription().catch(() => null)
        : null;
      await Promise.allSettled([api.logout(subscription?.endpoint), subscription?.unsubscribe()]);
    }
    finally { clearSession(); setSession(null); }
  };
  const currentUser = session?.user ?? null;
  const value = { currentUser, currentUserId: currentUser?.id, isAuthenticated: !!currentUser, loading, error, login, logout, isHR: currentUser?.role === 'HR_ADMIN', isEmployee: currentUser?.role === 'EMPLOYEE', isSuperAdmin: currentUser?.role === 'SUPER_ADMIN', role: currentUser?.role || null };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used within an AuthProvider');
  return value;
}
