import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/lib/supabaseClient';

export type Profile = {
  id: string;
  name: string | null;
  email: string;
  available_credit: number;
  created_at: string;
};

type AuthContextValue = {
  isReady: boolean;
  error: string | null;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  consumeCredit: (amount: number) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const toNumber = (value: unknown) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return 0;
};

const normalizeProfile = (row: unknown): Profile | null => {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.email !== 'string' || typeof r.created_at !== 'string') return null;
  return {
    id: r.id,
    email: r.email,
    name: typeof r.name === 'string' ? r.name : r.name === null ? null : null,
    available_credit: toNumber(r.available_credit),
    created_at: r.created_at,
  };
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const loadProfile = useCallback(async (nextUser: User | null) => {
    if (!isSupabaseConfigured) return;
    if (!nextUser) {
      setProfile(null);
      return;
    }

    const email = typeof nextUser.email === 'string' ? nextUser.email : '';
    const nameCandidate = (nextUser.user_metadata as Record<string, unknown> | null)?.name;
    const fullNameCandidate = (nextUser.user_metadata as Record<string, unknown> | null)?.full_name;
    const name =
      typeof nameCandidate === 'string'
        ? nameCandidate
        : typeof fullNameCandidate === 'string'
          ? fullNameCandidate
          : null;

    const { data, error: selectError } = await supabase
      .from('profiles')
      .select('id,name,email,available_credit,created_at')
      .eq('id', nextUser.id)
      .maybeSingle();

    if (!selectError && data) {
      const normalized = normalizeProfile(data);
      setProfile(normalized);
      return;
    }

    const { error: upsertError } = await supabase.from('profiles').upsert(
      {
        id: nextUser.id,
        email,
        name,
      },
      { onConflict: 'id' },
    );

    if (upsertError) {
      setProfile(null);
      return;
    }

    const { data: data2 } = await supabase
      .from('profiles')
      .select('id,name,email,available_credit,created_at')
      .eq('id', nextUser.id)
      .maybeSingle();
    setProfile(data2 ? normalizeProfile(data2) : null);
  }, []);

  const refreshProfile = useCallback(async () => {
    await loadProfile(user);
  }, [loadProfile, user]);

  const consumeCredit = useCallback(
    async (amount: number) => {
      if (!isSupabaseConfigured) return;
      if (!user) return;
      if (!profile) return;

      const normalizedAmount = Number.isFinite(amount) ? Math.floor(amount) : 0;
      if (normalizedAmount <= 0) return;

      const optimisticNext = profile.available_credit + normalizedAmount;
      setProfile({ ...profile, available_credit: optimisticNext });

      const { data, error: rpcError } = await supabase.rpc('increment_available_credit', {
        delta: normalizedAmount,
      });

      if (rpcError) {
        console.error('Supabase increment_available_credit failed', {
          message: rpcError.message,
          details: rpcError.details,
          hint: rpcError.hint,
          code: rpcError.code,
        });
        await loadProfile(user);
        return;
      }

      const normalized = normalizeProfile(data);
      setProfile(normalized);
    },
    [profile, user, loadProfile],
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setError('Supabase no está configurado. Define VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.');
      setIsReady(true);
      setSession(null);
      setUser(null);
      setProfile(null);
      return;
    }

    let ignore = false;

    supabase.auth
      .getSession()
      .then(({ data, error: getSessionError }) => {
        if (ignore) return;
        if (getSessionError) {
          setError(getSessionError.message);
          setSession(null);
          setUser(null);
          setProfile(null);
          setIsReady(true);
          return;
        }

        const nextSession = data.session ?? null;
        setSession(nextSession);
        setUser(nextSession?.user ?? null);
        setIsReady(true);
        void loadProfile(nextSession?.user ?? null);
      })
      .catch(() => {
        if (ignore) return;
        setError('No se pudo inicializar la sesión.');
        setIsReady(true);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      void loadProfile(nextSession?.user ?? null);
    });

    return () => {
      ignore = true;
      subscription.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const value = useMemo<AuthContextValue>(
    () => ({ isReady, error, session, user, profile, refreshProfile, consumeCredit, signOut }),
    [consumeCredit, error, isReady, profile, refreshProfile, session, signOut, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
};
