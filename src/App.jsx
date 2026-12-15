import ResetPasswordPage from "./pages/Login/ResetPasswordPage";
import ConfirmEmailPage from "./pages/Register/ConfirmEmailPage";
import { supabase, confirmacionCorreo, recuperacionPassword } from "./lib/supabase";
import { observarSesion } from './features/auth/sessionObserver.mjs';
import { SEGURIDAD_ROUTE } from './features/auth/mfaModel.mjs';
import { PERFIL_ROUTE } from './features/profile/profileModel.mjs';
import MfaPage from './pages/Security/MfaPage';
import SessionCheck from './pages/Security/SessionCheck';
import AccessState from './components/AccessState';
import { OwnerHeader } from './components/ClientNavigation';
import { FIELD_REVIEWS_ROUTE } from './features/fieldReviews/fieldReviewsModel.mjs';
import { ADMIN_CREATE_ACCOUNT_ROUTE, ADMIN_USERS_ROUTE } from './features/adminUsers/adminUsersModel.mjs';
import { NavigationRoute } from './components/navigationRoute';
import { ADMIN_ESPECIES_ROUTE } from './features/adminSpecies/speciesModel.mjs';
import { ADMIN_MANUAL_ROUTE } from './features/adminManual/userManual.mjs';
import { ADMIN_COVERAGE_ROUTE } from './features/territory/territoryCoverageModel.mjs';
import { esRutaCliente } from './features/ownerMeliponarios/routes';
import { esInvestigador, esRutaInvestigacion } from './features/research/inventoryModel.mjs';
import { esRutaReportes } from './features/reports/reportRoutes.mjs';
import { TERMINOS_ROUTE } from './features/legal/termsRoute.mjs';
import { useEffect, useRef, useState, useSyncExternalStore, lazy, Suspense } from 'react';
import LoginPage from "./pages/Login/LoginPage";
import RegisterPage from "./pages/Register/RegisterPage";
import ExplorePage from "./pages/Explore/ExplorePage";
import DetailPage from "./pages/Detail/DetailPage";
import { filtrosIniciales } from "./data/filters";
import { getSession, logout, mfaApi } from "./services/authService";

const AdminDeactivationsPage = lazy(() => import('./pages/AdminDeactivations/AdminDeactivationsPage'));
const VisitAgendaPage = lazy(() => import('./pages/VisitAgenda/VisitAgendaPage'));
const WorkTeamsPage = lazy(() => import('./pages/WorkTeams/WorkTeamsPage'));
const AdminAssignmentsPage = lazy(() => import('./pages/AdminAssignments/AdminAssignmentsPage'));
const AdminProductsPage = lazy(() => import('./pages/AdminProducts/AdminProductsPage'));
const AdminSpeciesPage = lazy(() => import('./pages/AdminSpecies/AdminSpeciesPage'));
const AdminManualPage = lazy(() => import('./pages/AdminManual/AdminManualPage'));
const AdminCoveragePage = lazy(() => import('./pages/AdminCoverage/AdminCoveragePage'));
const FieldReviewsPage = lazy(() => import('./pages/FieldReviews/FieldReviewsPage'));
const TechnicalAssignmentsPage = lazy(() => import('./pages/TechnicalAssignments/TechnicalAssignmentsPage'));
const AdminUsersPage = lazy(() => import('./pages/AdminUsers/AdminUsersPage'));
const OwnerMeliponariosPage = lazy(() => import('./pages/Owner/OwnerMeliponariosPage'));
const ResearchDashboardPage = lazy(() => import('./pages/Research/ResearchDashboardPage'));
const ReportsPage = lazy(() => import('./pages/Reports/ReportsPage'));
const ProfilePage = lazy(() => import('./pages/Profile/ProfilePage'));
const TermsPage = lazy(() => import('./pages/Legal/TermsPage'));

function paginaActual() {
  const pagina = window.location.hash.slice(1);
  if (pagina === ADMIN_CREATE_ACCOUNT_ROUTE || pagina === ADMIN_MANUAL_ROUTE) return pagina;
  return pagina === PERFIL_ROUTE || pagina === SEGURIDAD_ROUTE || pagina === ADMIN_ESPECIES_ROUTE || esRutaReportes(pagina) || esRutaInvestigacion(pagina) || pagina === 'administracion/bajas' || pagina === 'agenda-visitas' || pagina === 'administracion/productos' || pagina === 'territorio/equipos' || pagina === ADMIN_COVERAGE_ROUTE || pagina === 'campo/asignaciones-tecnicas' || pagina === 'administracion/asignaciones' || pagina === FIELD_REVIEWS_ROUTE || pagina === ADMIN_USERS_ROUTE || esRutaCliente(pagina) || ["explorar", "mapa", "register", "login", TERMINOS_ROUTE].includes(pagina) ||
    pagina.startsWith("meliponario/")
    ? pagina
    : "explorar";
}
export default function App() {
  const recovery = useSyncExternalStore(recuperacionPassword.subscribe, recuperacionPassword.getSnapshot);
  const confirmacion = useSyncExternalStore(confirmacionCorreo.subscribe, confirmacionCorreo.getSnapshot);
  if (confirmacion.fase !== "inactiva") return <ConfirmEmailPage estado={confirmacion} onContinuar={confirmacionCorreo.continuar}/>;
  return recovery.fase !== "inactiva" ? <ResetPasswordPage estado={recovery}/> : <AplicacionPrincipal/>;
}

function AplicacionPrincipal() {
  const [page, setPage] = useState(paginaActual);
  return <NavigationRoute.Provider value={page}>
    <Paginas page={page} setPage={setPage}/>
  </NavigationRoute.Provider>;
}

function Paginas({ page, setPage }) {
  const [filtros, setFiltros] = useState(filtrosIniciales);
  const [user, setUser] = useState(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [sessionError, setSessionError] = useState('');
  const observador = useRef(null);
  const origen = useRef("explorar");

  useEffect(() => {
    let hashAnterior = window.location.hash;
    const actualizar = () => {
      const destino = window.location.hash;
      const continuar = () => {
        hashAnterior = destino;
        window.history.replaceState(null, '', window.location.pathname + window.location.search + destino);
        setPage(paginaActual());
        return true;
      };
      const event = new CustomEvent('kaabmap:before-owner-leave', { cancelable: true, detail: { continuar } });
      if (!window.dispatchEvent(event)) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search + hashAnterior);
        return;
      }
      continuar();
    };
    window.addEventListener("hashchange", actualizar);
    return () => window.removeEventListener("hashchange", actualizar);
  }, [setPage]);

  useEffect(() => {
    const control = observarSesion(supabase?.auth, getSession, {
      onUser(value) { setUser(value); setSessionError(''); setSessionReady(true); },
      onError(error) { setSessionError(error); setSessionReady(true); },
      onChecking() { setSessionReady(false); setSessionError(''); },
      pausar: actor => mfaApi?.verificando(actor) ?? false,
    });
    observador.current = control;
    void control.actualizar({ bloquear: true });
    return () => { control.dispose(); observador.current = null; };
  }, []);

  useEffect(() => {
    if (sessionReady && user && !user.mfaRequired && !sessionError && (page === "login" || page === "register")) {
      window.location.hash = esInvestigador(user) ? 'investigacion' : 'explorar';
    }
  }, [page, user, sessionError, sessionReady]);

  const ir = (pagina) => {
    window.location.hash = pagina;
  };

  function completarLogin(usuario) {
    observador.current?.aceptar(usuario);
  }

  async function actualizarCuentaAdministrativa() {
    const actualizada = await observador.current?.actualizar();
    if (!actualizada) throw new Error('No se pudo confirmar el estado actualizado de la cuenta.');
    return actualizada;
  }

  async function completarMfa() {
    const actualizada = await observador.current?.actualizar();
    if (!actualizada || actualizada.mfaRequired) throw new Error('La sesión aún necesita verificación. Vuelve a consultar su estado.');
  }

  async function cerrarSesion() {
    await logout();
    observador.current?.aceptar(null);
  }

  function abrirDetalle(id, desde) {
    origen.current = desde;
    ir(`meliponario/${encodeURIComponent(id)}`);
  }

  // Página pública de solo lectura: no consulta datos ni espera la sesión.
  if (page === TERMINOS_ROUTE)
    return <Suspense fallback={<main role="status" className="p-10">Cargando términos y condiciones…</main>}><TermsPage/></Suspense>;

  // Este bloqueo se evalúa antes de montar páginas que consulten datos.
  // Confirmación de correo y recuperación conservan su prioridad en App.
  if (!sessionReady || sessionError) return <SessionCheck error={sessionError}
    onRetry={() => observador.current?.actualizar({ bloquear: true })}
    onLogout={async () => { await cerrarSesion(); ir('login'); }}/>;
  if (user?.mfaRequired || (page === SEGURIDAD_ROUTE && user)) return <MfaPage
    key={user.id} user={user} obligatoria={Boolean(user.mfaRequired)} onVerified={completarMfa}
    onLogout={async () => { await cerrarSesion(); ir('login'); }}
    onBack={() => ir(esInvestigador(user) ? 'investigacion' : 'explorar')}/>;
  if (page === SEGURIDAD_ROUTE) return <div className="km-with-nav">
    <OwnerHeader current={SEGURIDAD_ROUTE}/>
    <AccessState ready section="Seguridad de la cuenta" required="Inicia sesión para administrar la seguridad de tu cuenta."/>
  </div>;

  if (page === PERFIL_ROUTE)
    return <Suspense fallback={<main role="status" className="p-10">Preparando tu perfil…</main>}>
      <ProfilePage user={user} sessionReady={sessionReady} onLogout={cerrarSesion} onAccountChanged={actualizarCuentaAdministrativa}/>
    </Suspense>;
  if (esRutaReportes(page) || page === 'investigacion/inventario')
    return <Suspense fallback={<main role="status" className="p-10">Preparando reportes.</main>}><ReportsPage user={user} sessionReady={sessionReady} onLogout={cerrarSesion} route={page === 'investigacion/inventario' ? 'reportes/investigacion' : page}/></Suspense>;
  if (esRutaInvestigacion(page))
    return <Suspense fallback={<main role="status" className="p-10">Preparando investigación…</main>}>
      <ResearchDashboardPage route={page} user={user} sessionReady={sessionReady} onLogout={cerrarSesion}/>
    </Suspense>;
  if (page === 'territorio/equipos')
    return <Suspense fallback={<main role="status" className="p-10">Cargando equipos…</main>}>
      <WorkTeamsPage user={user} sessionReady={sessionReady} onLogout={cerrarSesion}/>
    </Suspense>;
  if (page === 'administracion/productos')
    return <Suspense fallback={<main role="status" className="p-10">Cargando catálogo.</main>}><AdminProductsPage user={user} sessionReady={sessionReady} onLogout={cerrarSesion}/></Suspense>;
  if (page === ADMIN_ESPECIES_ROUTE)
    return <Suspense fallback={<main role="status" className="p-10">Cargando catálogo de especies.</main>}><AdminSpeciesPage user={user} sessionReady={sessionReady} onLogout={cerrarSesion}/></Suspense>;
  if (page === ADMIN_MANUAL_ROUTE)
    return <Suspense fallback={<main role="status" className="p-10">Preparando el manual…</main>}><AdminManualPage user={user} sessionReady={sessionReady} onLogout={cerrarSesion}/></Suspense>;
  if (page === ADMIN_COVERAGE_ROUTE)
    return <Suspense fallback={<main role="status" className="p-10">Cargando cobertura territorial.</main>}><AdminCoveragePage user={user} sessionReady={sessionReady} onLogout={cerrarSesion}/></Suspense>;
  if (page === 'administracion/asignaciones')
    return <Suspense fallback={<main role="status" className="p-10">Cargando asignaciones.</main>}><AdminAssignmentsPage user={user} sessionReady={sessionReady} onLogout={cerrarSesion}/></Suspense>;
  if (page === 'administracion/bajas')
    return <Suspense fallback={<main role="status" className="p-10">Cargando solicitudes…</main>}><AdminDeactivationsPage user={user} sessionReady={sessionReady} onLogout={cerrarSesion}/></Suspense>;
  if (page === 'agenda-visitas')
    return <Suspense fallback={<main role="status" className="p-10">Cargando agenda…</main>}><VisitAgendaPage user={user} sessionReady={sessionReady} onLogout={cerrarSesion}/></Suspense>;
  if (page === 'campo/asignaciones-tecnicas')
    return <Suspense fallback={<main role="status" className="p-10">Cargando asignaciones técnicas.</main>}><TechnicalAssignmentsPage user={user} sessionReady={sessionReady} onLogout={cerrarSesion}/></Suspense>;
  if (page === FIELD_REVIEWS_ROUTE)
    return <Suspense fallback={<main role="status" className="p-10">Cargando solicitudes.</main>}><FieldReviewsPage user={user} sessionReady={sessionReady} onLogout={cerrarSesion}/></Suspense>;
  if (page === ADMIN_USERS_ROUTE || page === ADMIN_CREATE_ACCOUNT_ROUTE)
    return <Suspense fallback={<main role="status" className="min-h-screen bg-[#f8f7f1] p-10 text-[#163e2c]">Preparando administración.</main>}><AdminUsersPage key={page} user={user} sessionReady={sessionReady} onLogout={cerrarSesion} onAccountChanged={actualizarCuentaAdministrativa} creating={page === ADMIN_CREATE_ACCOUNT_ROUTE}/></Suspense>;
  if (esRutaCliente(page))
    return <Suspense fallback={<main role="status" className="min-h-screen bg-[#f8f7f1] p-10 text-[#163e2c]">Preparando tu espacio…</main>}><OwnerMeliponariosPage route={page} user={user} sessionReady={sessionReady} onLogout={cerrarSesion}/></Suspense>;
  if (page.startsWith("meliponario/"))
    return (
      <DetailPage
        key={page}
        id={page.slice("meliponario/".length)}
        onBack={() => ir(origen.current)}
        onExplore={() => ir("explorar")}
        onLogin={() => ir("login")}
        user={user}
        sessionReady={sessionReady}
        onLogout={cerrarSesion}
      />
    );
  if (page === "explorar" || page === "mapa")
    return (
      <ExplorePage
        filtrosBusqueda={filtros}
        onFiltrosChange={setFiltros}
        user={user}
        sessionReady={sessionReady}
        onLogout={cerrarSesion}
        onLogin={() => ir("login")}
        onOpenMap={() => ir("mapa")}
        onOpenExplore={() => ir("explorar")}
        vistaMapa={page === "mapa"}
        onOpenDetail={(id) => abrirDetalle(id, page)}
      />
    );
  return page === "register" ? (
    <RegisterPage onLogin={() => ir("login")} />
  ) : (
    <LoginPage
      onRegister={() => ir("register")}
      onExplore={() => ir("explorar")}
      onLoginSuccess={completarLogin}
      sessionReady={sessionReady}
    />
  );
}
