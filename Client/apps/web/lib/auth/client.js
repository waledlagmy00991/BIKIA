import { useEffect, useState } from 'react';
import { getAccessToken, setAccessToken } from '@/api/client';
import { getSession, logout as apiLogout } from '@/api/auth';

function decodePayload(token) {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const padded = part.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(padded + '='.repeat((4 - (padded.length % 4)) % 4)));
  } catch {
    return null;
  }
}

export function getSessionUser() {
  const token = getAccessToken();
  if (!token || typeof window === 'undefined') return null;
  const payload = decodePayload(token);
  if (!payload) return null;
  if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) return null;
  return payload;
}

export function isAuthenticated() {
  return Boolean(getAccessToken());
}

const SELLER_ROLES = ['OWNER', 'ADMIN', 'SELLER'];

export function useCreateEligibility() {
  const [state, setState] = useState({ status: 'loading', allowed: true, reason: null });

  useEffect(() => {
    const user = getSessionUser();
    if (!user) {
      setState({ status: 'done', allowed: true, reason: null });
      return undefined;
    }
    const tokenRoles = Array.isArray(user.roles) ? user.roles : [];
    let alive = true;
    const applyMe = (me) => {
      const roles = Array.isArray(me?.roles) && me.roles.length ? me.roles : tokenRoles;
      const hasRole = roles.some((role) => SELLER_ROLES.includes(String(role).toUpperCase()));
      const verified = String(me?.company?.verificationStatus ?? '').toUpperCase() === 'VERIFIED';
      if (!hasRole) setState({ status: 'done', allowed: false, reason: 'role' });
      else if (!verified) setState({ status: 'done', allowed: false, reason: 'verification' });
      else setState({ status: 'done', allowed: true, reason: null });
    };
    getSession()
      .then((payload) => {
        if (alive) applyMe(payload?.data);
      })
      .catch(() => {
        if (alive) applyMe(null);
      });
    return () => {
      alive = false;
    };
  }, []);

  return state;
}

export function useCompanyVerified() {
  const [state, setState] = useState({ status: 'loading', verified: true });

  useEffect(() => {
    const user = getSessionUser();
    if (!user) {
      setState({ status: 'done', verified: true });
      return undefined;
    }
    let alive = true;
    getSession()
      .then((payload) => {
        if (!alive) return;
        const verified = String(payload?.data?.company?.verificationStatus ?? '').toUpperCase() === 'VERIFIED';
        setState({ status: 'done', verified });
      })
      .catch(() => {
        if (alive) setState({ status: 'done', verified: false });
      });
    return () => {
      alive = false;
    };
  }, []);

  return state;
}

export async function submitLogout(event) {
  event?.preventDefault();
  try {
    await apiLogout();
  } catch {
  } finally {
    setAccessToken(null);
    window.location.assign('/login');
  }
}
