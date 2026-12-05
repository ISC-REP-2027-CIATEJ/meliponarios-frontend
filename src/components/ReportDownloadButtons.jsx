import './ReportPresentation.css';

export default function ReportDownloadButtons({ activo, descargar }) {
  return <div className="km-report-downloads" role="group" aria-label="Formatos de descarga">
    <button type="button" className="km-button km-button--primary" disabled={Boolean(activo)} onClick={() => descargar('xlsx')}>
      {activo === 'xlsx' ? 'Preparando Excel…' : 'Descargar Excel'}
    </button>
    <button type="button" className="km-button" disabled={Boolean(activo)} onClick={() => descargar('pdf')}>
      {activo === 'pdf' ? 'Preparando PDF…' : 'Descargar PDF'}
    </button>
  </div>;
}
