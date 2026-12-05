import { supabase } from '../../lib/supabase';
import { crearPerfilApi } from './profileApi.mjs';
export const perfilApi = crearPerfilApi(supabase);
