import { supabase } from '../../lib/supabase';
import { crearCatalogoEspecies } from './speciesApi.mjs';

export const catalogoEspecies = crearCatalogoEspecies(supabase);
