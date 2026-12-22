// Publishable (client-side) Supabase settings. Safe to ship in the app:
// row-level security in supabase/schema.sql keeps each user's data private.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://xeiygbgfvfosewxdahws.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_eTzyT8VQN5yXRrGfbSk_fA_To4MdBOM';
