import { supabase } from '../../lib/supabase';
import { crearCatalogoEspecies } from './especiesApi.mjs';

export const catalogoEspecies = crearCatalogoEspecies(supabase);
