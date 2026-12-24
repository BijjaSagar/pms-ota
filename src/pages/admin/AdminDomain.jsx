// Everything under /admin (Super Admin sign-in + monitoring console). Loaded lazily from App.jsx,
// so the admin auth provider and admin API client are never part of the guest site's download.
import { Outlet } from 'react-router-dom';
import { AdminAuthProvider } from '../../lib/context/AdminAuthContext.jsx';

export default function AdminDomain() {
  return (
    <AdminAuthProvider>
      <Outlet />
    </AdminAuthProvider>
  );
}
