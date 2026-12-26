// Wrapper for /super-admin/* routes — loads SuperAdminAuthProvider lazily.
import { Outlet } from 'react-router-dom';
import { SuperAdminAuthProvider } from '../../lib/context/SuperAdminAuthContext.jsx';

export default function SuperAdminDomain() {
  return (
    <SuperAdminAuthProvider>
      <Outlet />
    </SuperAdminAuthProvider>
  );
}
