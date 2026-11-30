import VisitReport from './VisitReport';

export default function WorkerVisitReport(props) {
  if (Number(props.user?.roleId) !== 4) return <p role="alert">Acceso exclusivo para trabajadores de campo.</p>;
  return <VisitReport {...props}/>;
}
