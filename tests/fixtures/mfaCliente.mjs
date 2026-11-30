// Datos sintéticos: nunca conectarse a un proyecto Supabase durante estas pruebas.
export const DEMO_SECRET = 'JBSWY3DPEHPK3PXP';
export const factorTotp = (estado = 'verified', id = 'totp-1') => ({ id, friendly_name: 'KaabMap de prueba', factor_type: 'totp', status: estado });
const ok = data => ({ data, error: null });

export function clienteMfa(opciones = {}) {
  const state = {
    actor: 'cuenta-1', role: 1, aal: 'aal1', factores: [], signedIn: true,
    llamadas: [], ...opciones,
  };
  const record = (name, args) => state.llamadas.push([name, args]);
  const user = () => ({ id: state.actor, email: 'demo@kaabmap.test', user_metadata: { nombre: 'Cuenta', apellidos: 'Prueba' } });
  const session = () => state.signedIn ? { user: user(), access_token: 'demo.' + state.actor + '.' + state.aal } : null;
  const verified = () => state.factores.some(f => f.status === 'verified');
  const listeners = new Set();
  function emit(event) { for (const listener of listeners) listener(event, session()); }
  const client = {
    auth: {
      async getUser() { record('getUser'); return ok({ user: state.signedIn ? user() : null }); },
      async getSession() { record('getSession'); return ok({ session: session() }); },
      async signInWithPassword(args) { record('login', args); state.signedIn = true; state.aal = 'aal1'; emit('SIGNED_IN'); return ok({ user: user(), session: session() }); },
      async signOut(args) { record('logout', args); state.signedIn = false; emit('SIGNED_OUT'); return { error: null }; },
      async refreshSession() { record('refresh'); if (state.refreshError) return { error: state.refreshError }; emit('TOKEN_REFRESHED'); return ok({ session: session() }); },
      onAuthStateChange(fn) { listeners.add(fn); return { data: { subscription: { unsubscribe() { listeners.delete(fn); } } } }; },
      mfa: {
        async getAuthenticatorAssuranceLevel() { record('assurance'); return ok({ currentLevel: state.aal, nextLevel: verified() ? 'aal2' : state.aal }); },
        async listFactors() { record('list'); return ok({ all: structuredClone(state.factores) }); },
        async enroll(args) {
          record('enroll', args);
          const id = 'nuevo-' + state.llamadas.filter(([n]) => n === 'enroll').length;
          state.factores.push({ ...factorTotp('unverified', id), friendly_name: args.friendlyName });
          if (state.enrollError) return { error: state.enrollError };
          return ok({ id, type: 'totp', totp: { secret: DEMO_SECRET, qr_code: 'data:image/svg+xml;utf-8,<svg xmlns="http://www.w3.org/2000/svg"><path fill="#000" d="M0 0h20v20H0z"/></svg>' } });
        },
        async unenroll({ factorId }) {
          record('unenroll', factorId);
          if (state.unenrollError) return { error: state.unenrollError };
          state.factores = state.factores.filter(f => f.id !== factorId);
          return ok({ id: factorId });
        },
        async challenge(args) { record('challenge', args); if (state.challengeError) return { error: state.challengeError }; return ok({ id: 'reto-demo' }); },
        async verify(args) {
          record('verify', args);
          if (state.verifyError) return { error: state.verifyError };
          const factor = state.factores.find(f => f.id === args.factorId);
          factor.status = 'verified'; state.aal = 'aal2'; emit('MFA_CHALLENGE_VERIFIED');
          return ok({ user: user(), session: session() });
        },
      },
    },
    async rpc(name) {
      record(name);
      if (state.statusError) return { error: state.statusError };
      return ok(state.statusOverride ?? { rolId: state.role, obligatorio: state.role === 1,
        factorVerificado: verified(), aal: state.aal,
        requiereVerificacion: (state.role === 1 || verified()) && state.aal !== 'aal2' });
    },
    from(table) {
      record('profile', table);
      return { select() { return this; }, eq() { return this; }, async maybeSingle() {
        if (state.onProfile) state.onProfile();
        return state.profileError ? { error: state.profileError } : ok(state.profile ?? { activo: true, rol_id: state.role });
      } };
    },
  };
  return { client, state, emit, session, count: name => state.llamadas.filter(([n]) => n === name).length };
}
