/**
 * Supabase Integration Readiness Configuration
 *
 * When Supabase credentials (VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY)
 * are provided in the environment, this module detects them so the data layer
 * can connect seamlessly to PostgreSQL + Realtime channels.
 */

export const supabaseConfig = {
  url: import.meta.env.VITE_SUPABASE_URL || '',
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY || '',
  isConfigured: Boolean(
    import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY
  ),
};

export const SUPABASE_TABLES = {
  users: 'libra_users',
  tariffs: 'libra_tariffs',
  services: 'libra_services',
  evidence: 'libra_evidence',
  dictamenes: 'libra_dictamenes',
} as const;
