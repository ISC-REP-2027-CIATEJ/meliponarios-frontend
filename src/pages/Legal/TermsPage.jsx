import { useEffect, useRef } from 'react';
import { KaabMapBrand } from '../../components/ClientNavigation';
import { TERMINOS_ACTUALIZACION, TERMINOS_PARRAFOS } from '../../features/legal/termsOfService.mjs';
import Icon from '../Explore/Icon';
import './TermsPage.css';

export default function TermsPage() {
  const titulo = useRef(null);

  useEffect(() => {
    document.title = 'Términos y condiciones · KaabMap';
    titulo.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    return () => { document.title = 'KaabMap'; };
  }, []);

  return <div className="km-terms">
    <header className="km-terms-header"><KaabMapBrand/></header>
    <main className="km-terms-main">
      <article className="km-panel km-terms-card" aria-labelledby="terms-title">
        <p className="km-terms-badge">Versión provisional</p>
        <h1 className="km-page-title" id="terms-title" ref={titulo} tabIndex={-1}>Términos y condiciones de uso</h1>
        <p className="km-terms-date">Última actualización: {TERMINOS_ACTUALIZACION}</p>
        <div className="km-terms-text">
          {TERMINOS_PARRAFOS.map((parrafo, indice) => <p key={indice}>{parrafo}</p>)}
        </div>
        <div className="km-terms-actions">
          <a href="#register" className="km-button km-button--primary">Ir a crear cuenta<Icon name="arrow" size={17}/></a>
          <a href="#explorar" className="km-button">Explorar meliponarios</a>
        </div>
      </article>
    </main>
  </div>;
}
