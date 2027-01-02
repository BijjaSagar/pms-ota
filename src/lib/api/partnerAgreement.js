// TriponX partner terms accepted online (RM05 Agreement step). The terms text is public (the invitation page
// shows it before the account exists); the partner's own state and the acceptance need the Partner Hub session.
import { publicApi } from './client.js';
import { partnerApi } from '../context/AuthProvider.jsx';

export const getPartnerTerms = (opts) => publicApi.get('/partner/agreement/terms', opts);
/** { terms, accepted: { version, acceptedAt, acceptedByName } | null, lastAccepted } */
export const getMyAgreement = (opts) => partnerApi.get('/partner/agreement', opts);
export const acceptAgreement = (version) => partnerApi.post('/partner/agreement/accept', { version, accept: true });
