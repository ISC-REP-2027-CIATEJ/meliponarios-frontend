import { useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ADMIN_CREATE_ACCOUNT_ROUTE, ADMIN_USERS_ROUTE, isAdminUser } from '../features/adminUsers/adminUsersModel.mjs';
import { ADMIN_ESPECIES_ROUTE } from '../features/adminSpecies/especiesModel.mjs';
import { ADMIN_MANUAL_ROUTE } from '../features/adminManual/manualUsuario.mjs';
import { SEGURIDAD_ROUTE } from '../features/auth/mfaModel.mjs';
import { FIELD_REVIEWS_ROUTE } from '../features/fieldReviews/fieldReviewsModel.mjs';
import { isCliente } from '../features/ownerMeliponarios/model';
import { esRutaCliente } from '../features/ownerMeliponarios/routes';
import { PERFIL_ROUTE } from '../features/profile/profileModel.mjs';
import { ADMIN_COVERAGE_ROUTE } from '../features/territory/territoryCoverageModel.mjs';
import { esInvestigador, esRutaInvestigacion } from '../features/research/inventarioModel.mjs';
import { esRutaReportes, rutaReportes } from '../features/reports/reportRoutes.mjs';
import Icon from '../pages/Explore/Icon';
import logoKaabMap from '../assets/marca/kaabmap-logo.png';
import ProfileAvatar from './ProfileAvatar';
import { NavigationRoute } from './navigationRoute';

export function KaabMapBrand({ link = true }) {
  const mark = <><span className="km-brand-mark"><img src={logoKaabMap} alt="" width="34" height="34" decoding="async"/></span><span>KaabMap</span></>;
  return link ? <a href="#explorar" className="km-brand" aria-label="KaabMap, inicio">{mark}</a> : <span className="km-brand">{mark}</span>;
}

export function ClientRegistrationButton({ user, sessionReady = true }) {
  if (!sessionReady || !isCliente(user)) return null;
  return <a href="#nuevo-meliponario" className="km-button km-button--primary"><span aria-hidden="true">+</span>Registrar meliponario</a>;
}

function navigationGroups(user) {
  const admin = isAdminUser(user);
  const owner = isCliente(user);
  const coordinator = Number(user?.roleId) === 3;
  const field = coordinator || Number(user?.roleId) === 4;
  const reportRoute = rutaReportes(user);

  return [
    ['Meliponarios', [
      ['explorar', 'Explorar', 'home'],
      owner && ['mis-meliponarios', 'Mis meliponarios', 'records'],
      owner && ['nuevo-meliponario', 'Registrar meliponario', 'plus'],
      admin && ['administracion/bajas', 'Solicitudes de baja', 'records'],
      field && [FIELD_REVIEWS_ROUTE, 'Solicitudes básicas', 'records'],
    ]],
    ['Territorio y equipos', [
      admin && [ADMIN_COVERAGE_ROUTE, 'Cobertura territorial', 'map'],
      (admin || coordinator) && ['territorio/equipos', admin ? 'Equipos de trabajo' : 'Mis equipos', 'user'],
      admin && ['administracion/asignaciones', 'Asignaciones', 'pin'],
      field && ['campo/asignaciones-tecnicas', coordinator ? 'Asignar meliponarios' : 'Meliponarios asignados', 'pin'],
      (owner || field) && ['agenda-visitas', owner ? 'Mis visitas' : 'Agenda de visitas', 'visit'],
    ]],
    ['Catálogos', [
      admin && ['administracion/productos', 'Catálogo de productos', 'bag'],
      admin && [ADMIN_ESPECIES_ROUTE, 'Catálogo de especies', 'bee'],
    ]],
    ['Reportes', [
      esInvestigador(user) && ['investigacion', 'Panel de investigación', 'layers'],
      reportRoute && [reportRoute, 'Reportes', 'records'],
    ]],
    ['Cuenta', [
      admin && [ADMIN_USERS_ROUTE, 'Directorio de usuarios', 'user'],
      admin && [ADMIN_CREATE_ACCOUNT_ROUTE, 'Crear cuenta', 'plus'],
      user && [SEGURIDAD_ROUTE, 'Seguridad de la cuenta', 'shield'],
      admin && [ADMIN_MANUAL_ROUTE, 'Manual de usuario', 'records'],
    ]],
  ];
}

function currentSection(page, user) {
  if (page === 'mapa') return 'explorar';
  if (page.startsWith('meliponario/')) return 'explorar';
  if (page === 'investigacion/inventario' || esRutaReportes(page)) return rutaReportes(user);
  if (esRutaInvestigacion(page)) return 'investigacion';
  if (esRutaCliente(page) && page !== 'nuevo-meliponario') return 'mis-meliponarios';
  return page;
}

function NavigationDrawer({ user, page, onExplore, dialog, id, onClose }) {
  const pointerOnBackdrop = useRef(false);
  const current = currentSection(page, user);

  function navigate(event, route) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    dialog.current.close();
    if (route === 'explorar' && onExplore) {
      event.preventDefault();
      onExplore();
    }
  }

  return createPortal(<dialog ref={dialog} id={id} className="km-drawer" aria-labelledby={id + '-title'} onClose={onClose}
      onPointerDown={event => { pointerOnBackdrop.current = event.target === event.currentTarget; }}
      onClick={event => {
        if (pointerOnBackdrop.current && event.target === event.currentTarget) dialog.current.close();
        pointerOnBackdrop.current = false;
      }}>
      <div className="km-drawer-panel">
        <div className="km-drawer-heading">
          <h2 id={id + '-title'}><KaabMapBrand link={false}/></h2>
          <button type="button" autoFocus className="km-button km-button--icon km-button--quiet"
            aria-label="Cerrar menú" onClick={() => dialog.current.close()}><Icon name="close"/></button>
        </div>
        <nav aria-label="Navegación principal" className="km-drawer-nav">
          {navigationGroups(user).map(([title, options]) => {
            const links = options.filter(Boolean);
            if (!links.length) return null;
            return <div key={title} className="km-drawer-group">
              <h3>{title}</h3>
              <ul>{links.map(([route, label, icon]) => <li key={route}>
                <a href={'#' + route} className="km-nav-item"
                  aria-current={route === current ? (route === page ? 'page' : 'location') : undefined}
                  onClick={event => navigate(event, route)}>
                  <Icon name={icon} size={20}/>{label}
                </a>
              </li>)}</ul>
            </div>;
          })}
        </nav>
      </div>
  </dialog>, document.body);
}

function AccountMenu({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState('');
  const account = useRef(null);
  const toggle = useRef(null);
  const id = useId();
  const name = user.name?.trim() || 'Mi cuenta';

  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!account.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  async function closeSession() {
    if (closing || !onLogout) return;
    setClosing(true);
    setError('');
    try {
      await onLogout();
      setOpen(false);
      return true;
    } catch (err) {
      setError(err.message || 'No se pudo cerrar la sesión.');
      return false;
    } finally {
      setClosing(false);
    }
  }

  function requestLogout() {
    const event = new CustomEvent('kaabmap:before-owner-leave', { cancelable: true, detail: { continuar: closeSession } });
    if (window.dispatchEvent(event)) void closeSession();
  }

  return <div ref={account} className="km-account"
    onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => {
      if (open && event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        toggle.current?.focus();
      }
    }}>
    <button type="button" ref={toggle} className="km-nav-item" aria-label="Opciones de cuenta"
      aria-expanded={open} aria-controls={id} onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        setOpen(value => !value);
        setError('');
      }}>
      <ProfileAvatar actor={user.id} nombre={user.name || user.email} ruta={user.photoPath}
        version={user.photoVersion} habilitado={!user.mfaRequired}/>
      <span className="km-account-label">{name}</span>
      <Icon name="chevron" size={14}/>
    </button>
    <div id={id} className="km-account-popover" hidden={!open}>
      <div className="km-account-data">
        <strong>{name}</strong><p>{user.roleName || 'Rol no disponible'}</p><p>{user.email || 'Correo no disponible'}</p>
      </div>
      <a href={'#' + PERFIL_ROUTE} className="km-button km-button--soft"
        onClick={() => { setOpen(false); toggle.current?.focus(); }}><Icon name="user" size={18}/>Editar perfil</a>
      {error && <p className="km-status" role="alert">{error}</p>}
      <button type="button" className="km-button" disabled={closing || !onLogout} onClick={requestLogout}>
        {closing ? 'Cerrando sesión…' : 'Cerrar sesión'}
      </button>
    </div>
  </div>;
}

export function OwnerHeader({ user, sessionReady = true, onLogout, onLogin, onExplore, current = 'explorar', verde = false }) {
  const page = useContext(NavigationRoute) ?? (current === 'registros' ? 'mis-meliponarios' : current);
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);
  const id = useId();

  return <><header className={verde ? 'km-header km-header--verde' : 'km-header'}>
    <div className="km-container km-header-inner">
      <div className="km-header-start">
        <button type="button" className="km-nav-item km-menu-toggle" aria-label="Abrir menú"
          aria-controls={id} aria-expanded={open} onClick={event => {
            const drawer = dialog.current;
            if (!drawer?.isConnected || drawer.open) return;
            event.currentTarget.focus({ preventScroll: true });
            if (!drawer.isConnected) return;
            drawer.showModal();
            setOpen(true);
          }}>
          <Icon name="menu" size={22}/><span className="km-menu-label">Menú</span>
        </button>
        <KaabMapBrand/>
      </div>
      {!sessionReady ? <span role="status" className="sr-only">Comprobando sesión…</span>
        : user ? <AccountMenu user={user} onLogout={onLogout}/>
        : <a href="#login" className="km-nav-item km-login-link" onClick={onLogin ? event => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          onLogin();
        } : undefined}><Icon name="user" size={20}/>Iniciar sesión</a>}
    </div>
  </header>
    <NavigationDrawer dialog={dialog} id={id} user={sessionReady ? user : null} page={page}
      onExplore={onExplore} onClose={() => setOpen(false)}/>
  </>;
}
