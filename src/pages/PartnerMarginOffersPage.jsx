// Margin offers / promotions have no backend yet: the old URL opens the "Coming soon" page.
import { Navigate } from 'react-router-dom';
import { moduleSoonPath } from '../components/partner/paths.js';

export default function PartnerMarginOffersPage() {
  return <Navigate to={moduleSoonPath('margin-offers')} replace />;
}
