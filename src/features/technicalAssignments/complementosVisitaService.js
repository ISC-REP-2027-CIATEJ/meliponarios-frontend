import { supabase } from '../../lib/supabase';
import { crearComplementosVisitaApi } from './complementosVisitaApi.mjs';

export const complementosVisita = crearComplementosVisitaApi(supabase, {
  origenAlmacenamiento: import.meta.env.VITE_SUPABASE_URL || '',
});
