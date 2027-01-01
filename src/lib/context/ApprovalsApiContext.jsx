// Which approvals API the shared review screens talk to: the Super Admin Portal (default) or the
// Relationship Manager console (own hotels only). Pages provide it; screens read it with useApprovalsApi().
import { createContext, useContext } from 'react';
import { saApprovalsApi } from '../api/superAdminApprovals.js';

const ApprovalsApiContext = createContext(saApprovalsApi);

export const ApprovalsApiProvider = ApprovalsApiContext.Provider;
export const useApprovalsApi = () => useContext(ApprovalsApiContext);
