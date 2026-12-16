import { Navigate, useSearchParams } from 'react-router-dom';
import { currentPropertyId, propertyDetailsPath } from '../components/partner/paths.js';

export default function PartnerPaymentsPage() {
  const [params] = useSearchParams();
  const next = new URLSearchParams();
  const tab = params.get('tab');
  const layout = params.get('layout') ?? (params.get('view') === 'old' || params.get('view') === 'new' ? params.get('view') : null);
  if (tab) next.set('tab', tab);
  if (layout) next.set('layout', layout);
  const extra = next.toString();
  const base = propertyDetailsPath(currentPropertyId(), 'earnings');
  return <Navigate replace to={extra ? `${base}&${extra}` : base} />;
}
