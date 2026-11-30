import VisitReport from '../Reports/VisitReport';

export default function CoordinatorVisitReport(props) {
  if (Number(props.user?.roleId) !== 3) return <p role="alert">Acceso exclusivo para coordinadores.</p>;
  return <VisitReport {...props}/>;
}
