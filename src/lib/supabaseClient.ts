import { createClient } from '@supabase/supabase-js';

const stripQuotes = (value: string) => {
  const v = value.trim();
  if (v.length >= 2 && ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))) {
    return v.slice(1, -1).trim();
  }
  return v;
};

const readEnv = (value: unknown) => {
  if (typeof value !== 'string') return undefined;
  const cleaned = stripQuotes(value);
  return cleaned.length > 0 ? cleaned : undefined;
};

const supabaseUrl = readEnv(import.meta.env.VITE_SUPABASE_URL);
const supabaseAnonKey = readEnv(import.meta.env.VITE_SUPABASE_ANON_KEY);

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = createClient(supabaseUrl ?? '', supabaseAnonKey ?? '');
