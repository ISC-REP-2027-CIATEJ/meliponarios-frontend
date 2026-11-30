// El callback de Supabase solo agenda consultas, fuera de su bloqueo de sesión.
// Cada revisión invalida resultados que pertenecen a un acceso anterior.
export function observarSesion(auth, leer, { onUser, onError, onChecking, pausar = () => false }) {
  let revision = 0;
  let vigente = true;
  let actor = null;
  let timer;
  async function actualizar({ bloquear = false } = {}) {
    const turno = ++revision;
    if (bloquear) onChecking();
    try {
      const user = await leer();
      if (vigente && turno === revision) { actor = user?.id ?? null; onUser(user); }
      return vigente && turno === revision ? user : undefined;
    } catch (error) {
      if (vigente && turno === revision) onError(error);
      return undefined;
    }
  }
  const suscripcion = auth?.onAuthStateChange((event, session) => {
    if (!vigente) return;
    ++revision;
    clearTimeout(timer);
    if (event === 'SIGNED_OUT') { actor = null; onUser(null); return; }
    const cambio = session?.user?.id !== actor;
    if (cambio) onChecking();
    timer = setTimeout(() => {
      if (!vigente || (!cambio && pausar(session?.user?.id))) return;
      void actualizar();
    }, 0);
  }).data.subscription;
  return {
    actualizar,
    aceptar(user) { ++revision; clearTimeout(timer); actor = user?.id ?? null; onUser(user); },
    dispose() { vigente = false; ++revision; clearTimeout(timer); suscripcion?.unsubscribe(); },
  };
}
